# Decodify: Decode December Online Preliminary

> **Team:** Dhiraj & Abhijnan  
> A 2D Phaser 3 + TypeScript cyber-platformer built on the **Decodify** starter kit for the **Decode December: Online Preliminary Hackathon**.

---

## Quickstart

**Prerequisites:** Node.js `22.12+` LTS (`node -v`)

```bash
npm install
npm run dev
```

*(On Windows PowerShell, use `npm.cmd install` and `npm.cmd run dev` if script execution is restricted.)*

Open the printed local URL (usually `http://localhost:5173`), click the canvas if needed, and press **Enter** to start.

---

## Controls

| Action | Keys |
| :--- | :--- |
| Move | `A` / `D` or `←` / `→` |
| Jump / Double Jump | `Space`, `W`, `Z`, or `↑` |
| Cyber Dash | `Shift`, `X`, or `J` *(refills on stomp, Boost Pad, or Data Shard)* |
| Pause | `Esc` or `P` |
| Restart Level | `R` |
| Mute / Unmute Audio | `M` |
| Generate AI Bonus Vault *(Level Select)* | `G` |
| Unlock All Levels *(Judge Shortcut on Level Select)* | `U` |
| Live Physics Tuning Panel | `~` (backtick) |
| Erase Saved Progress *(Title Screen)* | Press `R` twice |

Touch devices automatically get on-screen controls (including a Dash button).

---

## Hackathon Changes Summary

### 1. Added Worlds & Levels
- **World 1 — Signal Fields:** Kept `1-1` (*First Steps*) and `1-2` (*The Toolkit*), and added **`1-3` (*Cipher Spire*)** with a starry `night` theme introducing Double Jump, Cyber Dash, Boost Pads, Checkpoints, and Pulse Hoppers.
- **World 2 — Firewall Core:** Added **`2-1` (*Firewall Breach*)** and **`2-2` (*Root Access*)** with a neon `cyber` theme, Sentry Drones, multi-key Firewall Gates, moving platforms, and multi-checkpoint progression.

### 2. Custom Mechanics, Entities & Polish
- **Custom Hero (`CipherRunner` in `src/content/player.ts`):**
  - **Double Jump** (`tryAirJump`) + zero-gravity **Cyber Dash** with ghost afterimages and a live HUD cooldown bar.
  - Instant ability recharge on enemy stomps, Boost Pads, or Data Shards.
  - Custom cyber-runner procedural spritesheet (`drawHero` in `src/core/textures.ts`).
- **Original Enemies:**
  - `enemy.sentry` (`SentryDrone`): Hovering drone that patrols, telegraphs amber when locking onto the player, and lunges horizontally.
  - `enemy.hopper` (`PulseHopper`): Spring-legged stalker bot that charges and leaps toward nearby players while respecting ledges.
- **Original Interactive Entities:**
  - `shard` (`DataShard`): Awards `+50` bonus points and immediately refills Dash + Double Jump.
  - `key.cipher` (`CipherKey`) & `gate.locked` (`LockedGate`): Puzzle-platforming firewall gates requiring one or more Cipher Keys to decrypt.
  - `checkpoint` (`Checkpoint`): Syncs mid-level respawn points and preserves collected Cipher Keys across same-level restarts.
  - `pad.boost` (`BoostPad`): Directional launch pad that boosts velocity and resets air abilities.
- **Audio & UI Polish (`src/core/sfx.ts`, `HudScene.ts`, `ResultScene.ts`):**
  - Procedural `.wav` SFX & chiptune loop in `public/audio/` with a persisted `M` mute toggle (and safe silent fallback if audio files are removed).
  - Speedrun timer, Dash Ready bar, Cipher Key counter, floating score popups, and particle bursts.

### 3. Optional AI Bonus Track & Offline Fallback (`src/ai/decodifyAi.ts`)
- **AI Bonus Vault (`G` on Level Select):** Uses `askJson()` via `src/ai/client.ts` to synthesize a `44x16` stage validated by `validateLevel()` (with automatic retry on validation errors). When no AI server is configured or reachable, it falls back seamlessly to a deterministic seeded vault (`buildOfflineFallbackLevel`).
- **Adaptive NPC Dialogue:** Non-blocking `askLines()` call enriches level NPCs (`npc.cipher`, `npc.byte`) based on stage theme and retry count, falling back cleanly to authored JSON lines offline.

---

## Asset & Audio Credits
- **Graphics & Sprites:** 100% procedurally generated on HTML5 Canvas in `src/core/textures.ts` and `src/core/background.ts`.
- **Audio:** 100% original procedural `.wav` waveforms in `public/audio/` (`jump.wav`, `dash.wav`, `coin.wav`, `shard.wav`, `stomp.wav`, `hurt.wav`, `unlock.wav`, `win.wav`, `music.wav`) generated via `scripts/generate-audio.mjs`.

---

## Verification & Scripts

Run `npm run check` before submitting to verify the `Decodify` identity check, hardcoded-secret scan, level validation, TypeScript types, unit tests, and production build:

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start Vite dev server (`http://localhost:5173`) |
| `npm run check` | Run identity check, secret scan, `validate`, `typecheck`, `test`, and `build` |
| `npm run validate` | Validate all level JSON maps, spawns, and goals |
| `npm run typecheck` | Run `tsc --noEmit` |
| `npm test` | Run Vitest unit tests |
| `npm run build` | Build production static bundle into `dist/` |
| `npm run test:e2e` | Run Playwright smoke test (`npx playwright install chromium` once) |

> **For Judges:** On **Level Select**, press **`U`** to unlock all 5 campaign stages immediately, or **`G`** to test the AI Bonus Vault (works both with a local `/llm` gateway and offline).
