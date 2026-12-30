// Last Stone at Northlight — match flow, input and the game loop.
// You (red handles) play Frostbyte CC (blue) over a choice of ends.
// Aim with the mouse, set weight and curl, throw, then sweep your stone
// home. Hammer throws last each end; closest stone scores.
import { SHEET, TEAMS, DIFFICULTIES, STONES_PER_END } from './config.js';
import { makeRng, clamp } from './rng.js';
import {
  createStone, launch, stepStones, anyMoving, previewPath,
  countingStones, outOfPlay,
} from './physics.js';
import { chooseAiShot, SHOT_LABELS } from './ai.js';
import { SoundBank } from './audio.js';
import { drawGame, screenToWorld, VIEW } from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const sound = new SoundBank();
const params = new URLSearchParams(location.search);
const rng = makeRng(params.get('seed') || 'northlight-match');

const state = {
  mode: 'title', paused: false, help: false, muted: false, demo: false,
  endsTotal: 4, difficulty: 1,
  end: 1, hammer: 'player', turnTeam: 'ai',
  scores: { player: 0, ai: 0 }, endScores: [],
  stones: [], thrown: { player: 0, ai: 0 },
  aim: { angle: 0, power: 0.55, spin: 1 },
  activeStoneId: null, sweeping: 0, sweepHeld: false,
  brushTrail: [], particles: [], floaters: [], buttons: [],
  previewPoints: null, message: '', time: 0,
  aiTimer: 0, aiPlan: null, stonesLeft: STONES_PER_END,
  mouse: { x: 640, y: 300, down: false, dragX: 0, dragY: 0, dragging: false, basePower: 0.55 },
  tutorial: { aimed: false, adjusted: false, thrown: false, swept: false },
  trailTimer: 0,
};

function setMessage(msg) {
  state.message = msg;
  statusEl.textContent = msg;
}

function resetAim() {
  state.aim = { angle: 0.012, power: 0.53, spin: 1 };
}

function newMatch() {
  state.tutorial = { aimed: false, adjusted: false, thrown: false, swept: false };
  state.scores = { player: 0, ai: 0 };
  state.endScores = [];
  state.end = 1;
  state.hammer = 'player';
  startEnd();
}

function startEnd() {
  state.stones = [];
  state.thrown = { player: 0, ai: 0 };
  state.brushTrail = [];
  state.particles = [];
  state.floaters = [];
  state.activeStoneId = null;
  state.sweeping = 0;
  resetAim();
  setMessage(`End ${state.end}: ${TEAMS[state.hammer].name} has the hammer (throws last).`);
  nextTurn();
}

function nextTurn() {
  const nonHammer = state.hammer === 'player' ? 'ai' : 'player';
  if (state.thrown.player >= STONES_PER_END && state.thrown.ai >= STONES_PER_END) {
    finishEnd();
    return;
  }
  state.turnTeam = state.thrown[nonHammer] <= state.thrown[state.hammer] ? nonHammer : state.hammer;
  state.stonesLeft = STONES_PER_END - state.thrown[state.turnTeam];
  state.activeStoneId = null;
  state.sweeping = 0;
  if (state.turnTeam === 'ai') {
    state.mode = 'aiAim';
    state.aiTimer = 1.15;
    state.aiPlan = chooseAiShot(state, rng, DIFFICULTIES[state.difficulty].aiError);
    state.aim = { ...state.aiPlan.aim };
    setMessage(`Frostbyte ${SHOT_LABELS[state.aiPlan.kind]}.`);
  } else {
    state.mode = 'aim';
    resetAim();
    const last = state.stonesLeft === 1;
    setMessage(last && state.hammer === 'player'
      ? 'Last stone, hammer in hand — make it count.'
      : `Your stone ${STONES_PER_END - state.stonesLeft + 1} of ${STONES_PER_END}.`);
  }
}

function throwStone() {
  const team = state.turnTeam;
  const stone = createStone(team, SHEET.hackX, 0);
  state.stones.push(stone);
  launch(stone, state.aim);
  state.thrown[team] += 1;
  state.activeStoneId = stone.id;
  state.mode = 'slide';
  if (team === 'player') state.tutorial.thrown = true;
  state.previewPoints = null;
  sound.ensure();
  sound.release();
}

