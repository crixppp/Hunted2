import { qrcode } from '../vendor/qrcode-generator.js';
import { RevealSound } from './sound.js?v=3';
const $ = (id) => document.getElementById(id);
const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));
const ease = (value) => 1 - (1 - clamp(value)) ** 3;
const format = (seconds) =>
  `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
const setText = (id, value) => {
  if ($(id).textContent !== value) $(id).textContent = value;
};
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

function drawQr() {
  // This preview link opens setup only. It never starts or modifies a hunt.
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
}

const story = scenes.slice(2);
const sound = new RevealSound($('music'));
const media = matchMedia('(prefers-reduced-motion: reduce)');
let effects = !media.matches;
let entered = false,
  intro = true,
  suspended = false,
  entering = false;
let introStarted = 0,
  sceneStarted = 0,
  frozenAt = 0,
  frame = null,
  current = '';
let pointer = { x: 0, y: 0, targetX: 0, targetY: 0 };
let milestones = new Set();
let lastScroll = 0;

// Demo elements remain noninteractive; the real story sections carry accessible text.
document.querySelectorAll('[data-visual]').forEach((el) => {
  if (el.dataset.visual !== 'finale') el.setAttribute('aria-hidden', 'true');
});
for (let i = 0; i < 18; i++) {
  const dot = document.createElement('i');
  dot.style.setProperty('--x', `${(i * 37 + 11) % 100}%`);
  dot.style.setProperty('--y', `${(i * 23 + 17) % 100}%`);
  dot.style.setProperty('--delay', `${-(i % 7) * 1.3}s`);
  dot.style.setProperty('--duration', `${14 + (i % 9)}s`);
  $('atmosphere').append(dot);
}
function resize() {
  const mobile = innerWidth <= 700;
  const scale = mobile
    ? clamp((innerHeight * 0.53) / 482, 0.47, 0.88)
    : clamp((innerHeight * 0.65) / 482, 0.72, 1.36);
  $('stage').style.setProperty('--phone-scale', String(scale));
  requestFrame();
}
function impact() {
  if (!effects) return;
  $('stage').classList.remove('is-impact');
  requestAnimationFrame(() => $('stage').classList.add('is-impact'));
}
function fire(id, kind) {
  if (milestones.has(id)) return;
  milestones.add(id);
  sound.cue(kind);
  if (['reveal', 'connect', 'finish'].includes(kind)) impact();
}
function select(scene, now) {
  if (current === scene.key) return;
  current = scene.key;
  sceneStarted = now;
  milestones = new Set();
  $('stage').dataset.scene = scene.key;
  setText('eyebrow', scene.eyebrow);
  $('scene-title').innerHTML = scene.title;
  setText('explanation', scene.copy);
  setText('announcement', `${scene.name}. ${scene.copy}`);
  $('scroll-hint').hidden = intro || scene.key === 'finale';
  $('site-credit').hidden = scene.key !== 'finale';
  if (scene.key === 'group') drawQr();
  if (scene.key === 'reveal') fire('build', 'build');
  else if (scene.key === 'finish' || scene.key === 'finale') fire('arrival', 'finish');
  else if (scene.key !== 'original') fire('arrival', 'transition');
}
function renderScene(scene, local, scrollDrift = 0) {
  const entry = effects ? ease(local / 0.95) : 1;
  $('stage').style.setProperty('--entry', String(entry));
  $('stage').style.setProperty('--visibility', String(entry));
  $('stage').style.setProperty('--scroll-drift', String(effects ? scrollDrift : 0));
  if (scene.key === 'reveal' && local >= 1) fire('impact', 'reveal');
  if (scene.key === 'original' && local >= 2) fire('old-cue', 'tick');
  if (scene.key === 'interface') {
    const modeIndex = local >= 6 ? 0 : Math.floor(local / 2) % 3;
    document
      .querySelectorAll('.mock-mode')
      .forEach((el, i) => el.classList.toggle('selected', i === modeIndex));
    const note = document.querySelector('.mock-mode-note');
    const values = [
      ['15–90s', '05:00'],
      ['10–45s', '03:00'],
      ['30–120s', '08:00'],
    ][modeIndex];
    note.replaceChildren(
      document.createTextNode(`${values[0]} cue intervals `),
      Object.assign(document.createElement('span'), { textContent: `PANIC AT ${values[1]}` }),
    );
    if (local >= 2) fire('mode-1', 'tick');
    if (local >= 4) fire('mode-2', 'tick');
  }
  if (scene.key === 'rules')
    for (let i = 0; i < 4; i++) if (local >= 1.4 * (i + 1)) fire(`field-${i}`, 'tick');
  if (scene.key === 'group' && local >= 2.2) fire('connected', 'connect');
  if (scene.key === 'timer') {
    if (local >= 4) fire('hunt', 'hunt');
    if (local >= 7) fire('reveal-cue', 'cue');
    if (local >= 8) fire('recovery', 'recover');
  }
  if (scene.key === 'panic') {
    if (local >= 1) fire('panic-entry', 'panic');
    if (local >= 4) fire('panic-beat', 'cue');
  }
  if (scene.key === 'original')
    $('stage').style.setProperty('--old-timer', String(ease((local - 2) / 0.7)));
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
}
function requestFrame() {
  if (frame === null && entered && !suspended) frame = requestAnimationFrame(tick);
}
function tick(now) {
  frame = null;
  if (!entered || suspended) return;
  let scene,
    local,
    drift = 0;
  if (intro) {
    const elapsed = (now - introStarted) / 1000;
    if (elapsed < 4) {
      scene = scenes[0];
      local = elapsed;
    } else if (elapsed < 9) {
      scene = scenes[1];
      local = elapsed - 4;
    } else {
      intro = false;
      document.body.classList.remove('is-intro');
      document.body.classList.add('is-exploring');
      document.body.dataset.phase = 'explore';
      scene = story[0];
      local = 0;
      $('scroll-hint').hidden = false;
    }
  }
  if (!intro) {
    const height = $('stage').getBoundingClientRect().height;
    const progress = clamp(scrollY / height, 0, story.length - 1);
    const index = Math.round(progress);
    scene = story[index];
    drift = (progress - index) * 20;
    local = current === scene.key ? (now - sceneStarted) / 1000 : 0;
    lastScroll = progress;
  }
  select(scene, now);
  const duration = scene.end - scene.start;
  local = clamp(local, 0, duration);
  pointer.x += (pointer.targetX - pointer.x) * 0.08;
  pointer.y += (pointer.targetY - pointer.y) * 0.08;
  $('stage').style.setProperty('--pointer-x', String(effects ? pointer.x : 0));
  $('stage').style.setProperty('--pointer-y', String(effects ? pointer.y : 0));
  renderScene(scene, local, drift);
  const moving =
    Math.abs(pointer.x - pointer.targetX) + Math.abs(pointer.y - pointer.targetY) > 0.005;
  if (intro || local < duration || moving) requestFrame();
}
function revealGate(resume = false) {
  $('entry').classList.remove('is-opening');
  $('entry').inert = false;
  $('entry').hidden = false;
  $('experience').inert = true;
  document.body.classList.add('is-gated');
  if (resume) {
    $('entry-title').innerHTML = 'Continue the <span>upgrade.</span>';
    setText('enter', 'Continue ↗');
    setText('entry-note', 'Tap to resume sound.');
  }
  $('enter').focus({ preventScroll: true });
}
function enter() {
  if (entering) return;
  entering = true;
  const resumed = entered;
  const activation = sound.activate();
  entered = true;
  suspended = false;
  $('entry').classList.add('is-opening');
  $('entry').inert = true;
  $('experience').inert = false;
  setTimeout(() => {
    if ($('entry').classList.contains('is-opening')) $('entry').hidden = true;
  }, 700);
  document.body.classList.remove('is-gated');
  document.querySelector('.site-masthead').removeAttribute('aria-hidden');
  if (!resumed) {
    scrollTo(0, 0);
    intro = true;
    introStarted = performance.now();
    document.body.classList.add('is-intro');
    document.body.dataset.phase = 'intro';
  } else {
    const delta = performance.now() - frozenAt;
    introStarted += delta;
    sceneStarted += delta;
  }
  requestFrame();
  activation.then((ready) => {
    entering = false;
    if (ready && document.visibilityState === 'visible') {
      if (!resumed) sound.cue('enter');
      document.body.dataset.audio = 'on';
    } else if (document.visibilityState === 'visible' && $('music').error) {
      document.body.dataset.audio = 'unavailable';
      setText('announcement', 'Background music could not load. The reveal is still available.');
    } else if (document.visibilityState === 'visible') {
      suspended = true;
      frozenAt = performance.now();
      sound.suspend();
      revealGate(true);
    }
  });
}
$('enter').addEventListener('click', enter);
window.addEventListener(
  'scroll',
  () => {
    if (!intro) requestFrame();
  },
  { passive: true },
);
window.addEventListener('resize', resize, { passive: true });
window.addEventListener(
  'pointermove',
  (event) => {
    if (event.pointerType === 'touch' || !effects) return;
    pointer.targetX = (event.clientX / innerWidth - 0.5) * 2;
    pointer.targetY = (event.clientY / innerHeight - 0.5) * 2;
    requestFrame();
  },
  { passive: true },
);
window.addEventListener('pointerout', (event) => {
  if (!event.relatedTarget) {
    pointer.targetX = 0;
    pointer.targetY = 0;
    requestFrame();
  }
});
document.querySelector('.finale-links a').addEventListener('pointerenter', () => sound.cue('tick'));
document.querySelector('.finale-links a').addEventListener('click', () => sound.suspend());
function suspend() {
  if (!entered || suspended) return;
  suspended = true;
  frozenAt = performance.now();
  cancelAnimationFrame(frame);
  frame = null;
  sound.suspend();
}
async function resume() {
  if (!entered || !suspended) return;
  const resumed = await sound.activate();
  if (document.visibilityState !== 'visible') {
    sound.suspend();
    return;
  }
  if (!resumed) {
    revealGate(true);
    return;
  }
  const delta = performance.now() - frozenAt;
  introStarted += delta;
  sceneStarted += delta;
  suspended = false;
  requestFrame();
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') suspend();
  else resume();
});
window.addEventListener('pagehide', suspend);
window.addEventListener('pageshow', (event) => {
  if (event.persisted) resume();
});
media.addEventListener('change', (event) => {
  effects = !event.matches;
  document.body.classList.toggle('no-effects', !effects);
  requestFrame();
});
document.body.classList.toggle('no-effects', !effects);
document.body.dataset.phase = 'ready';
document.body.dataset.audio = 'ready';
resize();
