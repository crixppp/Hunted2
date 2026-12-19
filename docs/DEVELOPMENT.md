# Developing Hunted 2

[← Project overview](../README.md) · [Player guide](PLAYING.md)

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

### Reveal experience

The separate reveal lives in `upgrade/`. It has its own entry gesture, music, synthesized effects and haptics, and stays unlinked from the game UI. It does not read or write game saves and is excluded from the game’s offline kit. See [reveal credits and behavior](../upgrade/CREDITS.md).

README visuals live in `docs/assets/` and are illustrative artwork, not screenshots. They use native SVG with no remote fonts or scripts.