function finishEnd() {
  const counting = countingStones(state.stones);
  const row = { player: 0, ai: 0 };
  if (counting.team) row[counting.team] = counting.count;
  state.endScores.push(row);
  state.scores.player += row.player;
  state.scores.ai += row.ai;
  // Scoring team gives up the hammer; a blank end keeps it where it was.
  if (counting.team) state.hammer = counting.team === 'player' ? 'ai' : 'player';
  sound.score(row.player > row.ai);
  if (state.end >= state.endsTotal && state.scores.player === state.scores.ai) {
    state.endsTotal += 1;
    setMessage('Tied match — one extra end decides it.');
  }
  if (state.end >= state.endsTotal) {
    state.mode = 'gameOver';
    setMessage(state.scores.player > state.scores.ai
      ? 'You win the match at Northlight!'
      : 'Frostbyte takes the match.');
  } else {
    state.end += 1;
    state.mode = 'endScore';
    setMessage(row.player ? `You score ${row.player}.`
      : row.ai ? `Frostbyte scores ${row.ai}.` : 'Blank end — hammer stays.');
  }
}

function onStonesRest() {
  const stone = state.stones.find((s) => s.id === state.activeStoneId);
  if (stone && stone.active && !stone.hitStone
      && stone.x + SHEET.stoneRadius < SHEET.farHogX) {
    stone.active = false;
    state.floaters.push({ x: stone.x, y: stone.y, text: 'HOGGED', color: '#e5484d', age: 0 });
    setMessage('Hogged — short of the hog line, stone removed.');
  }
  state.activeStoneId = null;
  state.sweeping = 0;
  sound.setSweep(0);
  nextTurn();
}

function updateSlide(dt) {
  const stone = state.stones.find((s) => s.id === state.activeStoneId);
  // Sweeping: the player holds space/mouse; Frostbyte sweeps its own
  // stone when it looks light for the house.
  let wantSweep = 0;
  if (stone && stone.moving) {
    if (state.turnTeam === 'player' && state.sweepHeld) {
      wantSweep = 1;
      state.tutorial.swept = true;
    }
    if (state.turnTeam === 'ai') {
      const speed = Math.hypot(stone.vx, stone.vy);
      if (stone.x < SHEET.teeX - 2 && speed < 3.4 && speed > 0.4) wantSweep = 0.85;
    }
  }
  state.sweeping = clamp(state.sweeping + (wantSweep > state.sweeping ? dt * 5 : -dt * 3.2), 0, 1);
  sound.setSweep(state.sweeping);

  const sweep = stone ? { id: stone.id, power: state.sweeping } : null;
  const events = stepStones(state.stones, dt * 1.75, sweep);
  for (const e of events) {
    sound.clack(e.strength);
    state.floaters.push({
      x: e.x, y: e.y - 0.5, age: 0,
      text: e.strength > 0.55 ? 'CRACK!' : 'clack',
      color: '#ffffff',
    });
  }
  for (const s of state.stones) {
    if (s.active && outOfPlay(s)) {
      s.active = false; s.moving = false;
      state.floaters.push({ x: clamp(s.x, 2, 39), y: clamp(s.y, -2.4, 2.4), text: 'OUT', color: '#ffd166', age: 0 });
    }
  }
  // Brush trail and ice spray while sweeping.
  if (stone && stone.moving && state.sweeping > 0.25) {
    state.trailTimer -= dt;
    if (state.trailTimer <= 0) {
      state.trailTimer = 0.045;
      const speed = Math.hypot(stone.vx, stone.vy) || 1;
      state.brushTrail.push({
        x: stone.x + (stone.vx / speed) * 0.55,
        y: stone.y + (stone.vy / speed) * 0.55,
        angle: Math.atan2(stone.vy, stone.vx), age: 0,
      });
      if (state.brushTrail.length > 240) state.brushTrail.shift();
      for (let i = 0; i < 3; i++) {
        state.particles.push({
          x: stone.x + (rng() - 0.5) * 0.5, y: stone.y + (rng() - 0.5) * 0.7,
          vx: -stone.vx * 0.12 + (rng() - 0.5), vy: (rng() - 0.5) * 1.6,
          r: 1 + rng() * 2, life: 0.8,
        });
      }
    }
  }
  if (!anyMoving(state.stones)) onStonesRest();
}

