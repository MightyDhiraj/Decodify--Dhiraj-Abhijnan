import fs from 'node:fs';
import path from 'node:path';

const OUT_DIR = path.resolve(process.cwd(), 'public/audio');
const SAMPLE_RATE = 22050;

function writeWav(filename, samples) {
  const numSamples = samples.length;
  const buffer = Buffer.alloc(44 + numSamples * 2);

  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + numSamples * 2, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(SAMPLE_RATE, 24);
  buffer.writeUInt32LE(SAMPLE_RATE * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(numSamples * 2, 40);

  for (let i = 0; i < numSamples; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    buffer.writeInt16LE(Math.round(clamped * 32767), 44 + i * 2);
  }

  fs.writeFileSync(path.join(OUT_DIR, filename), buffer);
}

function synth(durationSec, fn) {
  const len = Math.floor(SAMPLE_RATE * durationSec);
  const out = new Float32Array(len);
  let phase = 0;
  for (let i = 0; i < len; i++) {
    const t = i / SAMPLE_RATE;
    const progress = i / len;
    const { freq, amp, wave = 'square' } = fn(t, progress);
    phase += (2 * Math.PI * freq) / SAMPLE_RATE;
    let raw = 0;
    if (wave === 'sine') raw = Math.sin(phase);
    else if (wave === 'triangle') raw = 2 * Math.abs(2 * ((phase / (2 * Math.PI)) % 1) - 1) - 1;
    else if (wave === 'noise') raw = Math.random() * 2 - 1;
    else raw = Math.sin(phase) >= 0 ? 1 : -1;
    out[i] = raw * amp;
  }
  return out;
}

fs.mkdirSync(OUT_DIR, { recursive: true });

// Jump: crisp upward sweep
writeWav(
  'jump.wav',
  synth(0.14, (_t, p) => ({
    freq: 260 + p * 420,
    amp: 0.25 * (1 - p),
    wave: 'square',
  })),
);

// Dash: punchy synth whoosh
writeWav(
  'dash.wav',
  synth(0.16, (_t, p) => ({
    freq: 520 - p * 300,
    amp: 0.28 * (1 - p),
    wave: 'triangle',
  })),
);

// Coin: bright 2-note chime
writeWav(
  'coin.wav',
  synth(0.16, (_t, p) => ({
    freq: p < 0.4 ? 987.77 : 1318.51,
    amp: 0.26 * (1 - p * 0.8),
    wave: 'square',
  })),
);

// Shard: sparkling 3-note arpeggio
writeWav(
  'shard.wav',
  synth(0.24, (_t, p) => ({
    freq: p < 0.33 ? 784 : p < 0.66 ? 1046.5 : 1567.98,
    amp: 0.25 * (1 - p * 0.7),
    wave: 'triangle',
  })),
);

// Stomp: punchy low drop
writeWav(
  'stomp.wav',
  synth(0.13, (_t, p) => ({
    freq: 240 - p * 165,
    amp: 0.32 * (1 - p),
    wave: 'square',
  })),
);

// Hurt: descending buzz
writeWav(
  'hurt.wav',
  synth(0.22, (_t, p) => ({
    freq: 220 - p * 140,
    amp: 0.3 * (1 - p),
    wave: 'square',
  })),
);

// Unlock / Checkpoint: rising triad
writeWav(
  'unlock.wav',
  synth(0.26, (_t, p) => ({
    freq: p < 0.33 ? 523.25 : p < 0.66 ? 659.25 : 783.99,
    amp: 0.24 * (1 - p * 0.6),
    wave: 'triangle',
  })),
);

// Win: celebratory fanfare
writeWav(
  'win.wav',
  synth(0.48, (_t, p) => ({
    freq: p < 0.25 ? 523.25 : p < 0.5 ? 659.25 : p < 0.75 ? 783.99 : 1046.5,
    amp: 0.26 * (1 - p * 0.5),
    wave: 'triangle',
  })),
);

// Ambient chiptune loop (4 seconds, clean seamless bar)
const notes = [261.63, 329.63, 392.0, 523.25, 293.66, 349.23, 440.0, 587.33];
writeWav(
  'music.wav',
  synth(4.0, (t) => {
    const step = Math.floor(t * 4) % notes.length;
    const local = (t * 4) % 1;
    const env = Math.max(0, 1 - local * 0.75);
    return {
      freq: notes[step],
      amp: 0.1 * env,
      wave: 'triangle',
    };
  }),
);

console.log('Generated audio files in public/audio/');
