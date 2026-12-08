import { askJson, askLines } from '@/ai/client';
import { validateLevel } from '@/utils/validateLevel';
import type { LevelDef, SpawnSpec } from '@/types';

export interface NpcAiContext {
  npcName: string;
  levelName: string;
  theme: string;
  deathsInLevel: number;
}

export interface GeneratedStageResult {
  level: LevelDef;
  source: 'ai' | 'fallback';
}

const LEVEL_SCHEMA_SYSTEM = `You design 2D platformer levels for Decodify. Return one valid JSON object ONLY.
Schema:
{
  "id": "ai-vault",
  "world": 2,
  "name": string,
  "theme": "night" | "cyber" | "dusk",
  "playerStart": { "x": 2, "y": 13 },
  "legend": { "#": "solid", "=": "oneway", "^": "spike", "S": "spring" },
  "map": string[],
  "objects": { "type": string, "x": number, "y": number, "requiredKeys"?: number }[],
  "hint": string
}
Rules:
- Map must be rectangular: 44 columns wide, 16 rows tall.
- Bottom 2 rows (14 and 15) should be solid '#' with 1 or 2 gaps of 3-4 tiles.
- '.' is empty. Every other map character must be in "legend".
- playerStart must be on an empty tile above solid ground.
- Include exactly one "goal" object on solid ground near the right side.
- Include 6-10 "coin" objects, 2 "shard" objects, 1-2 "enemy.sentry" or "enemy.hopper" objects.
- No prose, no markdown fences.`;

function isPlayableGeneratedLevel(value: unknown): value is LevelDef {
  if (validateLevel(value, 'ai-vault').errors.length > 0) return false;
  const lvl = value as LevelDef;
  const width = lvl.map[0]?.length ?? 0;
  const height = lvl.map.length;
  return width >= 30 && height >= 12;
}

/**
 * Deterministic, seeded offline fallback level so the AI Bonus Stage feature
 * always produces a fun, validated stage even with the AI server offline.
 */
export function buildOfflineFallbackLevel(seed = 1): LevelDef {
  const variant = Math.abs(Math.floor(seed)) % 3;
  const themes: LevelDef['theme'][] = ['cyber', 'night', 'dusk'];
  const names = ['Vault Alpha', 'Cipher Run', 'Ghost Sector'];

  const gapA = 14 + variant * 2;
  const gapB = 30 + variant;

  const makeFloor = () => {
    const chars = Array.from({ length: 48 }, () => '#');
    for (let x = gapA; x < gapA + 4; x++) chars[x] = '.';
    for (let x = gapB; x < gapB + 4; x++) chars[x] = '.';
    return chars.join('');
  };

  const makeRow = (fill: Array<[number, string]>) => {
    const chars = Array.from({ length: 48 }, () => '.');
    for (const [x, ch] of fill) {
      if (x >= 0 && x < 48) chars[x] = ch;
    }
    return chars.join('');
  };

  const map = [
    makeRow([]),
    makeRow([]),
    makeRow([]),
    makeRow([]),
    makeRow([]),
    makeRow([]),
    makeRow([
      [19, '='],
      [20, '='],
      [21, '='],
      [22, '='],
    ]),
    makeRow([]),
    makeRow([
      [10, '='],
      [11, '='],
      [12, '='],
      [26, '='],
      [27, '='],
      [28, '='],
    ]),
    makeRow([]),
    makeRow([
      [35, '='],
      [36, '='],
      [37, '='],
      [38, '='],
    ]),
    makeRow([
      [40, '#'],
      [41, '#'],
      [42, '#'],
    ]),
    makeRow([[40, '#']]),
    makeRow([
      [12, '^'],
      [13, '^'],
      [24, 'S'],
      [40, '#'],
    ]),
    makeFloor(),
    makeFloor(),
  ];

  const objects: SpawnSpec[] = [
    {
      type: 'npc.cipher',
      x: 5,
      y: 13,
      name: 'Cipher',
      lines: [
        `Offline Vault #${(seed % 99) + 1} synthesized locally.`,
        'Grab the Cipher Key above to breach the firewall.',
        'Connect FreeLLMAPI in .env.local for live LLM stages!',
      ],
    },
    { type: 'coin', x: 7, y: 13 },
    { type: 'coin', x: 8, y: 13 },
    { type: 'coin', x: 10, y: 7 },
    { type: 'coin', x: 11, y: 7 },
    { type: 'shard', x: 16, y: 9 },
    { type: 'key.cipher', x: 20, y: 5 },
    { type: 'enemy.hopper', x: 21, y: 13 },
    { type: 'checkpoint', x: 23, y: 13 },
    { type: 'coin', x: 26, y: 7 },
    { type: 'coin', x: 27, y: 7 },
    { type: 'enemy.sentry', x: 32, y: 10 },
    { type: 'shard', x: 36, y: 9 },
    { type: 'pad.boost', x: 28, y: 13, dir: 1 },
    { type: 'gate.locked', x: 40, y: 13, requiredKeys: 1 },
    { type: 'goal', x: 45, y: 13 },
  ];

  return {
    id: 'ai-vault',
    world: 2,
    name: `${names[variant]} #${(seed % 99) + 1}`,
    theme: themes[variant],
    playerStart: { x: 2, y: 12 },
    legend: { '#': 'solid', '=': 'oneway', '^': 'spike', S: 'spring' },
    hint: 'Bonus Vault: grab the Cipher Key and dash to the exit!',
    map,
    objects,
  };
}