function update(dt) {
  if (state.paused || state.help || state.demo) return;
  state.time += dt;
  for (const p of state.brushTrail) p.age += dt;
  state.brushTrail = state.brushTrail.filter((p) => p.age < 14);
  for (const p of state.particles) {
    p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt * 1.6;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
  for (const f of state.floaters) f.age += dt;
  state.floaters = state.floaters.filter((f) => f.age < 1.6);

  if (state.mode === 'aim') {
    state.previewPoints = previewPath(
      state.stones, 'player', state.aim, DIFFICULTIES[state.difficulty].preview);
  } else if (state.mode === 'aiAim') {
    state.previewPoints = previewPath(state.stones, 'ai', state.aim, 0.6);
    state.aiTimer -= dt;
    if (state.aiTimer <= 0) throwStone();
  } else if (state.mode === 'slide') {
    updateSlide(dt);
  }
}

// ---- Demo scenes for screenshots: real game states, frozen for the camera.
function placeStone(team, x, y, angle = 0.6) {
  const s = createStone(team, x, y);
  s.angle = angle;
  state.stones.push(s);
  return s;
}
function setupDemo(kind) {
  state.demo = true;
  state.tutorial = { aimed: true, adjusted: true, thrown: true, swept: true };
  state.endsTotal = 4;
  state.end = 3;
  state.hammer = 'player';
  state.scores = { player: 3, ai: 2 };
  state.endScores = [{ player: 2, ai: 0 }, { player: 1, ai: 2 }];
  state.thrown = { player: 5, ai: 6 };
  state.turnTeam = 'player';
  state.time = 2.4;
  placeStone('player', SHEET.teeX - 0.15, -0.18, 2.1);   // counting
  placeStone('player', SHEET.teeX + 0.45, 0.5, 1.2);     // counting
  placeStone('ai', SHEET.teeX - 0.6, 0.95, 0.8);
  placeStone('ai', SHEET.teeX + 0.9, -0.75, 2.8);
  placeStone('player', SHEET.teeX - 0.95, -1.05, 0.4);
  placeStone('ai', SHEET.teeX - 3.1, 0.18, 0.4);         // guard
  placeStone('player', SHEET.teeX - 4.3, -0.6, 1.7);     // guard
  // A swept path into the house: brush trail the camera can see.
  for (let i = 0; i < 46; i++) {
    const t = i / 45;
    state.brushTrail.push({
      x: 25 + t * 9.2,
      y: -0.95 + t * 0.72 + Math.sin(t * 5.2) * 0.13,
      angle: 0.08, age: (1 - t) * 5,
    });
  }
  if (kind === 'cover' || kind === 'sweep') {
    state.mode = 'slide';
    const stone = placeStone('player', 34.55, -0.24, 1.1);
    stone.vx = 2.6; stone.vy = 0.12; stone.moving = true; stone.thrown = true;
    state.activeStoneId = stone.id;
    state.sweeping = 1;
    setMessage('Sweep! Hold SPACE — carry it to the centre.');
  } else if (kind === 'aim') {
    state.mode = 'aim';
    state.aim = { angle: 0.018, power: 0.55, spin: 1 };
    state.previewPoints = previewPath(state.stones, 'player', state.aim, 1);
    setMessage('Your stone — curve around the blue guard to the centre.');
  } else if (kind === 'score') {
    state.mode = 'endScore';
    state.end = 4;
    state.endScores.push({ player: 2, ai: 0 });
    state.scores = { player: 5, ai: 2 };
    state.hammer = 'ai'; // scoring team gives up the hammer
    setMessage('You score 2 and keep the pressure on.');
  } else {
    state.mode = 'title';
    setMessage('Pick a match length and difficulty, then take the ice.');
  }
}

// ---- Input.
function canvasPos(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) / rect.width * VIEW.w,
    y: (event.clientY - rect.top) / rect.height * VIEW.h,
  };
}

function handleButton(id) {
  sound.ensure(); sound.click();
  if (id === 'start') { state.demo = false; newMatch(); }
  else if (id === 'nextEnd') { state.demo = false; startEnd(); }
  else if (id === 'resume') { state.paused = false; state.help = false; }
  else if (id.startsWith('ends:')) state.endsTotal = Number(id.slice(5));
  else if (id.startsWith('diff:')) state.difficulty = Number(id.slice(5));
  else if (id.startsWith('spin:') && state.mode === 'aim') {
    state.aim.spin = Number(id.slice(5));
    state.tutorial.adjusted = true;
  }
}

