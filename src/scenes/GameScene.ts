import Phaser from 'phaser';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { TUNING } from '@/config/physics';
import { resolveTheme } from '@/config/theme';
import { createBackground } from '@/core/background';
import { bus } from '@/core/EventBus';
import { fetchAdaptiveNpcLines } from '@/ai/decodifyAi';
import { AUDIO_KEYS, applySavedMute, playSfx, startMusicOnGesture, toggleMute } from '@/core/sfx';
import { TEX } from '@/core/textures';
import { createPlayer } from '@/content/player';
import type { BoostPad } from '@/entities/BoostPad';
import type { Checkpoint } from '@/entities/Checkpoint';
import type { CipherKey } from '@/entities/CipherKey';
import type { Coin } from '@/entities/Coin';
import type { DataShard } from '@/entities/DataShard';
import type { Enemy } from '@/entities/Enemy';
import type { LockedGate } from '@/entities/LockedGate';
import type { MovingPlatform } from '@/entities/MovingPlatform';
import type { Npc } from '@/entities/Npc';
import type { Player } from '@/entities/Player';
import type { Spring } from '@/entities/Spring';
import { getLevel, nextLevel } from '@/levels/worlds';
import { gameState } from '@/systems/GameState';
import { input } from '@/systems/InputManager';
import { LevelManager } from '@/systems/LevelManager';
import { save } from '@/systems/SaveManager';
import { TuningPanel } from '@/ui/TuningPanel';
import type { LevelDef, RunResult } from '@/types';

export interface WorldGroups {
  coins: Phaser.Physics.Arcade.Group;
  shards: Phaser.Physics.Arcade.Group;
  keys: Phaser.Physics.Arcade.Group;
  gates: Phaser.Physics.Arcade.StaticGroup;
  checkpoints: Phaser.Physics.Arcade.StaticGroup;
  boostPads: Phaser.Physics.Arcade.StaticGroup;
  enemies: Phaser.Physics.Arcade.Group;
  npcs: Phaser.Physics.Arcade.StaticGroup;
  springs: Phaser.Physics.Arcade.StaticGroup;
  hazards: Phaser.Physics.Arcade.StaticGroup;
  platforms: Phaser.Physics.Arcade.Group;
}

interface GameSceneData {
  levelId?: string;
}

/**
 * The level scene: builds the world, owns the player, and resolves every
 * interaction (collect, stomp, hurt, bounce, finish).
 *
 * Deliberately flat — you can read it top to bottom. Systems live in
 * `src/systems` so this file stays about *rules*, not plumbing.
 */
export class GameScene extends Phaser.Scene {
  groups!: WorldGroups;
  level!: LevelManager;
  player!: Player;
  levelDef!: LevelDef;

  private finished = false;
  private dying = false;
  private tuning?: TuningPanel;
  /** Last-seen platform positions, so we can compute their per-frame motion. */
  private platformPrev = new Map<MovingPlatform, { x: number; y: number }>();

  constructor() {
    super(SCENES.GAME);
  }

  create(data: GameSceneData): void {
    const levelId = data.levelId ?? gameState.currentLevelId;
    const def = getLevel(levelId);
    if (!def) {
      this.scene.start(SCENES.LEVEL_SELECT);
      return;
    }

    this.levelDef = def;
    this.finished = false;
    this.dying = false;
    this.platformPrev.clear();
    gameState.startLevel(def.id);
    input.clearTransient();
    applySavedMute(this);
    startMusicOnGesture(this);

    this.physics.world.gravity.y = TUNING.gravity;

    const theme = resolveTheme(def.theme);
    createBackground(this, theme, (def.map[0]?.length ?? 0) * GAME.TILE_SIZE);

    this.groups = {
      coins: this.physics.add.group({ allowGravity: false }),
      shards: this.physics.add.group({ allowGravity: false }),
      keys: this.physics.add.group({ allowGravity: false }),
      gates: this.physics.add.staticGroup(),
      checkpoints: this.physics.add.staticGroup(),
      boostPads: this.physics.add.staticGroup(),
      enemies: this.physics.add.group(),
      npcs: this.physics.add.staticGroup(),
      springs: this.physics.add.staticGroup(),
      hazards: this.physics.add.staticGroup(),
      platforms: this.physics.add.group({ allowGravity: false }),
    };

    this.level = new LevelManager(this, def);
    this.level.build();
    gameState.setRequiredKeys(this.groups.keys.getLength());

    const activeCheckpoint =
      gameState.checkpoint && gameState.checkpoint.levelId === def.id
        ? gameState.checkpoint
        : undefined;
    const spawn = activeCheckpoint ?? this.level.tileToWorld(def.playerStart.x, def.playerStart.y);
    this.player = createPlayer(this, spawn.x, spawn.y);

    if (activeCheckpoint) {
      for (const child of this.groups.checkpoints.getChildren()) {
        const cp = child as Checkpoint;
        if (Math.hypot(cp.x - activeCheckpoint.x, cp.y - activeCheckpoint.y) < 48) {
          cp.activate();
        }
      }
      for (const child of [...this.groups.keys.getChildren()]) {
        const key = child as CipherKey;
        const keyId = `${Math.round(key.x)},${Math.round(key.y)}`;
        if (gameState.hasCollectedKey(keyId)) key.destroy();
      }
      this.unlockGatesIfReady();
    }

    this.setupCamera();
    this.setupCollisions();

    // HUD is a parallel scene so it never scrolls or fades with the camera.
    this.scene.launch(SCENES.HUD, { levelId: def.id });
    this.scene.bringToTop(SCENES.HUD);

    bus.emit('level:started', {
      levelId: def.id,
      name: def.name,
      hint: def.hint,
      lives: gameState.lives,
      coins: gameState.coins,
      score: gameState.score,
      keys: gameState.cipherKeys,
      requiredKeys: gameState.requiredKeys,
    });

    this.bindKeys();
    this.enrichNpcsWithAi(def);

    this.events.once('shutdown', () => {
      this.scene.stop(SCENES.HUD);
      this.tuning?.destroy();
      this.tuning = undefined;
    });
  }

