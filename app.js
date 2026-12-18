import {
  MODES,
  createSession,
  validateSession,
  randomInt,
  formatTime,
  advance,
  snapshot,
} from './engine.js';
import { CueAudio } from './audio.js';

const $ = (id) => document.getElementById(id);
const KEY = {
  session: 'hunted2.session.v1',
  settings: 'hunted2.settings.v1',
  roster: 'hunted2.roster.v1',
  best: 'hunted2.best.v1',
};
const audio = new CueAudio();
let storageWarning = false;
let toastTimeout;
function toast(message) {
  $('toast').textContent = message;
  $('toast').hidden = false;
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => {
    $('toast').hidden = true;
  }, 4500);
}
function read(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}
function write(key, value) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    if (!storageWarning) {
      toast('Device storage is unavailable. Keep this page open to retain your hunt.');
      storageWarning = true;
    }
  }
}
const storedSettings = read(KEY.settings, {});
const settings = {
  vibration: storedSettings?.vibration !== false,
  effects: storedSettings?.effects !== false,
  volume: Number.isFinite(storedSettings?.volume)
    ? Math.max(0.1, Math.min(1, storedSettings.volume))
    : 0.7,
};
document.body.classList.toggle('reduced-effects', !settings.effects);
const savedRoster = read(KEY.roster, null);
let players =
  Array.isArray(savedRoster) && savedRoster.length >= 4 && savedRoster.length <= 12
    ? savedRoster.map((name, i) =>
        typeof name === 'string' ? name.slice(0, 24) : `Player ${i + 1}`,
      )
    : ['Player 1', 'Player 2', 'Player 3', 'Player 4'];
let mode = 'classic';
let assigned = null;
let screen = 'home';
let session = null;
let wakeLock = null;
let wakePending = false;
let selecting = false;
let rolling = false;
let chosenHunter = null;
let rotation = 0;
let loop = null;
let cueTimeout;
let lastPhase = '';
let lastCountdown = '';
let waitingWorker = null;
let installPrompt = null;
let dialogAction = null;
let dialogReturnFocus = null;
const reducedMotion = () =>
  !settings.effects || matchMedia('(prefers-reduced-motion: reduce)').matches;
const random = () => crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296;
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const text = (id, value) => {
  if ($(id).textContent !== value) $(id).textContent = value;
};

function show(name) {
  document.querySelectorAll('.screen').forEach((el) => {
    el.hidden = el.id !== `screen-${name}`;
  });
  screen = name;
  document.body.dataset.screen = name;
  window.scrollTo({ top: 0, behavior: 'instant' });
  $('main').focus({ preventScroll: true });
  $('update-banner').hidden = !waitingWorker || !!session;
}

function setMode(name) {
  if (!Object.hasOwn(MODES, name)) return;
  mode = name;
  document.querySelectorAll('[data-mode]').forEach((button) => {
    const selected = button.dataset.mode === name;
    button.classList.toggle('selected', selected);
    button.setAttribute('aria-pressed', String(selected));
  });
  document.querySelectorAll('[data-mode-name]').forEach((el) => {
    el.textContent = MODES[name].name.toUpperCase();
  });
  text('mode-description', MODES[name].description);
  text('mode-panic', `PANIC AT ${formatTime(MODES[name].panicAfter)}`);
  text('interval-range', `${MODES[name].min}–${MODES[name].max} SEC`);
}

function openDialog(title, html, action = null) {
  dialogReturnFocus = document.activeElement;
  text('dialog-title', title);
  $('dialog-content').innerHTML = html;
  dialogAction = action;
  $('dialog').showModal();
}
function closeDialog() {
  $('dialog').close();
}
$('close-dialog').addEventListener('click', closeDialog);
$('dialog').addEventListener('click', (event) => {
  if (event.target.closest('[data-dismiss]')) closeDialog();
  if (event.target.closest('[data-confirm]')) {
    const action = dialogAction;
    closeDialog();
    action?.();
  }
  if (event.target === $('dialog')) {
    const rect = $('dialog').getBoundingClientRect();
    if (
      event.clientX < rect.left ||
      event.clientX > rect.right ||
      event.clientY < rect.top ||
      event.clientY > rect.bottom
    )
      closeDialog();
  }
});
$('dialog').addEventListener('close', () => {
  dialogAction = null;
  if (dialogReturnFocus?.isConnected) dialogReturnFocus.focus({ preventScroll: true });
});