canvas.addEventListener('pointermove', (event) => {
  const pos = canvasPos(event);
  state.mouse.x = pos.x; state.mouse.y = pos.y;
  if (state.mode === 'aim' && !state.paused) {
    if (state.mouse.dragging) {
      const pull = Math.max(0, state.mouse.dragX - pos.x) + Math.max(0, pos.y - state.mouse.dragY) * 0.7;
      state.aim.power = clamp(state.mouse.basePower + pull / 300, 0.05, 1);
      if (pull > 4) state.tutorial.adjusted = true;
    } else {
      const w = screenToWorld(pos.x, pos.y);
      if (w.x > SHEET.hackX + 2) {
        state.aim.angle = clamp(Math.atan2(w.y, w.x - SHEET.hackX), -0.085, 0.085);
        state.tutorial.aimed = true;
      }
    }
  }
});

canvas.addEventListener('pointerdown', (event) => {
  sound.ensure();
  const pos = canvasPos(event);
  const hit = [...state.buttons].reverse()
    .find((b) => pos.x >= b.x && pos.x <= b.x + b.w && pos.y >= b.y && pos.y <= b.y + b.h);
  if (hit) { handleButton(hit.id); return; }
  state.mouse.down = true;
  if (state.mode === 'aim' && !state.paused) {
    state.mouse.dragging = true;
    state.mouse.dragX = pos.x; state.mouse.dragY = pos.y;
    state.mouse.basePower = state.aim.power;
  }
  if (state.mode === 'slide') state.sweepHeld = true;
});

window.addEventListener('pointerup', () => {
  if (state.mouse.dragging && state.mode === 'aim' && !state.paused) {
    const pull = state.aim.power - state.mouse.basePower;
    if (pull > 0.015) throwStone();
    else setMessage('Drag farther back, then release to throw — or press SPACE.');
  }
  state.mouse.down = false;
  state.mouse.dragging = false;
  state.sweepHeld = false;
});

window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if (key === ' ') event.preventDefault();
  sound.ensure();
  if (key === 'm') { state.muted = !state.muted; sound.setMuted(state.muted); return; }
  if (key === 'p' || key === 'escape') { state.paused = !state.paused; state.help = false; return; }
  if (key === 'h') { state.help = !state.help; state.paused = false; return; }
  if (state.paused || state.help) {
    if (key === 'enter' || key === ' ') { state.paused = false; state.help = false; }
    return;
  }
  if (key === 'r' && state.mode !== 'title') { state.demo = false; newMatch(); return; }
  if (state.mode === 'title') {
    if (key === 'enter' || key === ' ') { state.demo = false; newMatch(); }
    if (key === '1') state.endsTotal = 2;
    if (key === '2') state.endsTotal = 4;
    if (key === '3') state.endsTotal = 8;
    return;
  }
  if ((state.mode === 'endScore' || state.mode === 'gameOver') && (key === 'enter' || key === ' ')) {
    state.demo = false;
    if (state.mode === 'gameOver') newMatch(); else startEnd();
    return;
  }
  if (state.mode === 'aim') {
    if (key === 'arrowup') state.aim.power = clamp(state.aim.power + 0.02, 0.05, 1);
    if (key === 'arrowdown') state.aim.power = clamp(state.aim.power - 0.02, 0.05, 1);
    if (key === 'arrowleft') state.aim.angle = clamp(state.aim.angle - 0.0022, -0.085, 0.085);
    if (key === 'arrowright') state.aim.angle = clamp(state.aim.angle + 0.0022, -0.085, 0.085);
    if (key === 'q') state.aim.spin = state.aim.spin <= -1 ? 0 : -1;
    if (key === 'e') state.aim.spin = state.aim.spin >= 1 ? 0 : 1;
    if (key.startsWith('arrow') || key === 'q' || key === 'e') {
      state.tutorial.aimed = true;
      state.tutorial.adjusted = true;
    }
    if (key === ' ' || key === 'enter') throwStone();
  }
  if (state.mode === 'slide' && key === ' ') state.sweepHeld = true;
});
window.addEventListener('keyup', (event) => {
  if (event.key === ' ') state.sweepHeld = false;
});

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = VIEW.w * dpr;
  canvas.height = VIEW.h * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

const shot = params.get('shot');
if (shot) setupDemo(shot);
else setMessage('Pick a match length and difficulty, then take the ice.');

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  drawGame(ctx, state);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
