import { qrcode } from '../vendor/qrcode-generator.js';

const $ = (id) => document.getElementById(id);
const DURATION = 80;
const scenes = [
  {
    key: 'original',
    start: 0,
    end: 9,
    name: 'The original',
    category: 'THE ORIGINAL',
    eyebrow: 'HUNTED / ORIGINAL',
    title: 'This is where<br>it started.',
    copy: 'Choose a hunter. Roll an interval. Hide until your phone gives you away.',
  },
  {
    key: 'reveal',
    start: 9,
    end: 15,
    name: 'The upgrade reveal',
    category: 'THE REVEAL',
    eyebrow: 'THE UPGRADE',
    title: 'Hunted <span>2.</span>',
    copy: 'The next version of Hunted, rebuilt with a new interface and more control over the game.',
  },
  {
    key: 'interface',
    start: 15,
    end: 24,
    name: 'A rebuilt interface',
    category: '01 / THE INTERFACE',
    eyebrow: 'REBUILT FROM THE FIRST TAP',
    title: 'Same game.<br><span>New interface.</span>',
    copy: 'A cleaner setup. Named hunter selection. Three modes: Classic, Blitz, and Endurance.',
  },
  {
    key: 'rules',
    start: 24,
    end: 34,
    name: 'Your game settings',
    category: '02 / YOUR RULES',
    eyebrow: 'MORE CONTROL',
    title: 'Set the rules.<br><span>Make it yours.</span>',
    copy: 'Adjust hiding time, the cue range, panic timing, and an optional round deadline.',
  },
  {
    key: 'group',
    start: 34,
    end: 44,
    name: 'QR links & shared starts',
    category: '03 / SHARED SETUP',
    eyebrow: 'GET EVERYONE READY',
    title: 'One setup.<br><span>Every phone.</span>',
    copy: 'Share your rules and a scheduled start through a QR code or link. Each phone uses its own clock.',
  },
  {
    key: 'timer',
    start: 44,
    end: 56,
    name: 'A better hunt timer',
    category: '04 / IN THE HUNT',
    eyebrow: 'BUILT FOR THE GAME',
    title: 'Hide first.<br><span>Then the hunt.</span>',
    copy: 'A proper hiding countdown, distinct phase vibrations, and timer recovery after a reload.',
  },
  {
    key: 'panic',
    start: 56,
    end: 66,
    name: 'Smoother panic pacing',
    category: '05 / PANIC PACING',
    eyebrow: 'THE PRESSURE BUILDS',
    title: 'A gradual ramp.<br><span>No sudden jump.</span>',
    copy: 'Panic preserves the next cue, then gradually shortens the intervals instead of dropping straight to one second.',
  },
  {
    key: 'finish',
    start: 66,
    end: 74,
    name: 'Deadlines & results',
    category: '06 / ROUND RESULTS',
    eyebrow: 'A CLEAR FINISH',
    title: 'Reach the limit.<br><span>Record the result.</span>',
    copy: 'Optional deadlines award the surviving prey a win. Results show survival time, cues sent, and personal bests for each ruleset.',
  },
  {
    key: 'finale',
    start: 74,
    end: 80,
    name: 'Hunted 2',
    category: 'HUNTED 2',
    eyebrow: 'HUNTED 2',
    title: 'Hunted <span>2.</span>',
    copy: 'Rebuilt. Configurable. Offline-ready. Open the game to play.',
  },
];