function manual() {
  openDialog(
    'The rules of survival.',
    `<ol class="manual-list">
    <li><b>Set your boundaries.</b>Gather four or more players in a familiar space. Agree on a safe play area and a stop word. Walk only. Keep stairs, roads and hazards out of play.</li>
    <li><b>Choose one hunter.</b>Use Set up a hunt to enter names and select someone at random. Everyone else is prey. A blindfold is optional; use it only in a clear, supervised space.</li>
    <li><b>Prepare every phone.</b>Each prey selects the same mode, rolls an interval, tests their cue, and taps Start. The hunter counts 30 seconds while the prey hide.</li>
    <li><b>Your signal gives you away.</b>At zero, your phone sounds and vibrates, then counts down again. Intervals shrink every minute. Panic mode makes cues relentless.</li>
    <li><b>Stay silent. Stay in the game.</b>You're out if caught, speaking, running, or deliberately touching the hunter. Tap I've been caught to end your timer. Last prey standing wins.</li>
    </ol><p class="dialog-note">Keep the app visible and the phone unlocked. Mobile browsers can suspend sound and timers in the background. Phones run independently; this app does not connect players or track their location.</p><button class="primary" data-dismiss style="margin-top:20px">Understood. Stay hidden.</button>`,
  );
}
$('rules').addEventListener('click', manual);
$('mode-info').addEventListener('click', () =>
  openDialog(
    'Pick your pressure.',
    Object.entries(MODES)
      .map(
        ([, m]) =>
          `<div class="mode-details"><h3>${m.name}</h3><p>${m.description}<br>Roll ${m.min}–${m.max}s · Panic after ${formatTime(m.panicAfter)} · Intervals shorten ${m.decay}s per minute.</p></div>`,
      )
      .join('') +
      '<p class="dialog-note">Every mode gives you 30 seconds to hide. Normal intervals never drop below 3 seconds. Panic begins at 1 second between cues and builds toward 0.4 seconds.</p>',
  ),
);
$('settings').addEventListener('click', () => {
  openDialog(
    'Tune your equipment.',
    `<div class="setting-row"><label for="volume">Cue volume<small>Also adjust your phone's media volume.</small></label><input id="volume" type="range" min="0.1" max="1" step="0.1" value="${settings.volume}"></div><div class="setting-row"><label for="vibration">Vibration<small>On supported devices. iPhone browsers may not vibrate.</small></label><input id="vibration" type="checkbox" ${settings.vibration ? 'checked' : ''}></div><div class="setting-row"><label for="effects">Visual effects<small>Radar animation and a subtle cue highlight.</small></label><input id="effects" type="checkbox" ${settings.effects ? 'checked' : ''}></div><p class="dialog-note">Everything stays on your device. No accounts, analytics, location requests or remote game servers.</p><button class="secondary" id="settings-test" style="margin-top:18px">Test sound cue ♪</button>`,
  );
  ['volume', 'vibration', 'effects'].forEach((id) =>
    $(id).addEventListener('input', (event) => {
      settings[id] = id === 'volume' ? Number(event.target.value) : event.target.checked;
      write(KEY.settings, settings);
      document.body.classList.toggle('reduced-effects', !settings.effects);
    }),
  );
  $('settings-test').addEventListener('click', testCue);
});

function goHome() {
  if (session) {
    openDialog(
      'Leave the hunt?',
      '<p class="dialog-copy">This ends your timer and records you as caught. Your group’s other timers will keep running.</p><div class="dialog-actions"><button class="secondary" data-dismiss>Keep hiding</button><button class="primary" data-confirm>End my hunt</button></div>',
      () => endRound(false),
    );
    return;
  }
  if (selecting || rolling) return;
  show('home');
}
$('home').addEventListener('click', goHome);
document
  .querySelectorAll('[data-back]')
  .forEach((button) => button.addEventListener('click', goHome));
document
  .querySelectorAll('[data-mode]')
  .forEach((button) => button.addEventListener('click', () => setMode(button.dataset.mode)));

