import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import { TEX } from '@/core/textures';
import type { GameScene } from '@/scenes/GameScene';

/**
 * Cyber checkpoint beacon. Touching it saves the respawn point for the level.
 */
export class Checkpoint extends Phaser.Physics.Arcade.Sprite {
  declare body: Phaser.Physics.Arcade.StaticBody;

  private activated = false;

  constructor(scene: GameScene, x: number, y: number, alreadyActive = false) {
    super(scene, x, y + GAME.TILE_SIZE / 2, TEX.checkpoint, alreadyActive ? 1 : 0);
    this.activated = alreadyActive;
    this.setOrigin(0.5, 1);
    this.setDepth(DEPTH.items - 1);

    scene.add.existing(this);
    scene.physics.add.existing(this, true);
    scene.groups.checkpoints.add(this);

    this.body.setSize(24, 56);
    this.body.setOffset(4, 8);
    this.body.updateFromGameObject();
  }

  activate(): boolean {
    if (this.activated) return false;
    this.activated = true;
    this.setFrame(1);
    this.scene.tweens.add({
      targets: this,
      scaleY: 1.15,
      duration: 110,
      yoyo: true,
    });
    return true;
  }
}
