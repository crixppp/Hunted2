# Playing Hunted 2

[← Project overview](../README.md) · [Play Hunted 2](https://crixppp.github.io/Hunted2/)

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