function renderRoster() {
  $('roster').replaceChildren();
  players.forEach((name, i) => {
    const label = document.createElement('label');
    label.className = 'player-field';
    const number = document.createElement('span');
    number.textContent = String(i + 1).padStart(2, '0');
    number.setAttribute('aria-hidden', 'true');
    const input = document.createElement('input');
    input.value = name;
    input.maxLength = 24;
    input.autocomplete = 'off';
    input.setAttribute('aria-label', `Player ${i + 1} name`);
    input.addEventListener('input', () => {
      players[i] = input.value;
      chosenHunter = null;
      write(KEY.roster, players);
      resetSelection();
    });
    label.append(number, input);
    $('roster').append(label);
  });
  text('player-count', String(players.length));
  $('remove-player').disabled = players.length <= 4;
  $('add-player').disabled = players.length >= 12;
  $('wheel')
    .querySelectorAll('.wheel-player')
    .forEach((el) => el.remove());
  players.forEach((_, i) => {
    const label = document.createElement('span');
    label.className = 'wheel-player';
    label.textContent = i + 1;
    label.style.transform = `rotate(${(i * 360) / players.length}deg) translateY(-100px) rotate(${(-i * 360) / players.length}deg)`;
    $('wheel').append(label);
  });
}
function resetSelection() {
  text('hunter-number', '?');
  text('hunter-result', 'Everyone is a suspect.');
  $('host-continue').hidden = true;
  $('choose-hunter').hidden = false;
  $('wheel-rotor').style.transition = 'none';
  $('wheel-rotor').style.transform = 'rotate(0deg)';
  rotation = 0;
}
$('host').addEventListener('click', () => {
  chosenHunter = null;
  resetSelection();
  renderRoster();
  show('host');
});
$('add-player').addEventListener('click', () => {
  if (players.length >= 12 || selecting) return;
  players.push(`Player ${players.length + 1}`);
  chosenHunter = null;
  write(KEY.roster, players);
  resetSelection();
  renderRoster();
});
$('remove-player').addEventListener('click', () => {
  if (players.length <= 4 || selecting) return;
  players.pop();
  chosenHunter = null;
  write(KEY.roster, players);
  resetSelection();
  renderRoster();
});
$('choose-hunter').addEventListener('click', async () => {
  if (selecting || chosenHunter !== null) return;
  selecting = true;
  $('choose-hunter').disabled = true;
  document.querySelectorAll('.roster input,.stepper button').forEach((el) => {
    el.disabled = true;
  });
  const selected = randomInt(0, players.length - 1, random);
  const duration = reducedMotion() ? 0 : 2400;
  rotation += 360 * 5 + (selected * 360) / players.length;
  $('wheel-rotor').style.transition = `transform ${duration}ms cubic-bezier(.15,.7,.15,1)`;
  $('wheel-rotor').style.transform = `rotate(${rotation}deg)`;
  text('hunter-result', 'Fate is deciding…');
  audio.unlock();
  await delay(duration);
  chosenHunter = players[selected].trim() || `Player ${selected + 1}`;
  text('hunter-number', String(selected + 1));
  const strong = document.createElement('strong');
  strong.textContent = chosenHunter;
  $('hunter-result').replaceChildren(strong, document.createTextNode(' is the hunter.'));
  audio.play('select', settings.volume);
  $('host-continue').hidden = false;
  $('choose-hunter').hidden = true;
  $('choose-hunter').disabled = false;
  document.querySelectorAll('.roster input').forEach((el) => {
    el.disabled = false;
  });
  $('remove-player').disabled = players.length <= 4;
  $('add-player').disabled = players.length >= 12;
  selecting = false;
});
$('host-continue').addEventListener('click', () => {
  text('briefing-hunter', chosenHunter || 'Your selected hunter');
  show('briefing');
});
$('hunter-done').addEventListener('click', () => {
  openDialog(
    'You are the hunter.',
    '<p class="dialog-copy">Wait until all prey have tested their cues. Count to 30 while they hide. Walk, listen, and find them. You don’t need a timer on this phone.</p><button class="primary" data-dismiss>Ready. Let the hunt begin.</button>',
  );
});
$('share').addEventListener('click', async () => {
  const url = new URL('./', location.href);
  url.searchParams.set('mode', mode);
  url.searchParams.set('role', 'prey');
  try {
    if (navigator.share)
      await navigator.share({
        title: 'Hunted 2 — Get ready to hide',
        text: `Open the ${MODES[mode].name} prey setup on your phone.`,
        url: url.href,
      });
    else if (navigator.clipboard) {
      await navigator.clipboard.writeText(url.href);
      toast('Prey setup link copied. Share it with your group.');
    } else throw new Error('No clipboard');
  } catch (error) {
    if (error.name !== 'AbortError') {
      openDialog(
        'Share your setup.',
        `<p class="dialog-copy">Copy this link and send it to your prey. It selects the same mode on their phone.</p><input id="share-url" aria-label="Prey setup link" readonly style="width:100%;padding:12px;background:var(--bg);color:var(--acid);border:1px solid var(--line)">`,
      );
      $('share-url').value = url.href;
      $('share-url').select();
    }
  }
});

