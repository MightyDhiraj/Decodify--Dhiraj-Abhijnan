import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildOfflineFallbackLevel,
  fetchAdaptiveNpcLines,
  generateAiLevel,
} from '@/ai/decodifyAi';
import { WORLDS } from '@/levels/worlds';
import { gameState } from '@/systems/GameState';
import { validateLevel } from '@/utils/validateLevel';

describe('Decodify hackathon extensions', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    gameState.reset();
  });

  it('validates every registered campaign level across all worlds', () => {
    const levels = WORLDS.flatMap((world) => world.levels);
    expect(levels.length).toBeGreaterThanOrEqual(5);

    for (const level of levels) {
      const result = validateLevel(level, level.id);
      expect(result.errors).toEqual([]);
      expect(result.warnings).toEqual([]);
    }
  });

  it('builds valid deterministic offline fallback levels for every variant', () => {
    for (const seed of [0, 1, 2, 5]) {
      const level = buildOfflineFallbackLevel(seed);
      const result = validateLevel(level, `seed-${seed}`);
      expect(result.errors).toEqual([]);
      expect(result.warnings).toEqual([]);
      expect(level.id).toBe('ai-vault');
    }
  });

  it('falls back cleanly when AI endpoint is offline or unreachable', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Network offline')));

    const stage = await generateAiLevel(3);
    expect(stage.source).toBe('fallback');
    expect(validateLevel(stage.level, 'ai-fallback').errors).toEqual([]);

    const lines = await fetchAdaptiveNpcLines({
      npcName: 'Cipher',
      levelName: 'Cipher Spire',
      theme: 'night',
      deathsInLevel: 2,
    });
    expect(lines).toBeNull();
  });

  it('preserves checkpoint and collected cipher keys across same-level restarts', () => {
    gameState.startRun('2-2');
    gameState.setRequiredKeys(2);
    gameState.setCheckpoint(640, 440);
    gameState.addKey('608,144');

    // Simulate player dying and restarting the same level at checkpoint
    gameState.startLevel('2-2');
    expect(gameState.checkpoint).toEqual({ levelId: '2-2', x: 640, y: 440 });
    expect(gameState.cipherKeys).toBe(1);
    expect(gameState.hasCollectedKey('608,144')).toBe(true);

    // Prevent double-counting the same key
    gameState.addKey('608,144');
    expect(gameState.cipherKeys).toBe(1);

    // Moving to a new level clears checkpoint and keys
    gameState.startLevel('1-1');
    expect(gameState.checkpoint).toBeUndefined();
    expect(gameState.cipherKeys).toBe(0);
  });
});
