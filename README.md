<p align="center">
  <a href="https://crixppp.github.io/Hunted2/">
    <img src="docs/assets/hunted2-banner.svg" alt="Hunted 2 — live-action hide-and-seek. One hunter. Everyone else hides. Your phone gives you away." width="1200" />
  </a>
</p>

<div align="center">

# Hunted 2

**A phone companion for live-action hide-and-seek.**

[**Play now ↗**](https://crixppp.github.io/Hunted2/) · [How to play](docs/PLAYING.md) · [Development](docs/DEVELOPMENT.md) · [Original Hunted](https://github.com/crixppp/hunted)

[![Build and browser checks](https://github.com/crixppp/Hunted2/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/crixppp/Hunted2/actions/workflows/ci.yml)

4–12 players · Three modes · Installable · Offline ready · No accounts

</div>

---

## The game

Choose one hunter. Everyone else hides with a phone. Each prey’s phone sounds at repeating intervals, giving away their position. The intervals shorten as the hunt continues, then panic mode raises the pressure. The last prey standing wins; an optional deadline lets every remaining prey win when time runs out.

Hunted 2 is built for playing together **in person**. Share a setup and a scheduled start across phones; each phone runs its own timer. Online rooms and live player tracking are not included.

## Built for the hunt

| Feature                     | What it does                                                                                                   |
| --------------------------- | -------------------------------------------------------------------------------------------------------------- |
| **Your rules**              | Set hiding time, cue ranges, panic timing and an optional round deadline.                                      |
| **One setup, every phone**  | Share all settings through a QR code, link or the phone’s share sheet. Player names stay on the host’s device. |
| **A shared start**          | Schedule a start in 2, 5 or 10 minutes so ready phones enter the hiding phase together.                        |
| **Smoother panic**          | Cue intervals shorten gradually, preserving the pending cue when panic begins.                                 |
| **Sound + haptics**         | Synthesized reveal cues and distinct phase vibrations on supported devices.                                    |
| **Recover your hunt**       | Restore elapsed time after a reload, with at most one catch-up cue.                                            |
| **Results that make sense** | Survival time, cues sent and local bests, separated by ruleset.                                                |
| **Ready offline**           | Install the app and play with locally cached fonts, sounds and QR generation.                                  |

## Start a round

1. **Set up.** Choose a mode, enter 4–12 names and pick a hunter at random.
2. **Share.** Adjust the rules if needed, optionally schedule a shared start, then share the QR code or setup link.
3. **Get ready.** Every prey opens the setup, rolls an interval, tests their cue and taps **Start** or **Ready for shared start**.
4. **Hide and hunt.** The hunter waits through hiding time. Prey mark themselves caught; the last prey finishes the round, or survivors win at the deadline.

Keep phones **visible and unlocked** during play. Test audio on every phone, enable automatic date and time for shared starts, and agree on a safe play area and stop word. The [player guide](docs/PLAYING.md) covers the full rules and device behavior.

### Choose the pace

| Mode          | Starting cue range | Shortens each minute | Panic begins |
| ------------- | ------------------ | -------------------- | ------------ |
| **Classic**   | 15–90 seconds      | 2 seconds            | 5 minutes    |
| **Blitz**     | 10–45 seconds      | 3 seconds            | 3 minutes    |
| **Endurance** | 30–120 seconds     | 2 seconds            | 8 minutes    |

Every preset includes **30 seconds to hide**. Open **Game settings** to change the timing. Hunt duration begins after hiding; waiting for a scheduled start does not count toward it.

## Experience the remaster

[![From the original Hunted to Hunted 2. Explore the animated upgrade reveal with music, sound and haptics.](docs/assets/upgrade-preview.svg)](https://crixppp.github.io/Hunted2/upgrade/)

A separate, full-screen reveal moves from the original interface to Hunted 2, then walks through the key changes. **Enter** activates the supplied _Ce Soir — Simone Zino_ soundtrack, synthesized effects and supported haptics. Scroll to explore; there are no playback controls. The reveal remains unlinked from the game UI.

## On your phone

Open [Hunted 2](https://crixppp.github.io/Hunted2/) online and wait for **Offline kit ready**. Install it through the app’s install action, Safari’s **Share → Add to Home Screen**, or Chrome’s **Install app** menu. Once cached, the game works offline.

- **Audio:** tap to enable cues after restoring a hunt. Browsers can suspend background pages, so keep the game in the foreground.
- **Vibration:** works where supported; iPhone browsers generally do not provide vibration.
- **Updates:** offered between hunts. An active round is never automatically reloaded.
- **Privacy:** no accounts, analytics, location permissions or game server. Names, settings, active hunts and bests stay in this browser’s local storage.

<details>
<summary><strong>Shared starts and offline limits</strong></summary>

Every prey must open the same newly shared link and tap **Ready** before its scheduled time. Phones use their own clocks; there is no server clock correction, live room or broadcast of later changes. Expired starts are rejected.

The QR generator works offline after caching. A receiving phone still needs network access or a previously cached copy of the app to open the link. Personal bests are local records, not verified leaderboards. Clearing site data removes saved progress.

[Read the full player guide →](docs/PLAYING.md)

</details>

## Run locally

**Node.js 22+** is needed for the development tools. The production game is plain HTML, CSS and JavaScript modules, with no build step, API keys or production package install.

```sh
npm ci
npm run dev
```

Open **http://127.0.0.1:4173**. Serve the app over HTTP; opening `index.html` directly does not load its modules or offline support.

```sh
npm run check         # Syntax checks + game-engine tests
npm run test:e2e      # Desktop + mobile browser checks
npm run format:check # Formatting
```

See the [development guide](docs/DEVELOPMENT.md) for browser setup, architecture, timing behavior and GitHub Pages deployment.

<details>
<summary><strong>Inside the project</strong></summary>

| Path                                                | Responsibility                                                      |
| --------------------------------------------------- | ------------------------------------------------------------------- |
| [`engine.js`](engine.js)                            | Timestamp-based timing, escalation, panic and recovery.             |
| [`app.js`](app.js)                                  | Game screens, player selection, saved state and device integration. |
| [`setup.js`](setup.js)                              | Validated setup links and scheduled starts.                         |
| [`audio.js`](audio.js) / [`haptics.js`](haptics.js) | Gesture-enabled sound cues and phase vibrations.                    |
| [`service-worker.js`](service-worker.js)            | Offline kit and updates offered between hunts.                      |
| [`upgrade/`](upgrade/)                              | Independent reveal experience, soundtrack and effects.              |
| [`tests/`](tests/)                                  | Engine, game flow, sharing and reveal checks.                       |

</details>

## Credits

Created by **Sam Gilliot**, remastering [the original Hunted](https://github.com/crixppp/hunted).

Barlow Condensed, DM Sans and DM Mono are bundled under the SIL Open Font License; see [`assets/`](assets/). QR Code Generator 2.0.4 by Kazuhiko Arase is bundled under the [MIT license](vendor/LICENSE-qrcode-generator.txt). Reveal music and asset details are in the [reveal credits](upgrade/CREDITS.md).

---

<div align="center">

[**Open Hunted 2 ↗**](https://crixppp.github.io/Hunted2/)

</div>
