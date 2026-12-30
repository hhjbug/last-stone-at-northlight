// Frostbyte's skip: tries draws, guards, freezes and take-outs by
// simulating each candidate shot and scoring the position it leaves.
import { SHEET, speedToPower } from './config.js';
import { simulateShot, countingStones, distToTee, inHouse, isGuard } from './physics.js';
import { clamp } from './rng.js';

function positionValue(stones, team) {
  const foe = team === 'player' ? 'ai' : 'player';
  const counting = countingStones(stones);
  let value = 0;
  if (counting.team === team) value += 2.2 + counting.count * 1.5;
  if (counting.team === foe) value -= 2.2 + counting.count * 1.5;
  for (const s of stones) {
    if (!s.active) continue;
    const d = distToTee(s);
    if (inHouse(s)) value += (s.team === team ? 1 : -1) * Math.max(0, 1.4 - d * 0.55);
    else if (isGuard(s)) value += (s.team === team ? 0.55 : -0.55);
    else if (s.x > SHEET.farHogX) value += (s.team === team ? 0.12 : -0.12);
  }
  return value;
}

function aimAt(tx, ty, speed, spin) {
  // Compensate roughly for curl so the stone bends onto the target.
  const dx = tx - SHEET.hackX;
  const bend = spin * 0.85;
  return {
    angle: Math.atan2(ty - bend - 0, dx),
    power: clamp(speedToPower(speed), 0.05, 1),
    spin,
  };
}

// Pick a shot for `team`. `stonesLeft` counts this team's remaining stones
// including this one; `hasHammer` says who throws last this end.
export function chooseAiShot(state, rng, errorScale) {
  const team = state.turnTeam;
  const foe = team === 'player' ? 'ai' : 'player';
  const stones = state.stones;
  const counting = countingStones(stones);
  const foeBest = stones.filter((s) => s.active && s.team === foe && inHouse(s))
    .sort((a, b) => distToTee(a) - distToTee(b))[0];
  const myBest = stones.filter((s) => s.active && s.team === team && inHouse(s))
    .sort((a, b) => distToTee(a) - distToTee(b))[0];

  const candidates = [];
  const drawSpeed = 6.15;
  // Draws to spots around the button, favouring the side away from trouble.
  for (const ty of [-0.9, -0.45, 0, 0.45, 0.9]) {
    for (const tx of [SHEET.teeX - 0.7, SHEET.teeX, SHEET.teeX + 0.7]) {
      for (const spin of [-1, 1]) {
        candidates.push({ kind: 'draw', aim: aimAt(tx, ty, drawSpeed + (tx - SHEET.teeX) * 0.16, spin) });
      }
    }
  }
  // Guards in front of the house, worth more when already counting.
  for (const ty of [-0.7, 0, 0.7]) {
    for (const spin of [-1, 1]) {
      candidates.push({ kind: 'guard', aim: aimAt(SHEET.teeX - 3.4, ty, 5.85, spin) });
    }
  }
  // Take-outs and freezes on the opponent's best stone.
  if (foeBest) {
    for (const spin of [-1, 0, 1]) {
      for (const speed of [6.9, 7.7, 8.5]) {
        candidates.push({ kind: 'takeout', aim: aimAt(foeBest.x, foeBest.y, speed, spin) });
      }
      candidates.push({ kind: 'freeze', aim: aimAt(foeBest.x - 0.42, foeBest.y, 6.05, spin) });
    }
  }
  // Peel a guard that is protecting the opponent's counting stone.
  const foeGuard = stones.filter((s) => s.active && s.team === foe && isGuard(s))
    .sort((a, b) => Math.abs(a.y) - Math.abs(b.y))[0];
  if (foeGuard && counting.team === foe) {
    for (const spin of [-1, 1]) {
      candidates.push({ kind: 'peel', aim: aimAt(foeGuard.x, foeGuard.y, 7.9, spin) });
    }
  }

  const base = positionValue(stones, team);
  let best = null;
  for (const c of candidates) {
    const result = simulateShot(stones, team, c.aim);
    let score = positionValue(result, team) - base;
    // Strategy nudges: with hammer, keep it clean early; without, build.
    if (c.kind === 'guard' && counting.team === team) score += 0.35;
    if (c.kind === 'takeout' && counting.team === foe) score += 0.3;
    if (state.stonesLeft <= 1 && counting.team !== team) score += c.kind === 'draw' ? 0.4 : 0;
    if (myBest && counting.team === team && c.kind === 'takeout') score -= 0.25;
    score += rng() * 0.08;
    if (!best || score > best.score) best = { ...c, score };
  }

  // Execution error, scaled by difficulty.
  const aim = { ...best.aim };
  aim.angle += (rng() * 2 - 1) * errorScale * 0.16;
  aim.power = clamp(aim.power + (rng() * 2 - 1) * errorScale * 0.55, 0.05, 1);
  return { aim, kind: best.kind };
}

export const SHOT_LABELS = {
  draw: 'draws to the house',
  guard: 'puts up a guard',
  takeout: 'goes for the take-out',
  freeze: 'freezes onto your stone',
  peel: 'peels the guard',
};
