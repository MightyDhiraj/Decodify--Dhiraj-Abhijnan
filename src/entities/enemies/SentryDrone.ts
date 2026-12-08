import { TEX } from '@/core/textures';
import { Enemy } from '@/entities/Enemy';
import type { GameScene } from '@/scenes/GameScene';

type SentryMode = 'patrol' | 'telegraph' | 'lunge' | 'recover';

/**
 * Hovering cyber sentry drone.
 *
 * Patrols horizontally along a corridor. When the player enters detection
 * range at a matching height, it flashes amber (telegraph) before lunging.
 */
export class SentryDrone extends Enemy {
  private dir = -1;
  private aiMode: SentryMode = 'patrol';
  private modeUntil = 0;
  private baseY: number;

  constructor(scene: GameScene, x: number, y: number) {
    super(scene, x, y, TEX.sentry, 0);
    this.points = 200;
    this.speed = 74;
    this.baseY = y;

    scene.groups.enemies.add(this);
    this.body.setAllowGravity(false);
    this.body.setSize(24, 18);
    this.body.setOffset(4, 7);
    this.play('sentry-hover');
  }

  protected tick(time: number, _delta: number): void {
    const player = (this.scene as GameScene).player;

    if (this.body.blocked.left) this.dir = 1;
    if (this.body.blocked.right) this.dir = -1;

    if (this.aiMode === 'patrol') {
      this.setVelocityX(this.dir * this.speed);
      this.setVelocityY(Math.sin(time / 240) * 18);
      this.y = this.baseY + Math.sin(time / 260) * 6;
      this.clearTint();

      if (player && !player.dead) {
        const dx = player.x - this.x;
        const dy = Math.abs(player.y - this.y);
        if (Math.abs(dx) < 220 && dy < 48) {
          this.dir = dx >= 0 ? 1 : -1;
          this.aiMode = 'telegraph';
          this.modeUntil = time + 340;
          this.setVelocity(0, 0);
          this.setTint(0xffbe55);
        }
      }
    } else if (this.aiMode === 'telegraph') {
      this.setVelocity(0, 0);
      if (time >= this.modeUntil) {
        this.aiMode = 'lunge';
        this.modeUntil = time + 480;
        this.setTint(0xff6b6b);
        this.setVelocityX(this.dir * 250);
      }
    } else if (this.aiMode === 'lunge') {
      this.setVelocityX(this.dir * 250);
      this.setVelocityY(0);
      if (time >= this.modeUntil || this.body.blocked.left || this.body.blocked.right) {
        this.aiMode = 'recover';
        this.modeUntil = time + 460;
        this.setVelocityX(0);
        this.clearTint();
      }
    } else if (this.aiMode === 'recover') {
      this.setVelocity(0, 0);
      if (time >= this.modeUntil) {
        this.aiMode = 'patrol';
      }
    }

    this.setFlipX(this.dir > 0);
  }
}