  override update(time: number, delta: number): void {
    if (!this.level || !this.player) return;

    // Live-tunable gravity.
    this.physics.world.gravity.y = TUNING.gravity;

    if (this.finished || this.dying) return;

    gameState.elapsedMs += delta;
    this.player.update(time, delta);
    this.carryRiders();

    if (this.player.y > this.level.heightPx + 120) this.killPlayer();
  }

  /* ------------------------------------------------------------- setup */

  private setupCamera(): void {
    const cam = this.cameras.main;
    cam.setBounds(0, 0, this.level.widthPx, Math.max(this.level.heightPx, GAME.HEIGHT));
    cam.startFollow(this.player, true, 0.14, 0.14);
    cam.setDeadzone(150, 90);
    cam.fadeIn(220, 0, 0, 0);
  }

  private setupCollisions(): void {
    this.physics.add.collider(this.player, this.level.solids);
    this.physics.add.collider(this.player, this.level.oneways);
    this.physics.add.collider(this.player, this.groups.platforms);
    this.physics.add.collider(this.player, this.groups.gates, () => {
      this.unlockGatesIfReady();
    });

    this.physics.add.collider(this.groups.enemies, this.level.solids);
    this.physics.add.collider(this.groups.enemies, this.level.oneways);
    this.physics.add.collider(this.groups.enemies, this.groups.platforms);
    this.physics.add.collider(this.groups.enemies, this.groups.gates);
    this.physics.add.collider(this.groups.enemies, this.groups.enemies);

    this.physics.add.overlap(this.player, this.groups.coins, (_p, object) => {
      this.handleCoin(object as Coin);
    });

    this.physics.add.overlap(this.player, this.groups.shards, (_p, object) => {
      this.handleShard(object as DataShard);
    });

    this.physics.add.overlap(this.player, this.groups.keys, (_p, object) => {
      this.handleCipherKey(object as CipherKey);
    });

    this.physics.add.overlap(this.player, this.groups.checkpoints, (_p, object) => {
      this.handleCheckpoint(object as Checkpoint);
    });

    this.physics.add.overlap(this.player, this.groups.boostPads, (_p, object) => {
      this.handleBoostPad(object as BoostPad);
    });

    this.physics.add.overlap(this.player, this.groups.enemies, (_p, object) => {
      this.handleEnemy(object as Enemy);
    });

    this.physics.add.overlap(this.player, this.groups.hazards, () => {
      this.killPlayer();
    });

    this.physics.add.overlap(this.player, this.groups.springs, (_p, object) => {
      this.handleSpring(object as Spring);
    });

    this.physics.add.overlap(this.player, this.groups.npcs, (_p, object) => {
      (object as Npc).talk(this.time.now);
    });

    if (this.level.goal) {
      this.physics.add.overlap(this.player, this.level.goal, () => {
        this.completeLevel();
      });
    }
  }

  private bindKeys(): void {
    this.input.keyboard?.on('keydown-ESC', () => this.pauseGame());
    this.input.keyboard?.on('keydown-P', () => this.pauseGame());
    this.input.keyboard?.on('keydown-R', () => {
      if (!this.finished) this.scene.restart({ levelId: this.levelDef.id });
    });
    this.input.keyboard?.on('keydown-M', () => {
      const muted = toggleMute(this);
      bus.emit('toast', { text: muted ? 'Audio muted (M to unmute)' : 'Audio unmuted' });
    });
    this.input.keyboard?.on('keydown-BACKTICK', () => {
      if (!this.tuning) this.tuning = new TuningPanel(this);
      this.tuning.toggle();
    });
  }