function preparePrey() {
  assigned = null;
  rolling = false;
  $('roll-display').textContent = '--:--';
  $('roll-display').setAttribute('aria-label', 'Interval not assigned');
  text('roll-message', 'One roll. Live with the result.');
  $('roll').disabled = false;
  $('quick').disabled = false;
  $('start').disabled = true;
  text('audio-test-status', 'Test before you hide.');
  show('prey');
}
$('prey').addEventListener('click', preparePrey);
$('briefing-prey').addEventListener('click', preparePrey);
function assign(seconds) {
  assigned = seconds;
  text('roll-display', formatTime(seconds));
  $('roll-display').setAttribute('aria-label', `Assigned interval: ${seconds} seconds`);
  text('roll-message', 'Interval locked. The clock is on your side. For now.');
  $('roll').disabled = true;
  $('quick').disabled = true;
  $('start').disabled = false;
}
$('roll').addEventListener('click', async () => {
  if (assigned !== null || rolling) return;
  rolling = true;
  $('roll').disabled = true;
  $('quick').disabled = true;
  const chosen = randomInt(MODES[mode].min, MODES[mode].max, random);
  $('roll-display').classList.add('rolling');
  $('roll-display').setAttribute('aria-live', 'off');
  if (!reducedMotion()) {
    for (let i = 0; i < 15; i++) {
      text('roll-display', formatTime(randomInt(MODES[mode].min, MODES[mode].max, random)));
      await delay(55 + i * 5);
    }
  }
  $('roll-display').setAttribute('aria-live', 'polite');
  $('roll-display').classList.remove('rolling');
  rolling = false;
  assign(chosen);
});
$('quick').addEventListener('click', () => {
  if (assigned === null && !rolling) assign(30);
});
async function testCue() {
  await audio.unlock();
  const played = cue('cue');
  text(
    'audio-test-status',
    played
      ? 'Cue played. Check that you heard it.'
      : 'Audio unavailable. Try again with media volume up.',
  );
  toast(
    played
      ? 'Cue played. Make sure you can hear it before starting.'
      : 'Sound is blocked. Check your browser and media volume.',
  );
}
$('test-audio').addEventListener('click', testCue);
function cue(kind = 'cue') {
  const played = audio.play(kind, settings.volume);
  if (settings.vibration && navigator.vibrate) {
    try {
      navigator.vibrate(kind === 'panic' ? [80, 50, 120] : 100);
    } catch {}
  }
  if (!reducedMotion()) {
    document.body.classList.add('cue-pulse');
    clearTimeout(cueTimeout);
    cueTimeout = setTimeout(() => document.body.classList.remove('cue-pulse'), 160);
  }
  updateSoundStatus();
  return played;
}
function updateSoundStatus() {
  const ready = audio.context?.state === 'running';
  $('sound-status').replaceChildren(
    document.createElement('i'),
    document.createTextNode(ready ? 'SOUND READY' : 'TAP TO ENABLE SOUND'),
  );
  $('sound-status').classList.toggle('ready', ready);
  if (session) $('recovery').hidden = ready;
}

