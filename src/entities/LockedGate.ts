import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { TEX } from '@/core/textures';
import type { GameScene } from '@/scenes/GameScene';

/**
 * Energy firewall barrier that blocks passage until enough Cipher Keys are
 * collected (`requiredKeys`, defaulting to 1).
 */
export class LockedGate extends Phaser.Physics.Arcade.Image {
  declare body: Phaser.Physics.Arcade.StaticBody;

  readonly requiredKeys: number;
  private unlocked = false;

  constructor(scene: GameScene, x: number, y: number, requiredKeys = 1) {
    super(scene, x, y - GAME.TILE_SIZE / 2, TEX.gate);
    this.requiredKeys = Math.max(1, requiredKeys);

    this.setDepth(DEPTH.tiles + 2);
    scene.add.existing(this);
    scene.physics.add.existing(this, true);
    scene.groups.gates.add(this);

    this.body.setSize(24, 64);
    this.body.setOffset(4, 0);
    this.body.updateFromGameObject();
  }

  tryUnlock(collectedKeys: number): boolean {
    if (this.unlocked || collectedKeys < this.requiredKeys) return false;
    this.unlocked = true;
    this.body.enable = false;

    this.scene.tweens.add({
      targets: this,
      alpha: 0,
      scaleY: 0.1,
      duration: 260,
      ease: 'Cubic.easeIn',
      onComplete: () => this.destroy(),
    });
    return true;
  }
}
