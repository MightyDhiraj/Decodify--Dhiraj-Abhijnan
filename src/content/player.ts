import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { TUNING } from '@/config/physics';
import { bus } from '@/core/EventBus';
import { AUDIO_KEYS, playSfx } from '@/core/sfx';
import { TEX } from '@/core/textures';
import { PLAYER_ANIM, Player } from '@/entities/Player';
import { input } from '@/systems/InputManager';
import type { GameScene } from '@/scenes/GameScene';

export interface PlayerSpec {
  texture: string;
  body: { width: number; height: number; offsetX: number; offsetY: number };
  anims: {
    idle: number[];
    run: number[];
    jump: number[];
    fall: number[];
    hurt: number[];
  };
  runFrameRate: number;
}

export const PLAYER_SPEC: PlayerSpec = {
  texture: TEX.hero,
  body: { width: 16, height: 24, offsetX: 8, offsetY: 5 },
  anims: {
    idle: [0],
    run: [1, 2, 3, 4],
    jump: [5],
    fall: [6],
    hurt: [7],
  },
  runFrameRate: 12,
};

const DASH_SPEED = 560;
const DASH_DURATION_MS = 145;
const DASH_COOLDOWN_MS = 850;

/**
 * CipherRunner: Decodify's custom hero controller.
 *
 * Adds:
 *  - Double Jump (air jump refilled on landing, stomps, springs, or shards)
 *  - Cyber Dash (Shift / X / J) with zero-gravity burst, ghost afterimages,
 *    and instant cooldown reset on enemy stomps or Data Shards.
 */
export class CipherRunner extends Player {
  private airJumps = 1;
  private dashRemainingMs = 0;
  private dashCooldownMs = 0;
  private dashDir = 1;
  private afterimageTimer = 0;

  override update(time: number, delta: number): void {
    if (this.dead) return;

    if (this.body.blocked.down) {
      this.airJumps = 1;
    }

    if (this.dashCooldownMs > 0) {
      this.dashCooldownMs = Math.max(0, this.dashCooldownMs - delta);
    }

    if (this.dashRemainingMs <= 0 && this.dashCooldownMs <= 0 && input.consumeDash()) {
      this.startDash();
    } else if (this.dashRemainingMs > 0) {
      // Drain buffered dash if pressed mid-dash so it doesn't fire late.
      input.consumeDash();
    }

    if (this.dashRemainingMs > 0) {
      this.dashRemainingMs = Math.max(0, this.dashRemainingMs - delta);
      this.body.setAllowGravity(false);
      this.body.setMaxVelocity(DASH_SPEED, TUNING.maxFall);
      this.body.setVelocity(this.dashDir * DASH_SPEED, 0);
      this.play(PLAYER_ANIM.jump, true);

      this.afterimageTimer -= delta;
      if (this.afterimageTimer <= 0) {
        this.afterimageTimer = 32;
        this.spawnAfterimage();
      }

      if (this.dashRemainingMs <= 0) {
        this.body.setAllowGravity(true);
        this.body.setVelocityX(this.dashDir * TUNING.maxRun);
      }

      this.emitDashState();
      return;
    }

    this.body.setAllowGravity(true);
    super.update(time, delta);
    this.emitDashState();
  }

  override refillAbilities(): void {
    this.airJumps = 1;
    this.dashCooldownMs = 0;
    this.emitDashState();
  }

  override springBounce(): void {
    super.springBounce();
    this.airJumps = 1;
  }

  protected override tryAirJump(): boolean {
    if (this.airJumps <= 0) return false;
    this.airJumps -= 1;
    this.body.setVelocityY(-TUNING.jumpVelocity * 0.88);
    playSfx(this.scene, AUDIO_KEYS.jump, { rate: 1.24 });
    this.spawnRingBurst(0x7ef2d0);
    return true;
  }

  private startDash(): void {
    const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    this.dashDir = dir !== 0 ? dir : this.direction;
    this.setFlipX(this.dashDir < 0);
    this.dashRemainingMs = DASH_DURATION_MS;
    this.dashCooldownMs = DASH_COOLDOWN_MS;
    this.afterimageTimer = 0;
    playSfx(this.scene, AUDIO_KEYS.dash, { rate: 1 });
    this.spawnRingBurst(0x38bdf8);
  }

  private emitDashState(): void {
    const ready = this.dashCooldownMs <= 0 && this.dashRemainingMs <= 0;
    const ratio = ready ? 1 : 1 - this.dashCooldownMs / DASH_COOLDOWN_MS;
    bus.emit('dash:changed', { ready, cooldownRatio: Phaser.Math.Clamp(ratio, 0, 1) });
  }

  private spawnAfterimage(): void {
    const ghost = this.scene.add
      .image(this.x, this.y, this.texture.key, this.frame.name)
      .setFlipX(this.flipX)
      .setTint(0x38bdf8)
      .setAlpha(0.55)
      .setDepth(DEPTH.player - 1);

    this.scene.tweens.add({
      targets: ghost,
      alpha: 0,
      scale: 0.88,
      duration: 170,
      onComplete: () => ghost.destroy(),
    });
  }

  private spawnRingBurst(tint: number): void {
    const ring = this.scene.add
      .circle(this.x, this.y + 6, 8, tint, 0.45)
      .setDepth(DEPTH.effects);
    this.scene.tweens.add({
      targets: ring,
      scaleX: 2.2,
      scaleY: 0.85,
      alpha: 0,
      duration: 210,
      onComplete: () => ring.destroy(),
    });
  }
}

/** Build the custom Decodify hero. */
export function createPlayer(scene: GameScene, x: number, y: number): Player {
  return new CipherRunner(scene, x, y, PLAYER_SPEC);
}