async function requestWakeLock() {
  if (!session || document.visibilityState !== 'visible' || wakeLock || wakePending) return;
  if (!navigator.wakeLock) {
    text('wake-status', 'KEEP SCREEN ON');
    return;
  }
  wakePending = true;
  try {
    const lock = await navigator.wakeLock.request('screen');
    if (!session) {
      await lock.release();
      return;
    }
    wakeLock = lock;
    text('wake-status', 'SCREEN HELD AWAKE');
    $('wake-status').classList.add('ready');
    lock.addEventListener('release', () => {
      if (wakeLock === lock) {
        wakeLock = null;
        text('wake-status', 'KEEP SCREEN ON');
        $('wake-status').classList.remove('ready');
      }
    });
  } catch {
    text('wake-status', 'KEEP SCREEN ON');
  } finally {
    wakePending = false;
  }
}
function releaseWakeLock() {
  const lock = wakeLock;
  wakeLock = null;
  lock?.release().catch(() => {});
  $('wake-status').classList.remove('ready');
}

$('start').addEventListener('click', async () => {
  if (assigned === null || session) return;
  $('start').disabled = true;
  await audio.unlock();
  session = createSession(mode, assigned);
  write(KEY.session, session);
  beginGame();
});
function beginGame() {
  lastPhase = '';
  lastCountdown = '';
  show('game');
  updateSoundStatus();
  requestWakeLock();
  clearInterval(loop);
  tick();
  loop = setInterval(tick, 100);
}
function tick() {
  if (!session || document.visibilityState !== 'visible') return;
  const now = Date.now();
  const events = advance(session, now);
  if (events.changed) write(KEY.session, session);
  if (document.visibilityState === 'visible' && (events.cue || events.panic))
    cue(events.panic ? 'panic' : 'cue');
  const view = snapshot(session, now);
  const phase = view.hiding ? 'hiding' : view.panic ? 'panic' : 'hunting';
  if (phase !== lastPhase) {
    text(
      'game-title',
      view.hiding
        ? 'HIDE. THE HUNTER IS COUNTING.'
        : view.panic
          ? 'PANIC MODE. NOWHERE IS SAFE.'
          : 'THE HUNT IS ON. STAY SILENT.',
    );
    text(
      'game-phase',
      view.hiding
        ? 'HIDING PHASE'
        : view.panic
          ? 'PANIC ACTIVE'
          : `${MODES[session.mode].name.toUpperCase()} / LIVE`,
    );
    text('countdown-label', view.hiding ? 'TIME TO DISAPPEAR' : 'NEXT SIGNAL IN');
    text(
      'game-instruction',
      view.hiding
        ? 'Find your spot. Stay silent.'
        : view.panic
          ? 'Every second gives you away.'
          : 'Listen for footsteps. Watch the clock.',
    );
    text('panic-metric-label', view.panic ? 'CUE INTERVAL' : 'PANIC IN');
    document.body.classList.toggle('panic', view.panic);
    lastPhase = phase;
  }
  const countdown = view.panic ? view.left.toFixed(1) : formatTime(view.left);
  if (countdown !== lastCountdown) {
    text('countdown', countdown);
    lastCountdown = countdown;
  }
  text('elapsed', formatTime(Math.floor(view.elapsed)));
  text('cue-count', String(session.cues).padStart(2, '0'));
  text('panic-left', view.panic ? `${view.interval.toFixed(1)}s` : formatTime(view.panicIn));
  $('signal-progress').style.transform = `scaleX(${view.progress})`;
  document.body.classList.toggle('warning', !view.hiding && !view.panic && view.left <= 10);
}
$('resume-audio').addEventListener('click', async () => {
  await audio.unlock();
  updateSoundStatus();
  if (audio.ready) toast('Sound restored. The hunt never stopped.');
  else toast('Audio is still blocked. Check your browser settings.');
});

