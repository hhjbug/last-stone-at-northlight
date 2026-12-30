// Stone physics: sliding friction, curl from handle spin, sweeping, and
// elastic stone-on-stone collisions. Pure functions over plain stone
// objects so the AI can simulate candidate shots on clones.
import { SHEET, powerToSpeed } from './config.js';
import { clamp } from './rng.js';

const BASE_FRICTION = 0.55;      // m/s^2 of deceleration on clean ice
const SWEEP_FRICTION = 0.86;     // sweeping multiplies friction by this
const SWEEP_CURL = 0.40;         // ... and mostly straightens the curl
const RESTITUTION = 0.94;
const STOP_SPEED = 0.035;

let nextId = 1;
export function createStone(team, x, y) {
  return {
    id: nextId++, team, x, y, vx: 0, vy: 0,
    angle: 0, spin: 0, active: true, moving: false,
    hitStone: false, thrown: false, trail: [],
  };
}

export function cloneStones(stones) {
  return stones.map((s) => ({ ...s, trail: [] }));
}

export function launch(stone, aim) {
  const speed = powerToSpeed(clamp(aim.power, 0, 1));
  stone.x = SHEET.hackX; stone.y = 0;
  stone.vx = Math.cos(aim.angle) * speed;
  stone.vy = Math.sin(aim.angle) * speed;
  stone.spin = aim.spin;
  stone.moving = true; stone.thrown = true; stone.hitStone = false;
  stone.trail = [];
  return stone;
}

export function speedOf(s) { return Math.hypot(s.vx, s.vy); }
export function anyMoving(stones) { return stones.some((s) => s.active && s.moving); }
export function distToTee(s) { return Math.hypot(s.x - SHEET.teeX, s.y); }
export function inHouse(s) { return s.active && distToTee(s) <= SHEET.houseRadii[0] + SHEET.stoneRadius; }
export function isGuard(s) {
  return s.active && s.x > SHEET.farHogX && s.x < SHEET.teeX - SHEET.houseRadii[0]
    && Math.abs(s.y) < SHEET.halfWidth;
}
export function outOfPlay(s) {
  const r = SHEET.stoneRadius;
  return s.x - r > SHEET.backX || Math.abs(s.y) - r > SHEET.halfWidth || s.x + r < 0;
}

// Advance every stone by dt seconds. `sweep` is {id, power} for the stone
// being swept (power 0..1) or null. Returns collision events for sound.
export function stepStones(stones, dt, sweep) {
  const events = [];
  const sub = Math.max(1, Math.ceil(dt / 0.008));
  const h = dt / sub;
  for (let k = 0; k < sub; k++) {
    for (const s of stones) {
      if (!s.active || !s.moving) continue;
      const speed = speedOf(s);
      if (speed <= STOP_SPEED) { s.vx = 0; s.vy = 0; s.moving = false; continue; }
      const swept = sweep && sweep.id === s.id ? clamp(sweep.power, 0, 1) : 0;
      const friction = BASE_FRICTION * (1 - swept * (1 - SWEEP_FRICTION));
      // Curl: lateral acceleration perpendicular to travel, growing as the
      // stone slows, in the direction of the handle spin.
      const curlGain = clamp(2.1 - speed / 3.2, 0.35, 1.7);
      const curl = s.spin * 0.021 * curlGain * (1 - swept * (1 - SWEEP_CURL));
      const ux = s.vx / speed, uy = s.vy / speed;
      s.vx += (-ux * friction - uy * curl) * h;
      s.vy += (-uy * friction + ux * curl) * h;
      s.x += s.vx * h;
      s.y += s.vy * h;
      s.angle += s.spin * h * (0.6 + speed * 0.12);
      if (speedOf(s) <= STOP_SPEED) { s.vx = 0; s.vy = 0; s.moving = false; }
    }
    // Collisions: equal masses, exchange the normal velocity component.
    for (let i = 0; i < stones.length; i++) {
      const a = stones[i];
      if (!a.active) continue;
      for (let j = i + 1; j < stones.length; j++) {
        const b = stones[j];
        if (!b.active) continue;
        const dx = b.x - a.x, dy = b.y - a.y;
        const min = SHEET.stoneRadius * 2;
        const d2 = dx * dx + dy * dy;
        if (d2 >= min * min || d2 === 0) continue;
        const d = Math.sqrt(d2), nx = dx / d, ny = dy / d;
        const push = (min - d) / 2;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
        const rvn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (rvn < 0) {
          const impulse = -(1 + RESTITUTION) * rvn / 2;
          a.vx -= impulse * nx; a.vy -= impulse * ny;
          b.vx += impulse * nx; b.vy += impulse * ny;
          // A little spin transfers through the contact.
          const spinKick = clamp(((a.vx - b.vx) * -ny + (a.vy - b.vy) * nx) * 0.35, -1, 1);
          a.spin = clamp(a.spin + spinKick * 0.4, -1.4, 1.4);
          b.spin = clamp(b.spin - spinKick * 0.4, -1.4, 1.4);
          if (a.thrown) a.hitStone = true;
          if (b.thrown) b.hitStone = true;
          events.push({ type: 'hit', x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, strength: clamp(-rvn / 5, 0.1, 1) });
        }
        a.moving = speedOf(a) > STOP_SPEED;
        b.moving = speedOf(b) > STOP_SPEED;
      }
    }
  }
  return events;
}

// Simulate one shot to rest on a clone; returns the resulting stones.
export function simulateShot(stones, team, aim) {
  const sim = cloneStones(stones.filter((s) => s.active));
  const stone = createStone(team, SHEET.hackX, 0);
  sim.push(stone);
  launch(stone, aim);
  for (let t = 0; t < 40 && anyMoving(sim); t += 0.05) {
    stepStones(sim, 0.05, null);
    for (const s of sim) if (s.active && outOfPlay(s)) { s.active = false; s.moving = false; }
  }
  // Hog-line rule: a thrown stone that stops short without touching
  // another stone is removed.
  if (stone.active && !stone.hitStone && stone.x + SHEET.stoneRadius < SHEET.farHogX) {
    stone.active = false;
  }
  return sim;
}

// Dotted trajectory preview for the aiming stone (stops at first contact).
export function previewPath(stones, team, aim, fraction) {
  const sim = cloneStones(stones.filter((s) => s.active));
  const stone = createStone(team, SHEET.hackX, 0);
  sim.push(stone);
  launch(stone, aim);
  const points = [{ x: stone.x, y: stone.y }];
  const totalSteps = Math.floor(340 * fraction);
  for (let i = 0; i < totalSteps && stone.moving; i++) {
    stepStones(sim, 0.05, null);
    if (i % 4 === 0) points.push({ x: stone.x, y: stone.y });
    if (stone.hitStone) break;
  }
  points.push({ x: stone.x, y: stone.y });
  return points;
}

// Who is counting right now, and for how many.
export function countingStones(stones) {
  const inPlay = stones.filter(inHouse).sort((a, b) => distToTee(a) - distToTee(b));
  if (!inPlay.length) return { team: null, count: 0, stones: [] };
  const team = inPlay[0].team;
  const counting = [];
  for (const s of inPlay) {
    if (s.team !== team) break;
    counting.push(s);
  }
  return { team, count: counting.length, stones: counting };
}
