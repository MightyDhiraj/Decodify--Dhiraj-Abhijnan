import Phaser from 'phaser';
import { generateAiLevel } from '@/ai/decodifyAi';
import { GAME, SCENES } from '@/config/game';
import { resolveTheme } from '@/config/theme';
import { createBackground } from '@/core/background';
import { bus } from '@/core/EventBus';
import { WORLDS, registerLevel, type World } from '@/levels/worlds';
import { save } from '@/systems/SaveManager';
import { gameState } from '@/systems/GameState';
import type { LevelDef } from '@/types';

interface Card {
  level?: LevelDef;
  isAiCard?: boolean;
  container: Phaser.GameObjects.Container;
  frame: Phaser.GameObjects.Rectangle;
  badge: Phaser.GameObjects.Text;
  locked: boolean;
}

/**
 * Level select. Shows every level across worlds, greys out locked ones,
 * exposes the `U` judge unlock shortcut, and includes the AI Bonus Vault.
 */
export class LevelSelectScene extends Phaser.Scene {
  private cards: Card[] = [];
  private selected = 0;
  private aiSeed = 1;
  private generatingAi = false;

  constructor() {
    super(SCENES.LEVEL_SELECT);
  }

  create(): void {
    this.cards = [];
    this.generatingAi = false;

    const theme = resolveTheme('night');
    createBackground(this, theme, GAME.WIDTH);

    this.add
      .text(GAME.WIDTH / 2, 42, 'Choose a Level', {
        fontFamily: GAME.FONT,
        fontSize: '38px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#1b2430',
        strokeThickness: 8,
      })
      .setOrigin(0.5);

    this.add
      .text(GAME.WIDTH / 2, 78, 'Beat a stage to unlock the next — or press U to unlock all', {
        fontFamily: GAME.FONT,
        fontSize: '14px',
        color: '#e6f0ff',
      })
      .setOrigin(0.5);

    const rowY = [184, 368];
    WORLDS.forEach((world, worldIndex) => {
      const y = rowY[worldIndex] ?? 184 + worldIndex * 184;
      this.add
        .text(GAME.WIDTH / 2, y - 78, world.name, {
          fontFamily: GAME.MONO,
          fontSize: '13px',
          color: '#ffe9a8',
        })
        .setOrigin(0.5);

      const isLastWorld = worldIndex === WORLDS.length - 1;
      const count = world.levels.length + (isLastWorld ? 1 : 0);
      const width = 212;
      const gap = 26;
      const total = count * width + (count - 1) * gap;

      world.levels.forEach((level, localIndex) => {
        const x = GAME.WIDTH / 2 - total / 2 + width / 2 + localIndex * (width + gap);
        this.createLevelCard(world, level, x, y, width);
      });

      if (isLastWorld) {
        const x = GAME.WIDTH / 2 - total / 2 + width / 2 + world.levels.length * (width + gap);
        this.createAiCard(x, y, width);
      }
    });

    this.add
      .text(
        GAME.WIDTH / 2,
        GAME.HEIGHT - 26,
        '← → ↑ ↓  select     ENTER  play     G  AI Vault     1-9  quick     U  unlock all     ESC  back',
        { fontFamily: GAME.MONO, fontSize: '12px', color: '#dbe7ff' },
      )
      .setOrigin(0.5);

    this.select(0);

    this.input.keyboard?.on('keydown-LEFT', () => this.move(-1));
    this.input.keyboard?.on('keydown-RIGHT', () => this.move(1));
    this.input.keyboard?.on('keydown-UP', () => this.move(-3));
    this.input.keyboard?.on('keydown-DOWN', () => this.move(3));
    this.input.keyboard?.on('keydown-ENTER', () => this.startSelected());
    this.input.keyboard?.on('keydown-SPACE', () => this.startSelected());
    this.input.keyboard?.on('keydown-G', () => void this.launchAiVault());
    this.input.keyboard?.on('keydown-U', () => {
      save.unlockAll(WORLDS.flatMap((w) => w.levels.map((l) => l.id)));
      this.scene.restart();
    });
    this.input.keyboard?.on('keydown-ESC', () => this.scene.start(SCENES.TITLE));
    this.input.keyboard?.on('keydown', (event: KeyboardEvent) => {
      const match = /^Digit([1-9])$/.exec(event.code);
      if (!match) return;
      const index = Number(match[1]) - 1;
      if (index < this.cards.length) {
        this.select(index);
        this.startSelected();
      }
    });
  }

