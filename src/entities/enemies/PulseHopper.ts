import { TEX } from '@/core/textures';
import { Enemy } from '@/entities/Enemy';
import type { GameScene } from '@/scenes/GameScene';

/**
 * Spring-loaded stalker bot.
 *
 * Pauses briefly on the floor, then hops toward the hero when nearby (or
 * patrols with rhythmic hops otherwise). Turns cleanly at walls and ledges.
 */
export class PulseHopper extends Enemy {
  private dir = -1;
  private nextHopAt = 0;

  constructor(scene: GameScene, x: number, y: number) {
    super(scene, x, y, TEX.hopper, 0);
    this.points = 150;
    this.speed = 115;

    scene.groups.enemies.add(this);
    this.body.setSize(22, 22);
    this.body.setOffset(5, 8);
    this.play('hopper-idle');
  }

  protected tick(time: number, _delta: number): void {
    if (this.body.blocked.left) this.dir = 1;
    if (this.body.blocked.right) this.dir = -1;

    const scene = this.scene as GameScene;
    const onGround = this.body.blocked.down;

    if (onGround) {
      this.setVelocityX(0);
      this.setFrame(1);

      if (time >= this.nextHopAt) {
        if (scene.player && !scene.player.dead) {
          const dx = scene.player.x - this.x;
          if (Math.abs(dx) < 280) {
            this.dir = dx >= 0 ? 1 : -1;
          }
        }

        // Avoid leaping blindly off a cliff if patrolling without aggro.
        if (scene.level) {
          const aheadX = this.x + this.dir * 26;
          const footY = this.body.bottom + 8;
          if (!scene.level.isSolidAt(aheadX, footY)) {
            this.dir *= -1;
          }
        }

        this.setVelocity(this.dir * this.speed, -360);
        this.setFrame(0);
        this.nextHopAt = time + 950;
      }
    } else {
      this.setVelocityX(this.dir * this.speed);
      this.setFrame(0);
    }

    this.setFlipX(this.dir > 0);
  }
}