  /* ------------------------------------------------------- interaction */

  private handleCoin(coin: Coin): void {
    if (!coin.collect()) return;
    gameState.addCoin();
    playSfx(this, AUDIO_KEYS.coin, { rate: 0.96 + Math.random() * 0.12 });
    this.burst(coin.x, coin.y, 0xffd166, 6);
  }

  private handleShard(shard: DataShard): void {
    if (!shard.collect()) return;
    gameState.addScore(shard.points);
    this.player.refillAbilities();
    playSfx(this, AUDIO_KEYS.shard);
    this.burst(shard.x, shard.y, 0x2dd4bf, 12);
    this.floatPopup(shard.x, shard.y - 12, `+${shard.points} ⚡`, '#7ef2d0');
  }

  private handleCipherKey(key: CipherKey): void {
    const keyId = `${Math.round(key.x)},${Math.round(key.y)}`;
    if (!key.collect()) return;
    gameState.addKey(keyId);
    playSfx(this, AUDIO_KEYS.unlock);
    this.burst(key.x, key.y, 0xffd166, 12);
    this.floatPopup(key.x, key.y - 12, 'KEY DECODED', '#ffd166');
    const opened = this.unlockGatesIfReady();
    if (opened === 0) {
      bus.emit('toast', {
        text: `Cipher Key collected (${gameState.cipherKeys}/${gameState.requiredKeys})`,
      });
    }
  }

  private unlockGatesIfReady(): number {
    let opened = 0;
    for (const child of this.groups.gates.getChildren()) {
      const gate = child as LockedGate;
      if (gate.tryUnlock(gameState.cipherKeys)) {
        opened += 1;
        this.burst(gate.x, gate.y, 0xef476f, 14);
        this.cameras.main.shake(90, 0.004);
      }
    }
    if (opened > 0) {
      playSfx(this, AUDIO_KEYS.unlock, { rate: 1.2 });
      bus.emit('toast', { text: 'Firewall decrypted — path open!' });
    }
    return opened;
  }

  private handleCheckpoint(checkpoint: Checkpoint): void {
    if (!checkpoint.activate()) return;
    gameState.setCheckpoint(checkpoint.x, checkpoint.y - 24);
    playSfx(this, AUDIO_KEYS.unlock, { rate: 1.3 });
    this.burst(checkpoint.x, checkpoint.y - 28, 0x00f5d4, 10);
    this.floatPopup(checkpoint.x, checkpoint.y - 44, 'SYNCED', '#00f5d4');
    bus.emit('toast', { text: 'Checkpoint synced' });
  }

  private handleBoostPad(pad: BoostPad): void {
    if (!pad.trigger(this.time.now)) return;
    this.player.body.setVelocity(pad.dir * 520, -370);
    this.player.refillAbilities();
    playSfx(this, AUDIO_KEYS.dash, { rate: 1.25 });
    this.burst(pad.x, pad.y - 4, 0x00f5d4, 8);
  }

  private handleEnemy(enemy: Enemy): void {
    if (!enemy.alive) return;

    const player = this.player;
    const stomping = player.body.velocity.y > 40 && player.body.bottom <= enemy.body.top + 18;

    if (stomping) {
      enemy.kill();
      player.bounce();
      gameState.addScore(enemy.points);
      playSfx(this, AUDIO_KEYS.stomp);
      this.burst(enemy.x, enemy.y, 0x9a6cff, 10);
      this.floatPopup(enemy.x, enemy.y - 12, `+${enemy.points}`, '#ffe9a8');
      this.cameras.main.shake(70, 0.0035);
      return;
    }

    if (!player.hurt(enemy.x, this.time.now)) return;
    playSfx(this, AUDIO_KEYS.hurt);
    this.burst(player.x, player.y, 0xff6b6b, 6);
    if (!gameState.loseLife()) this.gameOver();
  }

  private handleSpring(spring: Spring): void {
    const player = this.player;
    // Only launch when not already travelling upward: avoids re-triggering.
    if (player.body.velocity.y < -50 || !spring.canTrigger()) return;
    spring.trigger();
    player.springBounce();
    playSfx(this, AUDIO_KEYS.jump, { rate: 0.78 });
    this.burst(spring.x, spring.y - 8, 0xff8ba5, 6);
  }

  /* ------------------------------------------------------------- state */

  private killPlayer(): void {
    if (this.dying || this.finished) return;
    this.dying = true;

    this.player.kill();
    playSfx(this, AUDIO_KEYS.hurt);
    const alive = gameState.loseLife();
    this.cameras.main.shake(140, 0.009);

    this.time.delayedCall(780, () => {
      if (alive) this.scene.restart({ levelId: this.levelDef.id });
      else this.gameOver();
    });
  }