function confirmEnd(winner) {
  if (!session) return;
  openDialog(
    winner ? 'Last prey standing?' : 'Caught by the hunter?',
    `<p class="dialog-copy">${winner ? 'Confirm with your group that you are the last prey. Finish this round and save your survival time.' : 'Your timer will stop and your survival time will be saved. There’s no going back into this round.'}</p><div class="dialog-actions"><button class="secondary" data-dismiss>Keep hiding</button><button class="primary" data-confirm>${winner ? 'Claim survival' : 'I’m out. End my timer.'}</button></div>`,
    () => endRound(winner),
  );
}
$('eliminate').addEventListener('click', () => confirmEnd(false));
$('finish').addEventListener('click', () => confirmEnd(true));
function endRound(winner) {
  if (!session) return;
  const view = snapshot(session);
  const round = { seconds: Math.floor(view.elapsed), cues: session.cues, mode: session.mode };
  clearInterval(loop);
  loop = null;
  session = null;
  write(KEY.session, null);
  releaseWakeLock();
  clearTimeout(cueTimeout);
  document.body.classList.remove('panic', 'warning', 'cue-pulse');
  $('screen-results').classList.toggle('winner', winner);
  $('results-title').innerHTML = winner
    ? 'Still here.<br><span>Still hidden.</span>'
    : 'You were<br><span>found.</span>';
  text('result-eyebrow', winner ? 'LAST PREY STANDING' : 'TRANSMISSION ENDED');
  text(
    'result-message',
    winner
      ? 'The hunter had a chance. You had better hiding spots.'
      : 'The silence was good while it lasted.',
  );
  text('result-time', formatTime(round.seconds));
  text('result-cues', String(round.cues).padStart(2, '0'));
  const storedBest = read(KEY.best, {});
  const best =
    storedBest && typeof storedBest === 'object' && !Array.isArray(storedBest) ? storedBest : {};
  const previous = Number.isFinite(best[round.mode]) ? best[round.mode] : 0;
  const record = round.seconds > previous;
  best[round.mode] = Math.max(previous, round.seconds);
  write(KEY.best, best);
  text(
    'personal-best',
    `${record ? 'NEW PERSONAL BEST' : 'PERSONAL BEST'} / ${MODES[round.mode].name.toUpperCase()} / ${formatTime(best[round.mode])}`,
  );
  show('results');
}
$('play-again').addEventListener('click', preparePrey);

document.addEventListener('visibilitychange', () => {
  if (!session) return;
  if (document.visibilityState === 'visible') {
    tick();
    requestWakeLock();
    updateSoundStatus();
  } else write(KEY.session, session);
});
window.addEventListener('pagehide', () => {
  if (session) write(KEY.session, session);
});
window.addEventListener('pageshow', () => {
  if (session) {
    tick();
    requestWakeLock();
    updateSoundStatus();
  }
});
function connectionStatus() {
  text('connection', navigator.onLine ? 'SYSTEM ONLINE' : 'OFFLINE / READY');
  $('connection').parentElement.classList.toggle('offline', !navigator.onLine);
}
window.addEventListener('online', connectionStatus);
window.addEventListener('offline', connectionStatus);
connectionStatus();
window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  installPrompt = event;
});
$('install').addEventListener('click', async () => {
  if (installPrompt) {
    await installPrompt.prompt();
    installPrompt = null;
    return;
  }
  openDialog(
    'Take the hunt offline.',
    '<p class="dialog-copy">Open this app once while online, then install it on your phone.</p><ol class="manual-list"><li><b>iPhone / iPad</b>Open in Safari. Tap Share, then Add to Home Screen.</li><li><b>Android / Chrome</b>Open the browser menu and choose Install app or Add to Home screen.</li><li><b>Desktop</b>Use the install icon in the address bar, if your browser supports it.</li></ol><p class="dialog-note">Wait for the “Offline kit ready” message before going offline. Game timers, sound cues and rules all work without an internet connection.</p>',
  );
});
async function setupOffline() {
  if (!('serviceWorker' in navigator)) return;
  try {
    const registration = await navigator.serviceWorker.register('./service-worker.js');
    const offer = () => {
      waitingWorker = registration.waiting;
      $('update-banner').hidden = !waitingWorker || !!session;
    };
    offer();
    registration.addEventListener('updatefound', () => {
      const worker = registration.installing;
      worker?.addEventListener('statechange', () => {
        if (worker.state === 'installed') {
          if (navigator.serviceWorker.controller) offer();
          else toast('Offline kit ready. The hunt can go anywhere.');
        }
      });
    });
  } catch {
    /* The game still works online; install instructions explain caching. */
  }
}
$('update').addEventListener('click', () => {
  if (!waitingWorker || session) return;
  navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), {
    once: true,
  });
  waitingWorker.postMessage({ type: 'ACTIVATE_UPDATE' });
});

const params = new URLSearchParams(location.search);
setMode(params.get('mode') || 'classic');
const storedSession = read(KEY.session, null);
session = validateSession(storedSession);
if (session) {
  setMode(session.mode);
  beginGame();
} else {
  if (storedSession) write(KEY.session, null);
  if (params.get('role') === 'prey') preparePrey();
}
setupOffline();