  private createLevelCard(_world: World, level: LevelDef, x: number, y: number, width: number): void {
    const unlocked = save.isUnlocked(level.id);
    const height = 126;

    const frame = this.add.rectangle(0, 0, width, height, 0x16202e, 0.92).setOrigin(0.5);
    frame.setStrokeStyle(2, 0xffffff, 0.2);

    const number = this.add
      .text(0, -height / 2 + 8, level.id, {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        color: '#9fb4cc',
      })
      .setOrigin(0.5, 0);

    const name = this.add
      .text(0, -14, level.name, {
        fontFamily: GAME.FONT,
        fontSize: '19px',
        color: unlocked ? '#ffffff' : '#7d8ea6',
        align: 'center',
        wordWrap: { width: width - 24 },
      })
      .setOrigin(0.5);

    const best = save.bestFor(level.id);
    const stats = this.add
      .text(0, 22, best ? `best  ${best.coins} coins · ${best.score} pts` : 'not played yet', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        color: '#b9c9dd',
        align: 'center',
      })
      .setOrigin(0.5);

    const badge = this.add
      .text(0, height / 2 - 20, unlocked ? 'PLAY' : 'LOCKED', {
        fontFamily: GAME.FONT,
        fontSize: '13px',
        fontStyle: 'bold',
        color: unlocked ? '#7ef2d0' : '#c98a8a',
      })
      .setOrigin(0.5);

    const container = this.add.container(x, y, [frame, number, name, stats, badge]);
    container.setSize(width, height);
    container.setInteractive({ useHandCursor: true });

    const cardIndex = this.cards.length;
    container.on('pointerover', () => this.select(cardIndex));
    container.on('pointerdown', () => {
      this.select(cardIndex);
      this.startSelected();
    });

    this.cards.push({ level, container, frame, badge, locked: !unlocked });
  }

  private createAiCard(x: number, y: number, width: number): void {
    const height = 126;
    const frame = this.add.rectangle(0, 0, width, height, 0x132a36, 0.94).setOrigin(0.5);
    frame.setStrokeStyle(2, 0x00f5d4, 0.45);

    const tag = this.add
      .text(0, -height / 2 + 8, 'BONUS · [G]', {
        fontFamily: GAME.MONO,
        fontSize: '12px',
        color: '#7ef2d0',
      })
      .setOrigin(0.5, 0);

    const name = this.add
      .text(0, -14, 'AI Bonus Vault', {
        fontFamily: GAME.FONT,
        fontSize: '19px',
        color: '#ffffff',
        align: 'center',
      })
      .setOrigin(0.5);

    const desc = this.add
      .text(0, 18, 'LLM + offline fallback', {
        fontFamily: GAME.MONO,
        fontSize: '11px',
        color: '#b9c9dd',
        align: 'center',
      })
      .setOrigin(0.5);

    const badge = this.add
      .text(0, height / 2 - 20, 'GENERATE', {
        fontFamily: GAME.FONT,
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#ffd166',
      })
      .setOrigin(0.5);

    const container = this.add.container(x, y, [frame, tag, name, desc, badge]);
    container.setSize(width, height);
    container.setInteractive({ useHandCursor: true });

    const cardIndex = this.cards.length;
    container.on('pointerover', () => this.select(cardIndex));
    container.on('pointerdown', () => {
      this.select(cardIndex);
      void this.launchAiVault();
    });

    this.cards.push({ isAiCard: true, container, frame, badge, locked: false });
  }

  private select(index: number): void {
    if (this.cards.length === 0) return;
    this.selected = ((index % this.cards.length) + this.cards.length) % this.cards.length;
    this.cards.forEach((card, i) => {
      const active = i === this.selected;
      card.frame.setStrokeStyle(
        active ? 3 : 2,
        active ? 0xffd166 : card.isAiCard ? 0x00f5d4 : 0xffffff,
        active ? 0.95 : card.isAiCard ? 0.45 : 0.2,
      );
      card.frame.setFillStyle(
        active ? (card.isAiCard ? 0x1a3b4c : 0x1f2d40) : card.isAiCard ? 0x132a36 : 0x16202e,
        0.94,
      );
    });
  }

  private move(delta: number): void {
    this.select(this.selected + delta);
  }

  private startSelected(): void {
    const card = this.cards[this.selected];
    if (!card) return;

    if (card.isAiCard) {
      void this.launchAiVault();
      return;
    }

    if (!card.level || card.locked) {
      this.cameras.main.shake(120, 0.004);
      return;
    }

    gameState.startRun(card.level.id);
    this.scene.start(SCENES.GAME, { levelId: card.level.id });
  }

  private async launchAiVault(): Promise<void> {
    if (this.generatingAi) return;
    this.generatingAi = true;

    const aiCard = this.cards.find((c) => c.isAiCard);
    aiCard?.badge.setText('SYNTHESIZING...');

    const seed = this.aiSeed++;
    const result = await generateAiLevel(seed);
    if (!this.scene.isActive(SCENES.LEVEL_SELECT)) return;

    registerLevel(result.level);
    save.unlock(result.level.id);
    gameState.startRun(result.level.id);
    this.scene.start(SCENES.GAME, { levelId: result.level.id });
    this.time.delayedCall(450, () => {
      bus.emit('toast', {
        text:
          result.source === 'ai'
            ? `AI synthesized: ${result.level.name}`
            : `AI offline — loaded deterministic ${result.level.name}`,
      });
    });
  }
}