let position = 0;
let playing = false;
let startedAt = 0;
let startedFrom = 0;
let frame = null;
let activeScene = -1;
let opened = false;
let sound = false;
let audioContext = null;
let lastSoundScene = -1;
let snapPose = true;
const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
let effects = !motionPreference.matches;
const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));
const ease = (value) => 1 - (1 - clamp(value)) ** 3;
const format = (seconds) =>
  `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
const setText = (id, text) => {
  if ($(id).textContent !== text) $(id).textContent = text;
};
document.querySelectorAll('[data-visual]').forEach((el) => {
  if (el.dataset.visual !== 'finale') el.setAttribute('aria-hidden', 'true');
});

scenes.forEach((scene, index) => {
  const button = document.createElement('button');
  button.type = 'button';
  button.dataset.chapter = String(index);
  const name = document.createElement('b');
  name.style.fontWeight = '400';
  name.textContent = scene.name;
  const time = document.createElement('span');
  time.textContent = format(scene.start);
  button.append(name, time);
  button.addEventListener('click', () => {
    activate();
    seek(scene.start + 0.85);
    closeChapters();
  });
  $('chapter-list').append(button);
  const section = document.createElement('section');
  const heading = document.createElement('h3');
  const stamp = document.createElement('span');
  stamp.textContent = format(scene.start);
  heading.append(stamp, document.createTextNode(scene.name));
  const copy = document.createElement('p');
  copy.textContent = scene.copy;
  section.append(heading, copy);
  $('transcript').append(section);
});

// Real, locally generated example QR. It opens a setup, never starts a game.
const setup = new URL('../', location.href);
for (const [key, value] of Object.entries({
  mode: 'classic',
  role: 'prey',
  hide: '45',
  min: '20',
  max: '60',
  panic: '240',
  limit: '600',
}))
  setup.searchParams.set(key, value);
const exampleStart = Date.now() + 10 * 60 * 1000;
setup.searchParams.set('start', String(exampleStart));
document.querySelectorAll('.demo-start-time').forEach((el) => {
  el.textContent = new Date(exampleStart).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
});
const qr = qrcode(0, 'M');
qr.addData(setup.href);
qr.make();
const qrSize = qr.getModuleCount();
const qrScale = 4;
const qrMargin = 4;
const canvas = $('demo-qr');
canvas.width = canvas.height = (qrSize + qrMargin * 2) * qrScale;
const ctx = canvas.getContext('2d');
ctx.fillStyle = '#fff';
ctx.fillRect(0, 0, canvas.width, canvas.height);
ctx.fillStyle = '#000';
for (let row = 0; row < qrSize; row++)
  for (let col = 0; col < qrSize; col++)
    if (qr.isDark(row, col))
      ctx.fillRect((col + qrMargin) * qrScale, (row + qrMargin) * qrScale, qrScale, qrScale);

function activate() {
  if (opened) return;
  opened = true;
  $('poster').hidden = true;
}
function elapsedPosition() {
  return clamp(startedFrom + (performance.now() - startedAt) / 1000, 0, DURATION);
}
function updateControls() {
  document.body.classList.toggle('playing', playing);
  $('play').setAttribute(
    'aria-label',
    playing ? 'Pause film' : position >= DURATION ? 'Replay film' : 'Play film',
  );
  $('seek').value = String(position);
  $('seek').style.setProperty('--seek', `${(position / DURATION) * 100}%`);
  $('seek').setAttribute('aria-valuetext', `${format(position)} of ${format(DURATION)}`);
  setText('current-time', format(position));
  $('ended').hidden = position < DURATION;
  $('previous').disabled = position <= 0;
  $('next').disabled = activeScene >= scenes.length - 1;
}

function render() {
  const index = Math.max(
    0,
    scenes.findIndex((scene) => position < scene.end),
  );
  const current = position >= DURATION ? scenes.length - 1 : index;
  const scene = scenes[current];
  const local = clamp(position - scene.start, 0, scene.end - scene.start);
  const progress = local / (scene.end - scene.start);
  if (current !== activeScene) {
    activeScene = current;
    $('stage').dataset.scene = scene.key;
    setText('scene-index', `${String(current + 1).padStart(2, '0')} / 09`);
    setText('scene-category', scene.category);
    setText('eyebrow', scene.eyebrow);
    $('scene-title').innerHTML = scene.title;
    setText('explanation', scene.copy);
    setText('chapter-name', scene.name);
    document
      .querySelectorAll('[data-chapter]')
      .forEach((button, i) => button.setAttribute('aria-current', String(i === current)));
    if (opened) setText('announcement', scene.name);
  }
  if (playing && sound && lastSoundScene !== current) {
    playSound(scene.key);
    lastSoundScene = current;
  }
  const entry = !effects || snapPose ? 1 : ease(local / 0.85);
  const exit =
    current === scenes.length - 1 || !effects || snapPose
      ? 1
      : clamp((scene.end - position) / 0.45);
  $('stage').style.setProperty('--entry', String(entry));
  $('stage').style.setProperty('--visibility', String(entry * exit));
  $('stage').style.setProperty('--p', String(progress));

  if (scene.key === 'original')
    $('stage').style.setProperty('--old-timer', String(ease((local - 5) / 0.7)));
  if (scene.key === 'reveal') {
    $('stage').style.setProperty(
      '--reveal-old',
      String(effects ? ease((local - 0.6) / 1.2) : Number(local > 1)),
    );
    $('stage').style.setProperty(
      '--reveal-new',
      String(effects ? ease((local - 1) / 1.8) : Number(local > 1)),
    );
  }
  if (scene.key === 'rules') {
    const field = Math.floor(clamp((local - 1) / 1.4, 0, 4));
    document
      .querySelectorAll('[data-field]')
      .forEach((el, i) => el.classList.toggle('changing', local > 1 && i === field));
    setText('demo-hide', local > 1.4 ? '45' : '30');
    setText('demo-range', local > 2.8 ? '20–60' : '15–90');
    setText('demo-panic', local > 4.2 ? '04:00' : '05:00');
    setText('demo-limit', local > 5.6 ? '10:00' : 'OFF');
    setText('demo-limit-unit', local > 5.6 ? 'MIN' : '');
  }
  if (scene.key === 'group')
    $('stage').style.setProperty('--group-ready', String(0.2 + 0.8 * ease((local - 1) / 2)));
  if (scene.key === 'timer') {
    const hiding = local < 4;
    setText('demo-phase', hiding ? 'HIDING PHASE' : 'HUNTING');
    setText('demo-timer-label', hiding ? 'HIDE FOR' : 'NEXT CUE IN');
    const left = hiding ? Math.ceil(45 * (1 - local / 4)) : Math.ceil(30 - (local - 4) * 2);
    setText('demo-countdown', format(Math.max(0, left)));
    setText('demo-elapsed', hiding ? '00:00' : format((local - 4) * 2));
    $('demo-progress').style.transform = `scaleX(${hiding ? local / 4 : ((local - 4) * 2) / 30})`;
    $('stage').style.setProperty(
      '--haptic',
      String(ease((local - 3.8) / 0.2) * (1 - clamp((local - 5.5) / 0.5))),
    );
    $('stage').style.setProperty(
      '--recovery',
      String(ease((local - 8) / 0.4) * (1 - clamp((local - 10.8) / 0.5))),
    );
  }
  if (scene.key === 'panic') {
    const chart = clamp((local - 1) / 7);
    const time = chart * 540;
    const interval = time <= 120 ? 22 - (21 * time) / 120 : Math.max(0.4, 1 - (time - 120) / 700);
    const x = 60 + chart * 540;
    const y = time <= 120 ? 40 + (228 * time) / 120 : 268 + (8 * (time - 120)) / 420;
    const first = Math.hypot(120, 228),
      second = Math.hypot(420, 8);
    const distance = time <= 120 ? (first * time) / 120 : first + (second * (time - 120)) / 420;
    $('new-curve').style.strokeDashoffset = String(1 - distance / (first + second));
    $('graph-dot').setAttribute('cx', String(x));
    $('graph-dot').setAttribute('cy', String(y));
    $('graph-interval').innerHTML = `${interval.toFixed(1)}<span>s</span>`;
  }
  updateControls();
}

function tick() {
  if (!playing) return;
  position = elapsedPosition();
  render();
  if (position >= DURATION) {
    playing = false;
    updateControls();
    return;
  }
  frame = requestAnimationFrame(tick);
}
function play() {
  activate();
  if (position >= DURATION) position = 0;
  playing = true;
  snapPose = false;
  startedFrom = position;
  startedAt = performance.now();
  if (sound && audioContext?.state === 'suspended') audioContext.resume().catch(() => {});
  cancelAnimationFrame(frame);
  tick();
}
function pause() {
  if (playing) position = elapsedPosition();
  playing = false;
  cancelAnimationFrame(frame);
  frame = null;
  audioContext?.suspend().catch(() => {});
  render();
}
function seek(value) {
  position = clamp(Number(value) || 0, 0, DURATION);
  startedFrom = position;
  startedAt = performance.now();
  snapPose = !playing;
  lastSoundScene = scenes.findIndex((scene) => position < scene.end);
  render();
  if (playing && position >= DURATION) pause();
}
function restart() {
  activate();
  position = 0;
  lastSoundScene = -1;
  play();
}
function togglePlay() {
  playing ? pause() : play();
}
function closeChapters() {
  $('chapter-list').hidden = true;
  $('chapters').setAttribute('aria-expanded', 'false');
}
function previous() {
  activate();
  const index =
    position - scenes[activeScene].start > 2 ? activeScene : Math.max(0, activeScene - 1);
  seek(scenes[index].start + 0.85);
}
function next() {
  activate();
  seek(scenes[Math.min(scenes.length - 1, activeScene + 1)].start + 0.85);
}

async function toggleSound() {
  sound = !sound;
  if (sound) {
    try {
      const Context = window.AudioContext || window.webkitAudioContext;
      if (!Context) throw new Error('Audio unavailable');
      audioContext ||= new Context();
      await audioContext.resume();
      if (playing) playSound(scenes[activeScene].key);
    } catch {
      sound = false;
      setText('announcement', 'Sound effects are unavailable in this browser.');
    }
  } else audioContext?.suspend().catch(() => {});
  $('sound').setAttribute('aria-pressed', String(sound));
  setText('sound', sound ? 'Sound on' : 'Sound off');
}
function playSound(kind) {
  if (!audioContext || audioContext.state !== 'running' || !sound) return;
  const notes =
    kind === 'reveal'
      ? [82, 123, 164, 246]
      : kind === 'finale'
        ? [220, 330, 440]
        : kind === 'panic'
          ? [110, 165]
          : [330];
  notes.forEach((frequency, i) => {
    const oscillator = audioContext.createOscillator(),
      gain = audioContext.createGain();
    const at = audioContext.currentTime + i * 0.09;
    oscillator.type = 'triangle';
    oscillator.frequency.setValueAtTime(frequency, at);
    oscillator.frequency.exponentialRampToValueAtTime(frequency * 0.7, at + 0.3);
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(0.065, at + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, at + 0.4);
    oscillator.connect(gain);
    gain.connect(audioContext.destination);
    oscillator.start(at);
    oscillator.stop(at + 0.42);
    oscillator.onended = () => {
      oscillator.disconnect();
      gain.disconnect();
    };
  });
}
function updateEffects() {
  document.body.classList.toggle('no-effects', !effects);
  $('effects').setAttribute('aria-pressed', String(effects));
  setText('effects', effects ? 'Effects on' : 'Effects off');
  render();
}
async function fullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await $('player').requestFullscreen();
  } catch {
    setText('announcement', 'Fullscreen is unavailable in this browser.');
  }
}
$('watch').addEventListener('click', play);
$('play').addEventListener('click', togglePlay);
$('restart').addEventListener('click', restart);
$('replay-final').addEventListener('click', restart);
$('previous').addEventListener('click', previous);
$('next').addEventListener('click', next);
$('seek').addEventListener('input', (event) => {
  activate();
  seek(event.target.value);
});
$('sound').addEventListener('click', toggleSound);
$('effects').addEventListener('click', () => {
  effects = !effects;
  updateEffects();
});
$('fullscreen').addEventListener('click', fullscreen);
if (!$('player').requestFullscreen) $('fullscreen').hidden = true;
document.addEventListener('fullscreenchange', () =>
  $('fullscreen').setAttribute(
    'aria-label',
    document.fullscreenElement ? 'Exit fullscreen' : 'Enter fullscreen',
  ),
);
$('chapters').addEventListener('click', () => {
  const open = $('chapter-list').hidden;
  $('chapter-list').hidden = !open;
  $('chapters').setAttribute('aria-expanded', String(open));
});
document.addEventListener('click', (event) => {
  if (!event.target.closest('#chapter-list,#chapters')) closeChapters();
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    closeChapters();
    return;
  }
  if (
    event.altKey ||
    event.ctrlKey ||
    event.metaKey ||
    event.target.closest('input,button,a,summary')
  )
    return;
  if (event.code === 'Space') {
    event.preventDefault();
    togglePlay();
  }
  if (event.key === 'ArrowRight') {
    event.preventDefault();
    activate();
    seek(position + 5);
  }
  if (event.key === 'ArrowLeft') {
    event.preventDefault();
    activate();
    seek(position - 5);
  }
  if (event.key.toLowerCase() === 'm') toggleSound();
  if (event.key.toLowerCase() === 'f') fullscreen();
});
$('notes').addEventListener('toggle', () => {
  if ($('notes').open && playing) pause();
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden' && playing) pause();
});
window.addEventListener('pagehide', () => {
  if (playing) pause();
  audioContext?.suspend().catch(() => {});
});
motionPreference.addEventListener('change', (event) => {
  effects = !event.matches;
  updateEffects();
});
updateEffects();
