import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { TEX } from '@/core/textures';
import type { GameScene } from '@/scenes/GameScene';

/**
 * Directional neon boost pad that launches the player forward and slightly up.
 */
export class BoostPad extends Phaser.Physics.Arcade.Image {
  declare body: Phaser.Physics.Arcade.StaticBody;

  readonly dir: 1 | -1;
  private cooldownUntil = 0;

  constructor(scene: GameScene, x: number, y: number, dir = 1) {
    super(scene, x, y, TEX.boostPad);
    this.dir = dir < 0 ? -1 : 1;
    this.setFlipX(this.dir < 0);
    this.setDepth(DEPTH.hazards);

    scene.add.existing(this);
    scene.physics.add.existing(this, true);
    scene.groups.boostPads.add(this);

    this.body.setSize(28, 16);
    this.body.setOffset(2, 16);
    this.body.updateFromGameObject();
  }

  trigger(time: number): boolean {
    if (time < this.cooldownUntil) return false;
    this.cooldownUntil = time + 260;
    this.scene.tweens.add({
      targets: this,
      scaleX: 1.25,
      scaleY: 0.75,
      duration: 80,
      yoyo: true,
    });
    return true;
  }
}