/** Non-blocking contextual NPC dialogue. Returns null on offline/error. */
export async function fetchAdaptiveNpcLines(ctx: NpcAiContext): Promise<string[] | null> {
  const retryTone =
    ctx.deathsInLevel >= 2
      ? `The player died ${ctx.deathsInLevel} times here; give an encouraging tactical tip.`
      : 'Keep it punchy and thematic.';

  return askLines(
    `You are ${ctx.npcName}, an ally in the 2D cyber-platformer Decodify.
The player is in stage "${ctx.levelName}" (theme: ${ctx.theme}).
Abilities: double-jump, Shift/X Cyber Dash, stomping Sentry Drones & Pulse Hoppers.
${retryTone}
Write exactly 3 short lines (max 11 words each). No quotes, no numbering.`,
    { temperature: 0.7 },
  );
}

/**
 * Ask the configured AI gateway to synthesize a validated LevelDef, retrying
 * once with validator feedback if needed, and falling back deterministically
 * when the gateway is offline or returns invalid data.
 */
export async function generateAiLevel(seed: number): Promise<GeneratedStageResult> {
  const prompt = `Design bonus level seed ${seed}: a fast, fair 44x16 platformer stage showcasing Cyber Dash, a spring, coins, shards, and 2 enemies.`;
  const first = await askJson<LevelDef>(prompt, isPlayableGeneratedLevel, {
    system: LEVEL_SCHEMA_SYSTEM,
    temperature: 0.65,
  });

  if (first) {
    return {
      level: { ...first, id: 'ai-vault', world: 2 },
      source: 'ai',
    };
  }

  // Retry once with explicit reminder of strict rectangular constraints.
  const retry = await askJson<LevelDef>(
    `${prompt}\nIMPORTANT: Every row in "map" MUST have identical length (44 chars), bottom rows must have solid '#', and include exactly one "goal" in "objects".`,
    isPlayableGeneratedLevel,
    { system: LEVEL_SCHEMA_SYSTEM, temperature: 0.4 },
  );

  if (retry) {
    return {
      level: { ...retry, id: 'ai-vault', world: 2 },
      source: 'ai',
    };
  }

  return {
    level: buildOfflineFallbackLevel(seed),
    source: 'fallback',
  };
}
