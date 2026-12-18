import {
  MODES,
  createSession,
  validateSession,
  randomInt,
  formatTime,
  advance,
  snapshot,
  configFor,
  isCustom,
  rulesKey,
} from './engine.js';
import { CueAudio } from './audio.js';
import { parseSetup, setupLink } from './setup.js';
import { qrcode } from './vendor/qrcode-generator.js';
import { vibratePhase } from './haptics.js';

const $ = (id) => document.getElementById(id);
const KEY = {
  session: 'hunted2.session.v1',
  settings: 'hunted2.settings.v1',
  roster: 'hunted2.roster.v1',
  best: 'hunted2.best.v1',
  game: 'hunted2.game.v1',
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
let gameConfig = configFor(mode);
let scheduledStart = null;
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

function setMode(name, overrides = {}) {
  if (!Object.hasOwn(MODES, name)) return;
  mode = name;
  gameConfig = configFor(name, overrides);
  document.querySelectorAll('[data-mode]').forEach((button) => {
    const selected = button.dataset.mode === name;
    button.classList.toggle('selected', selected);
    button.setAttribute('aria-pressed', String(selected));
  });
  document.querySelectorAll('[data-mode-name]').forEach((el) => {
    el.textContent = modeName().toUpperCase();
  });
  text(
    'mode-description',
    `${gameConfig.min}–${gameConfig.max}s cue intervals${isCustom(mode, gameConfig) ? ' · Custom' : ''}`,
  );
  text('mode-panic', `PANIC AT ${formatTime(gameConfig.panicAfter)}`);
  text('interval-range', `${gameConfig.min}–${gameConfig.max} SEC`);
  $('hide-seconds').value = gameConfig.hideSeconds;
  $('panic-after').value = gameConfig.panicAfter / 60;
  $('interval-min').value = gameConfig.min;
  $('interval-max').value = gameConfig.max;
  $('round-limit').value = gameConfig.roundSeconds / 60;
  $('config-error').hidden = true;
  write(KEY.game, { mode, config: gameConfig });
  updateSetupCopy();
}
function modeName() {
  return MODES[mode].name + (isCustom(mode, gameConfig) ? ' · Custom' : '');
}
function configSummary() {
  return `${gameConfig.hideSeconds}s to hide · ${gameConfig.min}–${gameConfig.max}s cues · Panic ${formatTime(gameConfig.panicAfter)}${gameConfig.roundSeconds ? ` · Limit ${formatTime(gameConfig.roundSeconds)}` : ''}`;
}
function startTimeLabel() {
  return new Date(scheduledStart).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}
function updateSetupCopy() {
  text('briefing-config', configSummary());
  text('prey-config', configSummary());
  text(
    'start',
    scheduledStart ? 'Ready for shared start →' : `Start · ${gameConfig.hideSeconds}s to hide →`,
  );
  text(
    'scheduled-status',
    scheduledStart
      ? `Hiding starts at ${startTimeLabel()}. Set automatic time on every phone.`
      : 'Each player starts their own hiding countdown.',
  );
  $('shared-start-notice').hidden = !scheduledStart;
  if (scheduledStart)
    text(
      'shared-start-notice',
      scheduledStart <= Date.now()
        ? 'This shared start has passed. Ask the host for a new setup link.'
        : `Hiding starts at ${startTimeLabel()}. Tap Ready before then. Use automatic device time.`,
    );
}
$('game-settings').addEventListener('submit', (event) => {
  event.preventDefault();
  try {
    setMode(mode, {
      hideSeconds: Number($('hide-seconds').value),
      min: Number($('interval-min').value),
      max: Number($('interval-max').value),
      panicAfter: Number($('panic-after').value) * 60,
      roundSeconds: Number($('round-limit').value) * 60,
    });
    $('game-options').open = false;
    toast('Game settings applied.');
  } catch {
    text(
      'config-error',
      'Use whole numbers within the shown limits. Minimum interval must not exceed maximum.',
    );
    $('config-error').hidden = false;
  }
});
$('reset-game-settings').addEventListener('click', () => {
  setMode(mode);
  toast('Preset restored.');
});
$('set-shared-start').addEventListener('click', () => {
  const delaySeconds = Number($('start-delay').value);
  scheduledStart = delaySeconds ? Date.now() + delaySeconds * 1000 : null;
  updateSetupCopy();
});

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
    'Rules',
    `<ol class="manual-list">
    <li><b>Set your boundaries.</b>Gather four or more players in a familiar space. Agree on a safe play area and a stop word. Walk only. Keep stairs, roads and hazards out of play.</li>
    <li><b>Choose one hunter.</b>Use Set up a hunt to enter names and select someone at random. Everyone else is prey. A blindfold is optional; use it only in a clear, supervised space.</li>
    <li><b>Prepare every phone.</b>Use the host's setup link or QR for matching settings. Each prey rolls an interval, tests their cue, and starts their timer. With a shared start, tap Ready before the scheduled time. The hunter waits for the configured hiding time.</li>
    <li><b>Sound cues.</b>At zero, your phone sounds and vibrates, then counts down again. Intervals shrink every minute. Panic mode gradually reaches one-second intervals over two minutes, then continues toward 0.4 seconds.</li>
    <li><b>Elimination.</b>You're out if caught, speaking, running, or deliberately touching the hunter. Tap I've been caught to end your timer. Last prey standing wins; if a round limit is set, all remaining prey win at the deadline.</li>
    </ol><p class="dialog-note">Keep the app visible and the phone unlocked. Mobile browsers can suspend sound and timers in the background. Phones run independently; this app does not connect players or track their location.</p><button class="primary" data-dismiss style="margin-top:20px">Close</button>`,
  );
}
$('rules').addEventListener('click', manual);
$('mode-info').addEventListener('click', () =>
  openDialog(
    'Game modes',
    Object.entries(MODES)
      .map(
        ([, m]) =>
          `<div class="mode-details"><h3>${m.name}</h3><p>Roll ${m.min}–${m.max}s · Panic after ${formatTime(m.panicAfter)} · Intervals shorten ${m.decay}s per minute.</p></div>`,
      )
      .join('') +
      '<p class="dialog-note">These are preset values; Game settings can override them. Normal intervals stay at or above 3 seconds. Panic gradually shortens the interval to 1 second over 2 minutes, then toward 0.4 seconds over 7 minutes.</p>',
  ),
);
$('settings').addEventListener('click', () => {
  openDialog(
    'Settings',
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
      '<p class="dialog-copy">This stops your timer and records you as caught.</p><div class="dialog-actions"><button class="secondary" data-dismiss>Cancel</button><button class="primary" data-confirm>End timer</button></div>',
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
document.querySelectorAll('[data-mode]').forEach((button) =>
  button.addEventListener('click', () => {
    scheduledStart = null;
    $('start-delay').value = '0';
    setMode(button.dataset.mode);
  }),
);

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
  text('hunter-result', '');
  $('hunter-result').hidden = true;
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
  $('hunter-result').hidden = false;
  text('hunter-result', 'Choosing…');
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
    'Hunter instructions',
    `<p class="dialog-copy">Wait until all prey have tested their cues.${scheduledStart ? ` Hiding starts at ${startTimeLabel()}.` : ''} Allow ${gameConfig.hideSeconds} seconds to hide before searching.${gameConfig.roundSeconds ? ` The hunt lasts ${formatTime(gameConfig.roundSeconds)}; remaining prey win at the deadline.` : ''}</p><button class="primary" data-dismiss>Close</button>`,
  );
});
$('share').addEventListener('click', () => {
  if (scheduledStart && scheduledStart <= Date.now()) {
    toast('Set a new shared start before sharing.');
    return;
  }
  const url = setupLink(location.href, mode, gameConfig, scheduledStart).href;
  openDialog(
    'Share setup',
    '<canvas id="setup-qr" aria-label="Scan this QR code to open the prey setup"></canvas><p class="small muted" id="qr-summary"></p><input id="share-url" aria-label="Prey setup link" readonly class="share-url"><div class="dialog-actions"><button class="secondary" id="copy-setup">Copy link</button><button class="secondary" id="native-share">Share</button></div>',
  );
  $('share-url').value = url;
  text('qr-summary', configSummary() + (scheduledStart ? ` · Starts ${startTimeLabel()}` : ''));
  const qr = qrcode(0, 'M');
  qr.addData(url);
  qr.make();
  const count = qr.getModuleCount(),
    scale = 5,
    margin = 4;
  const canvas = $('setup-qr');
  canvas.width = canvas.height = (count + margin * 2) * scale;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#000';
  for (let row = 0; row < count; row++)
    for (let col = 0; col < count; col++)
      if (qr.isDark(row, col))
        ctx.fillRect((col + margin) * scale, (row + margin) * scale, scale, scale);
  $('copy-setup').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(url);
      toast('Setup link copied.');
    } catch {
      $('share-url').focus();
      $('share-url').select();
      toast('Select and copy the setup link.');
    }
  });
  $('native-share').hidden = !navigator.share;
  $('native-share').addEventListener('click', async () => {
    try {
      await navigator.share({ title: 'Hunted 2', url });
    } catch (error) {
      if (error.name !== 'AbortError') toast('Use Copy link to share this setup.');
    }
  });
});

