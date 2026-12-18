# Hunted 2

A phone companion for live-action hide-and-seek, created by Sam Gilliot.

**[Play Hunted 2](https://crixppp.github.io/Hunted2/)** · [Original Hunted](https://github.com/crixppp/hunted)

Four or more friends. One hunter. Everyone else hides. Each prey’s phone sends a repeating sound cue that gives away their position. The intervals get shorter. Panic mode makes staying hidden increasingly difficult. The last prey standing wins.

## Play

1. Agree on a familiar, safe play area and a stop word. Walk only; keep stairs, roads and hazards out of play.
2. One person selects **Set up a hunt**, enters 4–12 player names, and chooses a hunter at random. A blindfold is optional and should only be used in a clear, supervised space.
3. Choose a preset or open **Game settings** to adjust hiding time (0–120 seconds), interval range (3–120 seconds), panic time (1–30 minutes), and an optional hunt duration (1–60 minutes; 0 disables the limit). Press **Apply**. These settings are saved on the device.
4. After selecting the hunter, optionally schedule a shared start in 2, 5 or 10 minutes. Use **Share setup / QR** to show a scannable QR, copy the link, or use the phone’s share sheet. The link includes every game setting and the absolute start time, without player names. Every prey opens the link, rolls an interval (or uses 30 seconds when in range), tests their cue, and taps **Start** or **Ready for shared start**. The hunter allows the configured hiding time before searching.
5. At zero, a prey phone sounds and vibrates where supported. The countdown repeats and the interval shortens as the hunt continues. Timers cannot be paused.
6. A prey is out when caught, speaking, running, or deliberately touching the hunter. Select **I've been caught** and confirm. The last prey selects **Finish round**. If a round limit is set, each surviving prey’s timer ends automatically as a win at the deadline. The hunt duration starts after hiding; waiting for a shared start and hiding time do not count toward it.

| Mode      | Random interval | Shortens each minute | Panic begins |
| --------- | --------------- | -------------------- | ------------ |
| Classic   | 15–90 seconds   | 2 seconds            | 5 minutes    |
| Blitz     | 10–45 seconds   | 3 seconds            | 3 minutes    |
| Endurance | 30–120 seconds  | 2 seconds            | 8 minutes    |

Presets include 30 seconds to hide. Normal intervals have a 3-second minimum. Panic preserves the pending cue, then gradually reduces the interval from its value at panic entry to 1 second over 2 minutes. It then ramps toward 0.4 seconds over 7 minutes. There is no abrupt jump at panic entry. Distinct vibration patterns mark the end of hiding (two short pulses), panic entry (three longer pulses), and normal reveal cues (one pulse), where vibration is supported and enabled.

Results show survival time, cues sent and your best survival time on this device. Custom configurations keep separate records for each set of rules, so easier custom settings do not replace a preset’s best. These records are local, not verified leaderboards. Deadline recovery clamps survival time to the exact limit even if the app is restored much later.

### Shared starts

Every phone must open the same newly shared link and tap **Ready** before the scheduled time. The waiting countdown, hiding phase and deadline use the timestamp embedded in the link. Enable automatic date and time on every device; there is no server clock correction. Expired starts are rejected instead of silently starting a different round. A host can set a new start and share a new link. Existing links and already-ready phones do not receive subsequent changes.

Use a shared start when you want a common round deadline. Individual starts give each phone its own hiding period and hunt duration. QR generation also works offline once the app is cached; the receiving phone needs network access or an already-cached copy of the app to open the link.

### Phones and offline play

Keep the app visible and the phone unlocked. The app requests a screen wake lock when supported; otherwise keep the screen awake yourself. Browsers and operating systems can suspend background timers or sound, and an installed web app cannot bypass those restrictions. Test audio on every phone before playing. Vibration is best-effort and generally unavailable in iPhone browsers.

Open the app online and wait for **Offline kit ready**. Then use **Install app**, Safari’s **Share → Add to Home Screen**, or Chrome’s **Install app** menu. The game, fonts, synthesized sounds and rules work offline after caching. An active hunt recovers its elapsed time after a reload; tap **Enable sound cues** to restore audio permission. A suspended page resumes with at most one catch-up cue, never a backlog. Saved hunts expire after 24 hours.

Updates are downloaded in the background and offered between hunts. Accept **Update & reload** when ready. An active hunt is not automatically reloaded.

### Privacy and multiplayer

No accounts, analytics, location permissions or game server. Player names, device preferences, game settings, an active timer and personal bests are saved only in this browser’s local storage. Clearing site data removes them. If storage is blocked, the game remains playable but cannot recover after closing the page. Saved timers from version 2.0 migrate when restored.

This is an **in-person companion**, with independent phones. Shared links coordinate starts using device clocks. The app does not connect rooms, broadcast changes, detect catches, validate winners or track players.

## Development

The production app is plain HTML, CSS and JavaScript modules, with a locally bundled QR generator. **No production package install, build step, API keys or CDN requests.** Serve the repository root over HTTP or HTTPS; opening `index.html` as a `file://` URL will not load JavaScript modules or offline support.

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
| `setup.js`          | Validated share links containing configuration and scheduled start            |
| `haptics.js`        | Distinct reveal and phase vibration patterns                                  |
| `vendor/`           | QR Code Generator 2.0.4 and its MIT license, bundled for offline use          |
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

QR Code Generator for JavaScript 2.0.4 by Kazuhiko Arase is bundled under the MIT license (`vendor/LICENSE-qrcode-generator.txt`). Browser tests use jsQR to decode the rendered QR and verify its contents.
