# Hunted 2 reveal experience

This is a standalone, unlinked website experience at `/Hunted2/upgrade/`. There are no video-player controls. Enter activates background music, sound design and haptics, then runs the original-interface-to-Hunted-2 reveal. After the introduction, scroll normally through the interface, custom rules, QR sharing, timer, panic pacing, results and final game link. Reduced-motion preferences are respected automatically.

The supplied **Ce Soir — Simone Zino** track is hosted locally as `assets/ce-soir.m4a`: the complete 5:20 track, encoded from the user-provided MP3 into stereo AAC at 44.1 kHz / 112 kbps, normalized for background use, with a short fade at each end. The original source MP3 is not included. Music is enabled by default; the Enter gesture grants browser playback permission. Device volume and mute state are not changed. The track loops while exploring and pauses when the page is hidden or left. If a browser requires another gesture to resume, a Continue gate restores sound.

Reveal impacts, noise sweeps, interface ticks, connection pings, cue tones and completion chords are synthesized in Web Audio. Music briefly ducks beneath major effects. Vibration patterns mark entry, reveal, connected phones, the hunt phase, panic and completion on browsers that support vibration. Unsupported devices continue normally.

Interface previews are recreated from [the original Hunted](https://github.com/crixppp/hunted) and Hunted 2. They do not launch game timers or read/write the game’s saved state. The QR is a real example setup link regenerated with a future start when its section appears.

Created by Sam Gilliot. Fonts and the QR generator reuse the licences included with the parent project. The music was supplied by the user for this experience. No external media services or analytics are used.

The page requests exclusion from search indexing with a robots meta directive. No link to it is added to the game. Its direct URL remains public.