  private gameOver(): void {
    if (this.finished) return;
    gameState.clearCheckpoint();
    this.time.delayedCall(120, () => this.finishRun('gameover'));
  }

  private completeLevel(): void {
    if (this.finished || this.dying) return;
    this.finished = true;

    this.player.body.setVelocity(0, 0);
    this.player.body.enable = false;
    gameState.clearCheckpoint();

    save.recordBest(this.levelDef.id, {
      coins: gameState.levelCoins,
      score: gameState.score,
    });

    const next = nextLevel(this.levelDef.id);
    if (next) save.unlock(next.id);

    playSfx(this, AUDIO_KEYS.win);
    bus.emit('level:complete', {
      levelId: this.levelDef.id,
      coins: gameState.levelCoins,
      score: gameState.score,
      lives: gameState.lives,
      elapsedMs: gameState.elapsedMs,
    });

    this.burst(this.player.x, this.player.y - 24, 0x7ef2d0, 18);
    this.cameras.main.flash(180, 255, 255, 255);

    this.time.delayedCall(550, () => this.finishRun('complete'));
  }

  private finishRun(outcome: RunResult['outcome']): void {
    if (this.finished && outcome === 'gameover') return;
    this.finished = true;

    const result: RunResult = {
      outcome,
      levelId: this.levelDef.id,
      coins: gameState.coins,
      score: gameState.score,
      lives: outcome === 'gameover' ? 0 : gameState.lives,
      elapsedMs: gameState.elapsedMs,
    };

    this.scene.stop(SCENES.HUD);
    this.scene.start(SCENES.RESULT, result);
  }

  private enrichNpcsWithAi(def: LevelDef): void {
    const npcs = this.groups.npcs.getChildren() as Npc[];
    const npc = npcs[0];
    if (!npc) return;

    void fetchAdaptiveNpcLines({
      npcName: npc.npcName,
      levelName: def.name,
      theme: def.theme ?? 'meadow',
      deathsInLevel: gameState.deathsInLevel,
    }).then((lines) => {
      if (lines && npc.active) {
        npc.setLines(lines);
      }
    });
  }

  private pauseGame(): void {
    if (this.finished || this.dying) return;
    this.scene.pause();
    this.scene.launch(SCENES.PAUSE, { levelId: this.levelDef.id });
  }

  /* -------------------------------------------------------- platform ride */

  /**
   * Carry whoever stands on a moving platform by its per-frame motion.
   *
   * We cannot use `platform.body.deltaX()` here: Arcade resets its delta after
   * the physics step, so by the time the scene's `update` runs it is always 0.
   * Instead we remember where each platform was last frame and move the rider
   * by the difference.
   */
  private carryRiders(): void {
    const body = this.player.body;
    const seen = new Set<MovingPlatform>();

    for (const child of this.groups.platforms.getChildren()) {
      const platform = child as MovingPlatform;
      const platformBody = platform.body;
      if (!platformBody || !platformBody.enable) continue;

      seen.add(platform);
      const prev = this.platformPrev.get(platform);
      const dx = prev ? platform.x - prev.x : 0;
      const dy = prev ? platform.y - prev.y : 0;
      this.platformPrev.set(platform, { x: platform.x, y: platform.y });
      if (dx === 0 && dy === 0) continue;

      if (!body.blocked.down) continue;
      if (Math.abs(body.bottom - platformBody.top) > 8) continue;
      if (body.right <= platformBody.left || body.left >= platformBody.right) continue;

      this.player.x += dx;
      this.player.y += dy;
    }

    for (const platform of this.platformPrev.keys()) {
      if (!seen.has(platform)) this.platformPrev.delete(platform);
    }
  }

  /* ------------------------------------------------------------ effects */

  private floatPopup(x: number, y: number, label: string, color: string): void {
    const text = this.add
      .text(x, y, label, {
        fontFamily: GAME.MONO,
        fontSize: '13px',
        fontStyle: 'bold',
        color,
        stroke: '#0b1220',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.effects + 1);

    this.tweens.add({
      targets: text,
      y: y - 26,
      alpha: 0,
      duration: 620,
      ease: 'Cubic.easeOut',
      onComplete: () => text.destroy(),
    });
  }

  private burst(x: number, y: number, tint: number, quantity: number): void {
    const emitter = this.add.particles(x, y, TEX.particle, {
      speed: { min: 60, max: 190 },
      angle: { min: 200, max: 340 },
      lifespan: 420,
      gravityY: 520,
      scale: { start: 0.9, end: 0 },
      alpha: { start: 1, end: 0 },
      tint,
      emitting: false,
    });
    emitter.setDepth(DEPTH.effects);
    emitter.explode(quantity);
    this.time.delayedCall(700, () => emitter.destroy());
  }
}
