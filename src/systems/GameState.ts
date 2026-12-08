import { bus } from '@/core/EventBus';

export interface CheckpointPos {
  levelId: string;
  x: number;
  y: number;
}

/**
 * Run state that must survive a scene restart: lives, coins, score, checkpoint.
 *
 * Kept as a module singleton on purpose — restarting the GameScene (death,
 * retry) should not wipe the run.
 */
class GameState {
  lives = 3;
  /** Coins collected across the whole run (shown in the HUD). */
  coins = 0;
  score = 0;
  /** Coins collected in the current level (saved as the level best). */
  levelCoins = 0;
  currentLevelId = '';
  cipherKeys = 0;
  requiredKeys = 0;
  deathsInLevel = 0;
  elapsedMs = 0;
  checkpoint?: CheckpointPos;
  private collectedKeyIds = new Set<string>();

  startRun(levelId: string): void {
    this.lives = 3;
    this.coins = 0;
    this.score = 0;
    this.deathsInLevel = 0;
    this.elapsedMs = 0;
    this.checkpoint = undefined;
    this.collectedKeyIds.clear();
    this.startLevel(levelId);
  }

  /** Entering a new level keeps lives/score, resets per-level counters. */
  startLevel(levelId: string): void {
    const sameLevel = this.currentLevelId === levelId;
    if (!sameLevel) {
      this.deathsInLevel = 0;
      this.checkpoint = undefined;
      this.elapsedMs = 0;
      this.collectedKeyIds.clear();
      this.cipherKeys = 0;
    } else if (!this.checkpoint) {
      this.collectedKeyIds.clear();
      this.cipherKeys = 0;
    }
    this.currentLevelId = levelId;
    this.levelCoins = 0;
    this.requiredKeys = 0;
  }

  setRequiredKeys(count: number): void {
    this.requiredKeys = Math.max(0, count);
    bus.emit('keys:changed', { keys: this.cipherKeys, required: this.requiredKeys });
  }

  hasCollectedKey(keyId: string): boolean {
    return this.collectedKeyIds.has(keyId);
  }

  addKey(keyId?: string): void {
    if (keyId) {
      if (this.collectedKeyIds.has(keyId)) return;
      this.collectedKeyIds.add(keyId);
    }
    this.cipherKeys += 1;
    this.addScore(50);
    bus.emit('keys:changed', { keys: this.cipherKeys, required: this.requiredKeys });
  }

  setCheckpoint(x: number, y: number): void {
    this.checkpoint = { levelId: this.currentLevelId, x, y };
  }

  clearCheckpoint(): void {
    this.checkpoint = undefined;
    this.collectedKeyIds.clear();
    this.cipherKeys = 0;
  }

  addCoin(): void {
    this.coins += 1;
    this.levelCoins += 1;
    this.addScore(10);
    bus.emit('coins:changed', { coins: this.coins });
  }

  addScore(points: number): void {
    this.score += points;
    bus.emit('score:changed', { score: this.score });
  }

  /** Returns true when the player still has lives left. */
  loseLife(): boolean {
    this.deathsInLevel += 1;
    this.lives = Math.max(0, this.lives - 1);
    bus.emit('lives:changed', { lives: this.lives });
    return this.lives > 0;
  }

  reset(): void {
    this.lives = 3;
    this.coins = 0;
    this.score = 0;
    this.levelCoins = 0;
    this.currentLevelId = '';
    this.cipherKeys = 0;
    this.requiredKeys = 0;
    this.deathsInLevel = 0;
    this.elapsedMs = 0;
    this.checkpoint = undefined;
    this.collectedKeyIds.clear();
  }
}

export const gameState = new GameState();
