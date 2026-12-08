import Phaser from 'phaser';

const MUTE_KEY = 'decodify.muted.v1';

export const AUDIO_KEYS = {
  jump: 'sfx-jump',
  dash: 'sfx-dash',
  coin: 'sfx-coin',
  shard: 'sfx-shard',
  stomp: 'sfx-stomp',
  hurt: 'sfx-hurt',
  unlock: 'sfx-unlock',
  win: 'sfx-win',
  music: 'bgm-main',
} as const;

let bgmStarted = false;

export function isMuted(): boolean {
  try {
    if (typeof localStorage === 'undefined') return false;
    return localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

export function applySavedMute(scene: Phaser.Scene): boolean {
  const muted = isMuted();
  scene.sound.mute = muted;
  return muted;
}

export function toggleMute(scene: Phaser.Scene): boolean {
  const next = !scene.sound.mute;
  scene.sound.mute = next;
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(MUTE_KEY, next ? '1' : '0');
    }
  } catch {
    // ignore storage failures
  }
  return next;
}

/** Play an optional sound effect safely — never throws if audio files are absent. */
export function playSfx(
  scene: Phaser.Scene,
  key: string,
  config: Phaser.Types.Sound.SoundConfig = {},
): void {
  if (!scene.cache.audio.exists(key)) return;
  try {
    scene.sound.play(key, { volume: 0.5, ...config });
  } catch {
    // Ignore audio context / missing sound errors so gameplay never stalls.
  }
}

/** Start looping background music once after a user gesture, if loaded. */
export function startMusicOnGesture(scene: Phaser.Scene): void {
  if (bgmStarted || !scene.cache.audio.exists(AUDIO_KEYS.music)) return;
  const start = () => {
    if (bgmStarted) return;
    bgmStarted = true;
    try {
      const music = scene.sound.add(AUDIO_KEYS.music, { loop: true, volume: 0.25 });
      music.play();
    } catch {
      bgmStarted = false;
    }
  };

  if (!scene.sound.locked) {
    start();
    return;
  }
  scene.input.keyboard?.once('keydown', start);
  scene.input.once('pointerdown', start);
}
