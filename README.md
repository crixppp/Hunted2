# Hunted 2

**Stay quiet. Stay hidden.** A remastered phone companion for live-action hide-and-seek, created by Sam Gilliot.

**[Play Hunted 2](https://crixppp.github.io/Hunted2/)** · [Original Hunted](https://github.com/crixppp/hunted)

Four or more friends. One hunter. Everyone else hides. Each prey’s phone sends a repeating sound cue that gives away their position. The intervals get shorter. Panic mode makes staying hidden increasingly difficult. The last prey standing wins.

## Play

1. Agree on a familiar, safe play area and a stop word. Walk only; keep stairs, roads and hazards out of play.
2. One person selects **Set up a hunt**, enters 4–12 player names, and chooses a hunter at random. A blindfold is optional and should only be used in a clear, supervised space.
3. Every prey opens the app on their own phone, chooses the group’s mode, and selects **Play as prey**. The host can share a link that selects the mode automatically.
4. Each prey rolls one interval (or uses 30 seconds), tests their sound cue, turns up media volume and taps **Start**. The hunter counts to 30 while everyone hides.
5. At zero, a prey phone sounds and vibrates where supported. The countdown repeats and the interval shortens as the hunt continues. Timers cannot be paused.
6. A prey is out when caught, speaking, running, or deliberately touching the hunter. Select **I've been caught** and confirm. The last prey selects **Finish round**.

| Mode      | Random interval | Shortens each minute | Panic begins |
| --------- | --------------- | -------------------- | ------------ |
| Classic   | 15–90 seconds   | 2 seconds            | 5 minutes    |
| Blitz     | 10–45 seconds   | 3 seconds            | 3 minutes    |
| Endurance | 30–120 seconds  | 2 seconds            | 8 minutes    |

All modes include 30 seconds to hide. Normal intervals have a 3-second minimum. Panic cues begin at 1-second intervals and ramp toward 0.4 seconds over seven minutes. Results show survival time, signals emitted and your best survival time per mode on this device. Those local records are for fun, not verified leaderboards.

### Phones and offline play

Keep the app visible and the phone unlocked. The app requests a screen wake lock when supported; otherwise keep the screen awake yourself. Browsers and operating systems can suspend background timers or sound, and an installed web app cannot bypass those restrictions. Test audio on every phone before playing. Vibration is best-effort and generally unavailable in iPhone browsers.

Open the app online and wait for **Offline kit ready**. Then use **Install app**, Safari’s **Share → Add to Home Screen**, or Chrome’s **Install app** menu. The game, fonts, synthesized sounds and field manual work offline after caching. An active hunt recovers its elapsed time after a reload; tap **Enable sound cues** to restore audio permission. A suspended page resumes with at most one catch-up cue, never a backlog. Saved hunts expire after 24 hours.

Updates are downloaded in the background and offered between hunts. Accept **Update & reload** when ready. An active hunt is not automatically reloaded.

### Privacy and multiplayer

No accounts, analytics, location permissions or game server. Player names, settings, an active timer and per-mode personal bests are saved only in this browser’s local storage. Clearing site data removes them. If storage is blocked, the game remains playable but cannot recover after closing the page.

This is an **in-person companion**, with independent phones. It does not synchronize starts, connect rooms, detect catches, validate winners or track players. Share links contain only the chosen mode and prey setup route.

## Development

The production app is plain HTML, CSS and JavaScript modules. **No runtime dependencies, build step, API keys or CDN requests.** Serve the repository root over HTTP or HTTPS; opening `index.html` as a `file://` URL will not load JavaScript modules or offline support.

Node.js 22 or newer:

```sh
npm ci
npm run dev
```

Open `http://127.0.0.1:4173`. Set `PORT` to change the port.

```sh
npm run check          # Syntax checks and game-engine tests
npm run test:e2e       # Desktop and mobile browser flows
```

The browser tests use your installed Google Chrome on macOS. On other platforms, run `npx playwright install chromium` and set `CI=1` when running the tests, or set `PLAYWRIGHT_EXECUTABLE_PATH` to your browser executable. CI installs its own browser. Mobile tests emulate a phone in Chromium; physical iPhone/Android audio behavior still needs a device sound check before a game.

### Architecture

| File                | Purpose                                                                       |
| ------------------- | ----------------------------------------------------------------------------- |
| `engine.js`         | Pure timestamp-based timers, escalation, panic, recovery validation           |
| `app.js`            | Screens, player selection, local storage, wake lock, sharing and installation |
| `audio.js`          | Gesture-unlocked Web Audio cues, with no audio downloads                      |
| `style.css`         | Responsive field-console design and reduced motion support                    |
| `service-worker.js` | Complete offline kit, scope-specific caches and user-controlled updates       |
| `assets/`           | App icons, locally hosted fonts and font licenses                             |
| `tests/`            | Engine tests and browser integration tests                                    |
| `scripts/serve.mjs` | Local development server; not required in production                          |

Game timing advances against `Date.now()` rather than subtracting on every animation frame. The screen updates at 10 Hz while visible. The hidden page does not attempt to play cues. Recovery schedules the next interval from the current time. Changing pages does not pause elapsed time.

### Deploy

Publish this repository’s **main branch / root** with GitHub Pages. All application URLs are relative, including the manifest, share links and service worker, so the app works under `/Hunted2/` or another subdirectory. HTTPS is required for service workers, installation and some device features; localhost is supported for development.

When changing cached app files, bump `CACHE_NAME` in `service-worker.js`. The new kit must finish caching before it can replace the previous one. Cache cleanup is restricted to this app and its scope.

## Remaster notes

Hunted 2 reimagines the [original Hunted](https://github.com/crixppp/hunted) with a new visual identity, named-player selection, fair nonzero interval ranges, three modes, a hiding phase, shareable setup links, round results, accessible confirmation dialogs and a smaller runtime. It replaces downloaded audio with synthesized cues and fixes offline cache cleanup that could affect other apps on the same origin.

Barlow Condensed, DM Sans and DM Mono are bundled under the SIL Open Font License. Their licenses are included in `assets/`. Original game concept and project: Sam Gilliot.
