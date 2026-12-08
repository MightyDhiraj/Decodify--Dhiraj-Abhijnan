import { registerEntity } from '@/core/Registry';
import { BoostPad } from '@/entities/BoostPad';
import { Checkpoint } from '@/entities/Checkpoint';
import { CipherKey } from '@/entities/CipherKey';
import { Coin } from '@/entities/Coin';
import { DataShard } from '@/entities/DataShard';
import { Goal } from '@/entities/Goal';
import { LockedGate } from '@/entities/LockedGate';
import { MovingPlatform } from '@/entities/MovingPlatform';
import { Npc } from '@/entities/Npc';
import { PulseHopper } from '@/entities/enemies/PulseHopper';
import { SentryDrone } from '@/entities/enemies/SentryDrone';
import { Walker } from '@/entities/enemies/Walker';

/**
 * ┌──────────────────────────────────────────────────────────────────┐
 * │  YOUR GAME LIVES HERE                                            │
 * └──────────────────────────────────────────────────────────────────┘
 *
 * Every object in a level JSON is created by a factory registered below.
 * `"type": "coin"` in JSON -> the coin factory -> `new Coin(...)`.
 *
 * The built-ins are registered first. Add your own in the PARTICIPANT ZONE.
 *
 * The factory receives pixel coordinates (the level loader has already
 * converted the tile position for you).
 */

/* ------------------------------------------------------------ built-ins */

registerEntity('coin', (scene, spec) => new Coin(scene, spec.x, spec.y));

registerEntity('enemy.walker', (scene, spec) => new Walker(scene, spec.x, spec.y));

registerEntity('goal', (scene, spec) => new Goal(scene, spec.x, spec.y));

registerEntity('platform.moving', (scene, spec) => {
  return new MovingPlatform(scene, spec.x, spec.y, {
    dx: Number(spec.dx ?? 0),
    dy: Number(spec.dy ?? 0),
    speed: Number(spec.speed ?? 80),
  });
});

registerEntity('npc.keeper', (scene, spec) => {
  return new Npc(scene, spec.x, spec.y, {
    name: String(spec.name ?? 'Keeper'),
    lines: Array.isArray(spec.lines) ? spec.lines.map(String) : [],
    // Optional: `"texture": "npc-smith"` in level JSON after preloading
    // `assets/npc-smith.png`. See docs/CHARACTERS.md.
    texture: typeof spec.texture === 'string' ? spec.texture : undefined,
  });
});

/* ------------------------------------------------- PARTICIPANT ZONE ___ */

registerEntity('shard', (scene, spec) => new DataShard(scene, spec.x, spec.y));

registerEntity('key.cipher', (scene, spec) => new CipherKey(scene, spec.x, spec.y));

registerEntity('gate.locked', (scene, spec) => {
  return new LockedGate(scene, spec.x, spec.y, Number(spec.requiredKeys ?? 1));
});

registerEntity('checkpoint', (scene, spec) => new Checkpoint(scene, spec.x, spec.y));

registerEntity('pad.boost', (scene, spec) => {
  return new BoostPad(scene, spec.x, spec.y, Number(spec.dir ?? 1));
});

registerEntity('enemy.sentry', (scene, spec) => new SentryDrone(scene, spec.x, spec.y));

registerEntity('enemy.hopper', (scene, spec) => new PulseHopper(scene, spec.x, spec.y));

registerEntity('npc.cipher', (scene, spec) =>
  new Npc(scene, spec.x, spec.y, {
    name: String(spec.name ?? 'Cipher'),
    lines: Array.isArray(spec.lines)
      ? spec.lines.map(String)
      : [
          'Double-jump mid-air, or hit SHIFT / X to Cyber Dash!',
          'Data Shards refill your dash instantly.',
          'Grab Cipher Keys to open firewall gates.',
        ],
  }).setTint(0x7ef2d0),
);

registerEntity('npc.byte', (scene, spec) =>
  new Npc(scene, spec.x, spec.y, {
    name: String(spec.name ?? 'Byte'),
    lines: Array.isArray(spec.lines)
      ? spec.lines.map(String)
      : [
          'Sentry Drones flash amber right before they lunge.',
          'Stomp them from above to refresh your dash.',
          'Checkpoints keep your spawn safe if you slip.',
        ],
  }).setTint(0xffd166),
);

// Nothing else needed: importing this file runs the registrations.