function preparePrey() {
  assigned = null;
  rolling = false;
  $('roll-display').textContent = '--:--';
  $('roll-display').setAttribute('aria-label', 'Interval not assigned');
  text(
    'roll-message',
    gameConfig.min <= 30 && gameConfig.max >= 30
      ? 'Roll once or use 30 seconds.'
      : 'Roll once to set your interval.',
  );
  $('roll').disabled = false;
  $('quick').disabled = false;
  $('start').disabled = true;
  updateSetupCopy();
  $('quick').hidden = gameConfig.min > 30 || gameConfig.max < 30;
  text('audio-test-status', 'Test before you hide.');
  show('prey');
}
$('prey').addEventListener('click', preparePrey);
$('briefing-prey').addEventListener('click', preparePrey);
function assign(seconds) {
  assigned = seconds;
  text('roll-display', formatTime(seconds));
  $('roll-display').setAttribute('aria-label', `Assigned interval: ${seconds} seconds`);
  text('roll-message', 'Interval locked.');
  $('roll').disabled = true;
  $('quick').disabled = true;
  $('start').disabled = false;
}
$('roll').addEventListener('click', async () => {
  if (assigned !== null || rolling) return;
  rolling = true;
  $('roll').disabled = true;
  $('quick').disabled = true;
  const chosen = randomInt(gameConfig.min, gameConfig.max, random);
  $('roll-display').classList.add('rolling');
  $('roll-display').setAttribute('aria-live', 'off');
  if (!reducedMotion()) {
    for (let i = 0; i < 15; i++) {
      text('roll-display', formatTime(randomInt(gameConfig.min, gameConfig.max, random)));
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
  if ($('dialog').open)
    toast(
      played
        ? 'Cue played. Check that you heard it.'
        : 'Sound is blocked. Check your browser and media volume.',
    );
}
$('test-audio').addEventListener('click', testCue);
function cue(kind = 'cue', vibration = 'cue') {
  const played = audio.play(kind, settings.volume);
  vibratePhase(vibration, settings.vibration);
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
  if (scheduledStart && scheduledStart <= Date.now()) {
    updateSetupCopy();
    toast('Shared start has passed. Ask the host for a new link.');
    return;
  }
  $('start').disabled = true;
  await audio.unlock();
  // A slow permission prompt must not quietly turn a missed shared start into an individual start.
  if (scheduledStart && scheduledStart <= Date.now()) {
    $('start').disabled = false;
    updateSetupCopy();
    toast('Shared start has passed. Ask the host for a new link.');
    return;
  }
  session = createSession(mode, assigned, Date.now(), {
    config: gameConfig,
    startAt: scheduledStart ?? undefined,
  });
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
  if (session) loop = setInterval(tick, 100);
}
function tick() {
  if (!session || document.visibilityState !== 'visible') return;
  const now = Date.now();
  const events = advance(session, now);
  if (events.finished) {
    endRound(true, true);
    return;
  }
  if (events.changed) write(KEY.session, session);
  if (events.cue)
    cue(events.panic ? 'panic' : 'cue', events.panic ? 'panic' : events.hide ? 'hunt' : 'cue');
  else if (events.panic || events.hide)
    vibratePhase(events.panic ? 'panic' : 'hunt', settings.vibration);
  const view = snapshot(session, now);
  const phase = view.scheduled
    ? 'scheduled'
    : view.hiding
      ? 'hiding'
      : view.panic
        ? 'panic'
        : 'hunting';
  if (phase !== lastPhase) {
    text('game-title', modeName().toUpperCase());
    text(
      'game-phase',
      view.scheduled
        ? 'SCHEDULED START'
        : view.hiding
          ? 'HIDING PHASE'
          : view.panic
            ? 'PANIC ACTIVE'
            : 'HUNTING',
    );
    text(
      'countdown-label',
      view.scheduled ? 'STARTS IN' : view.hiding ? 'HIDE FOR' : 'NEXT CUE IN',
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
  $('round-remaining').hidden = view.roundLeft === null;
  if (view.roundLeft !== null) text('round-left', formatTime(view.roundLeft));
  $('signal-progress').style.transform = `scaleX(${view.progress})`;
  document.body.classList.toggle(
    'warning',
    !view.scheduled && !view.hiding && !view.panic && view.left <= 10,
  );
}
$('resume-audio').addEventListener('click', async () => {
  await audio.unlock();
  updateSoundStatus();
  if (audio.ready) toast('Sound enabled.');
  else toast('Audio is still blocked. Check your browser settings.');
});

function confirmEnd(winner) {
  if (!session) return;
  openDialog(
    winner ? 'Last prey standing?' : 'Caught by the hunter?',
    `<p class="dialog-copy">${winner ? 'Confirm with your group that you are the last prey.' : 'This stops your timer and saves your survival time.'}</p><div class="dialog-actions"><button class="secondary" data-dismiss>Cancel</button><button class="primary" data-confirm>${winner ? 'Finish round' : 'End timer'}</button></div>`,
    () => endRound(winner),
  );
}
$('eliminate').addEventListener('click', () => confirmEnd(false));
$('finish').addEventListener('click', () => confirmEnd(true));
function endRound(winner, deadline = false) {
  if (!session) return;
  const view = snapshot(session);
  const round = {
    seconds: Math.floor(view.elapsed),
    cues: session.cues,
    mode: session.mode,
    key: isCustom(session.mode, session.config)
      ? rulesKey(session.mode, session.config)
      : session.mode,
  };
  clearInterval(loop);
  loop = null;
  session = null;
  write(KEY.session, null);
  releaseWakeLock();
  clearTimeout(cueTimeout);
  document.body.classList.remove('panic', 'warning', 'cue-pulse');
  if ($('dialog').open) closeDialog();
  scheduledStart = null;
  $('start-delay').value = '0';
  text('results-title', winner ? 'You won' : 'Caught');
  $('result-reason').hidden = !deadline;
  text('result-reason', deadline ? 'Round time limit reached.' : '');
  text('result-time', formatTime(round.seconds));
  text('result-cues', String(round.cues).padStart(2, '0'));
  const storedBest = read(KEY.best, {});
  const best =
    storedBest && typeof storedBest === 'object' && !Array.isArray(storedBest) ? storedBest : {};
  const previous = Number.isFinite(best[round.key]) ? best[round.key] : 0;
  const record = round.seconds > previous;
  best[round.key] = Math.max(previous, round.seconds);
  write(KEY.best, best);
  text(
    'personal-best',
    `${record ? 'NEW PERSONAL BEST' : 'PERSONAL BEST'} / ${modeName().toUpperCase()} / ${formatTime(best[round.key])}`,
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
  text('connection', navigator.onLine ? 'ONLINE' : 'OFFLINE');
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
    'Install app',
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
          else toast('Offline kit ready.');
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

const parsedSetup = parseSetup(location.search);
const savedGame = read(KEY.game, null);
try {
  if (!location.search && savedGame) setMode(savedGame.mode, savedGame.config);
  else setMode(parsedSetup.mode, parsedSetup.config);
} catch {
  setMode('classic');
}
scheduledStart = parsedSetup.startAt;
const storedSession = read(KEY.session, null);
session = validateSession(storedSession);
if (session) {
  setMode(session.mode, session.config);
  beginGame();
} else {
  if (storedSession) write(KEY.session, null);
  if (!parsedSetup.valid)
    openDialog(
      'Invalid setup link',
      '<p class="dialog-copy">Ask the host for a new setup link. The shared settings could not be loaded.</p><button class="primary" data-dismiss>Close</button>',
    );
  else if (parsedSetup.shared) preparePrey();
}
setupOffline();
