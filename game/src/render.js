// Canvas rendering: the sheet from above, house-camera inset, HUD with
// end / hammer / score, aiming aids, brush trail and menu overlays.
import { SHEET, TEAMS, DIFFICULTIES, END_CHOICES } from './config.js';
import { makeRng, clamp } from './rng.js';
import { countingStones } from './physics.js';

export const VIEW = { w: 1280, h: 720 };
const SHEET_RECT = { x: 28, y: 86, w: 1224, h: 392 };
const WORLD = { x0: -1.2, x1: 41.8, y0: -3.05, y1: 3.05 };
const SX = SHEET_RECT.w / (WORLD.x1 - WORLD.x0);
const SY = SHEET_RECT.h / (WORLD.y1 - WORLD.y0);

export function worldToScreen(x, y) {
  return {
    x: SHEET_RECT.x + (x - WORLD.x0) * SX,
    y: SHEET_RECT.y + (y - WORLD.y0) * SY,
  };
}
export function screenToWorld(px, py) {
  return {
    x: WORLD.x0 + (px - SHEET_RECT.x) / SX,
    y: WORLD.y0 + (py - SHEET_RECT.y) / SY,
  };
}

// Deterministic pebbled-ice speckle, generated once from a fixed seed.
const PEBBLES = (() => {
  const rng = makeRng('northlight-pebble');
  const pts = [];
  for (let i = 0; i < 2600; i++) {
    pts.push({ x: rng() * 43 - 1.2, y: rng() * 6.1 - 3.05, r: 0.6 + rng() * 1.5, a: 0.05 + rng() * 0.16 });
  }
  return pts;
})();
const CROWD = (() => {
  const rng = makeRng('northlight-crowd');
  const pts = [];
  for (let i = 0; i < 420; i++) pts.push({ x: rng() * 1280, y: 60 + rng() * 20, r: 1.6 + rng() * 2.2, hue: rng() });
  return pts;
})();

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, size, color, align = 'left', weight = 700) {
  ctx.font = `${weight} ${size}px "Segoe UI", system-ui, sans-serif`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

function drawArena(ctx, state) {
  const g = ctx.createLinearGradient(0, 0, 0, VIEW.h);
  g.addColorStop(0, '#0b1526'); g.addColorStop(0.55, '#10233d'); g.addColorStop(1, '#0a1220');
  ctx.fillStyle = g; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  // Crowd band and banners behind the sheet.
  for (const p of CROWD) {
    ctx.fillStyle = `hsla(${200 + p.hue * 140}, 45%, ${38 + p.hue * 30}%, 0.5)`;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = 'rgba(16,42,72,0.92)';
  ctx.fillRect(0, 58, VIEW.w, 26);
  text(ctx, 'NORTHLIGHT CURLING CLUB', 40, 71, 15, '#9fd8ff', 'left', 800);
  text(ctx, 'LAST STONE AT NORTHLIGHT', 640, 71, 15, '#e8f4ff', 'center', 800);
  text(ctx, state.muted ? 'SOUND OFF (M)' : 'SOUND ON (M)', 1240, 71, 13, '#7fa6c9', 'right', 700);
}

function drawSheet(ctx) {
  const r = SHEET_RECT;
  // Boards and ice.
  ctx.fillStyle = '#5b3a22';
  roundRect(ctx, r.x - 10, r.y - 10, r.w + 20, r.h + 20, 18); ctx.fill();
  ctx.fillStyle = '#7a4e2c';
  roundRect(ctx, r.x - 6, r.y - 6, r.w + 12, r.h + 12, 14); ctx.fill();
  const ice = ctx.createLinearGradient(r.x, r.y, r.x, r.y + r.h);
  ice.addColorStop(0, '#dceefb'); ice.addColorStop(0.5, '#f4fbff'); ice.addColorStop(1, '#cfe6f7');
  ctx.fillStyle = ice;
  roundRect(ctx, r.x, r.y, r.w, r.h, 10); ctx.fill();
  ctx.save();
  roundRect(ctx, r.x, r.y, r.w, r.h, 10); ctx.clip();
  for (const p of PEBBLES) {
    const s = worldToScreen(p.x, p.y);
    ctx.fillStyle = `rgba(120,170,215,${p.a})`;
    ctx.beginPath(); ctx.arc(s.x, s.y, p.r, 0, Math.PI * 2); ctx.fill();
  }
  // Faint skate scratches.
  ctx.strokeStyle = 'rgba(150,190,225,0.25)'; ctx.lineWidth = 1;
  for (let i = 0; i < 26; i++) {
    const y = r.y + 24 + i * 14.5;
    ctx.beginPath();
    ctx.moveTo(r.x + 30 + (i % 5) * 90, y);
    ctx.bezierCurveTo(r.x + 420, y + 8, r.x + 820, y - 8, r.x + r.w - 40, y + 4);
    ctx.stroke();
  }
  const line = (x, color, width, dash = []) => {
    const a = worldToScreen(x, -SHEET.halfWidth), b = worldToScreen(x, SHEET.halfWidth);
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.setLineDash(dash);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    ctx.setLineDash([]);
  };
  // Side lines and centre line.
  const top = worldToScreen(0, -SHEET.halfWidth), bot = worldToScreen(0, SHEET.halfWidth);
  ctx.strokeStyle = '#31597e'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(r.x, top.y); ctx.lineTo(r.x + r.w, top.y); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(r.x, bot.y); ctx.lineTo(r.x + r.w, bot.y); ctx.stroke();
  const c0 = worldToScreen(-1, 0), c1 = worldToScreen(41.5, 0);
  ctx.strokeStyle = 'rgba(49,89,126,0.55)'; ctx.lineWidth = 2; ctx.setLineDash([10, 8]);
  ctx.beginPath(); ctx.moveTo(c0.x, c0.y); ctx.lineTo(c1.x, c1.y); ctx.stroke(); ctx.setLineDash([]);
  line(SHEET.nearHogX, '#d64550', 5);
  line(SHEET.farHogX, '#d64550', 5);
  line(SHEET.teeX, 'rgba(49,89,126,0.8)', 3);
  line(SHEET.backX, 'rgba(49,89,126,0.8)', 3);
  text(ctx, 'HOG LINE', worldToScreen(SHEET.farHogX, 0).x, top.y - 12, 12, '#b02a33', 'center', 800);
  // The house: blue, white, red rings and the button (compressed with sheet).
  const tee = worldToScreen(SHEET.teeX, 0);
  const ringColors = ['#2f6fd0', '#ffffff', '#d64550', '#ffffff'];
  SHEET.houseRadii.forEach((radius, i) => {
    ctx.fillStyle = ringColors[i];
    ctx.beginPath();
    ctx.ellipse(tee.x, tee.y, radius * SX, radius * SY, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(30,60,95,0.35)'; ctx.lineWidth = 1.5; ctx.stroke();
  });
  ctx.fillStyle = '#173a5e';
  ctx.beginPath(); ctx.arc(tee.x, tee.y, 4, 0, Math.PI * 2); ctx.fill();
  // Hack.
  const hack = worldToScreen(SHEET.hackX, 0);
  ctx.fillStyle = '#243447';
  roundRect(ctx, hack.x - 16, hack.y - 22, 10, 44, 4); ctx.fill();
  ctx.fillStyle = '#3d5a78';
  roundRect(ctx, hack.x - 16, hack.y - 22, 10, 10, 4); ctx.fill();
  roundRect(ctx, hack.x - 16, hack.y + 12, 10, 10, 4); ctx.fill();
  text(ctx, 'HACK', hack.x, hack.y + 42, 11, '#31597e', 'center', 800);
  // Painted club mark at centre ice and the waiting stones along the boards.
  ctx.save();
  ctx.globalAlpha = 0.13;
  text(ctx, 'NORTHLIGHT', worldToScreen(19.5, 0).x, worldToScreen(19.5, 0).y, 44, '#2f6fd0', 'center', 900);
  ctx.restore();
  for (let i = 0; i < 8; i++) {
    for (const [teamId, yy] of [['player', -2.72], ['ai', 2.72]]) {
      const wp = worldToScreen(4.2 + i * 0.85, yy);
      ctx.fillStyle = '#d7e1ea';
      ctx.beginPath(); ctx.ellipse(wp.x, wp.y, 9, 10, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#7e8fa0'; ctx.lineWidth = 1.2; ctx.stroke();
      ctx.strokeStyle = TEAMS[teamId].handle; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(wp.x - 5, wp.y); ctx.lineTo(wp.x + 5, wp.y); ctx.stroke();
    }
  }
  ctx.restore();
}

function drawBrushTrail(ctx, state) {
  for (const p of state.brushTrail) {
    const s = worldToScreen(p.x, p.y);
    const alpha = clamp(0.5 * (1 - p.age / 14), 0, 0.5);
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(p.angle);
    ctx.fillStyle = `rgba(255,255,255,${alpha})`;
    ctx.beginPath(); ctx.ellipse(0, 0, 19, 8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = `rgba(140,190,230,${alpha + 0.08})`;
    ctx.lineWidth = 1;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath(); ctx.moveTo(-14, i * 2.6); ctx.lineTo(14, i * 2.6); ctx.stroke();
    }
    ctx.restore();
  }
}

function drawStone(ctx, stone, scale = 1, counting = false) {
  const s = worldToScreen(stone.x, stone.y);
  const rx = 12.5 * scale, ry = 14.5 * scale;
  const team = TEAMS[stone.team];
  ctx.fillStyle = 'rgba(20,45,75,0.28)';
  ctx.beginPath(); ctx.ellipse(s.x + 3, s.y + 5, rx, ry * 0.82, 0, 0, Math.PI * 2); ctx.fill();
  const g = ctx.createRadialGradient(s.x - 4, s.y - 5, 2, s.x, s.y, rx + 4);
  g.addColorStop(0, '#fdfefe'); g.addColorStop(0.55, '#c9d4dd'); g.addColorStop(1, '#7e8fa0');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.ellipse(s.x, s.y, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#54687c'; ctx.lineWidth = 1.6; ctx.stroke();
  // Granite speckle and the running band.
  ctx.strokeStyle = 'rgba(90,110,130,0.55)'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.ellipse(s.x, s.y, rx * 0.78, ry * 0.78, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = 'rgba(70,90,110,0.5)';
  for (let i = 0; i < 7; i++) {
    const a = stone.angle + i * 0.9;
    ctx.beginPath();
    ctx.arc(s.x + Math.cos(a) * rx * 0.55, s.y + Math.sin(a) * ry * 0.55, 1.1, 0, Math.PI * 2);
    ctx.fill();
  }
  // Coloured handle, rotating with the stone.
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(stone.angle);
  ctx.strokeStyle = team.handleDark; ctx.lineWidth = 5 * scale; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-rx * 0.55, 0); ctx.lineTo(rx * 0.55, 0); ctx.stroke();
  ctx.strokeStyle = team.handle; ctx.lineWidth = 3.4 * scale;
  ctx.beginPath(); ctx.moveTo(-rx * 0.55, -1); ctx.lineTo(rx * 0.55, -1); ctx.stroke();
  ctx.fillStyle = team.handle;
  ctx.beginPath(); ctx.arc(0, 0, 3.4 * scale, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  if (counting) {
    ctx.strokeStyle = '#ffb703'; ctx.lineWidth = 3;
    ctx.setLineDash([5, 4]);
    ctx.beginPath(); ctx.ellipse(s.x, s.y, rx + 5, ry + 5, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
  }
}

function drawBrush(ctx, state) {
  const stone = state.stones.find((s) => s.id === state.activeStoneId);
  if (!stone || state.sweeping <= 0.03) return;
  const speed = Math.hypot(stone.vx, stone.vy) || 1;
  const ux = stone.vx / speed, uy = stone.vy / speed;
  const wobble = Math.sin(state.time * 17) * 0.16;
  const bx = stone.x + ux * 0.55 - uy * wobble;
  const by = stone.y + uy * 0.55 + ux * wobble;
  const s = worldToScreen(bx, by);
  const angle = Math.atan2(uy * SY, ux * SX);
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(angle);
  // Brush head and two handles trailing back toward the sweepers.
  ctx.fillStyle = '#ffb703';
  roundRect(ctx, -6, -26, 13, 52, 5); ctx.fill();
  ctx.fillStyle = '#e07b00';
  for (let i = -3; i <= 3; i++) ctx.fillRect(-6, i * 7 - 1.5, 13, 3);
  ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(0, -18); ctx.lineTo(-58, -42); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, 18); ctx.lineTo(-58, 42); ctx.stroke();
  ctx.restore();
  // Ice spray.
  for (const p of state.particles) {
    const ps = worldToScreen(p.x, p.y);
    ctx.fillStyle = `rgba(255,255,255,${clamp(p.life, 0, 0.85)})`;
    ctx.beginPath(); ctx.arc(ps.x, ps.y, p.r, 0, Math.PI * 2); ctx.fill();
  }
}

function drawPreview(ctx, state) {
  if (!state.previewPoints || state.previewPoints.length < 2) return;
  const pts = state.previewPoints;
  pts.forEach((p, i) => {
    if (i === 0) return;
    const s = worldToScreen(p.x, p.y);
    const t = i / pts.length;
    ctx.fillStyle = `rgba(255,183,3,${0.95 - t * 0.55})`;
    ctx.beginPath(); ctx.arc(s.x, s.y, 4.6 - t * 2.2, 0, Math.PI * 2); ctx.fill();
  });
  const end = worldToScreen(pts[pts.length - 1].x, pts[pts.length - 1].y);
  ctx.strokeStyle = '#ffb703'; ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.arc(end.x, end.y, 13, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(end.x - 18, end.y); ctx.lineTo(end.x - 7, end.y);
  ctx.moveTo(end.x + 7, end.y); ctx.lineTo(end.x + 18, end.y);
  ctx.moveTo(end.x, end.y - 18); ctx.lineTo(end.x, end.y - 7);
  ctx.moveTo(end.x, end.y + 7); ctx.lineTo(end.x, end.y + 18);
  ctx.stroke();
}

function drawHammerBadge(ctx, x, y, label) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.5);
  ctx.fillStyle = '#c98a3d';
  ctx.fillRect(-2.5, -2, 5, 17);
  ctx.fillStyle = '#d9dee6';
  roundRect(ctx, -10, -11, 20, 10, 3); ctx.fill();
  ctx.restore();
  text(ctx, label, x + 16, y + 1, 12, '#ffd166', 'left', 800);
}

function drawHud(ctx, state) {
  ctx.fillStyle = 'rgba(7,17,32,0.96)';
  ctx.fillRect(0, 0, VIEW.w, 58);
  ctx.fillStyle = '#ffb703'; ctx.fillRect(0, 58, VIEW.w, 3);
  text(ctx, 'LAST STONE', 28, 29, 21, '#ffffff', 'left', 900);
  text(ctx, 'at Northlight', 176, 31, 14, '#9fd8ff', 'left', 700);

  const box = (x, teamId, alignRight) => {
    const team = TEAMS[teamId];
    ctx.fillStyle = state.turnTeam === teamId && state.mode !== 'title' ? 'rgba(255,183,3,0.18)' : 'rgba(255,255,255,0.06)';
    roundRect(ctx, x, 8, 252, 42, 9); ctx.fill();
    ctx.strokeStyle = team.handle; ctx.lineWidth = 2.4; ctx.stroke();
    ctx.fillStyle = team.handle;
    ctx.beginPath(); ctx.arc(x + 24, 29, 11, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x + 24, 29, 4.5, 0, Math.PI * 2); ctx.fill();
    text(ctx, team.name.toUpperCase(), x + 44, 22, 15, '#ffffff', 'left', 800);
    text(ctx, String(state.scores[teamId]), x + 226, 29, 30, '#ffffff', 'right', 900);
    if (state.hammer === teamId) drawHammerBadge(ctx, x + 50, 40, 'HAMMER');
    // Stones remaining pips.
    const remaining = 8 - state.thrown[teamId];
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i < remaining ? team.ring : 'rgba(255,255,255,0.16)';
      ctx.beginPath(); ctx.arc(x + 142 + i * 10, 41, 3.4, 0, Math.PI * 2); ctx.fill();
    }
    void alignRight;
  };
  box(330, 'player');
  box(700, 'ai');
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  roundRect(ctx, 976, 8, 132, 42, 9); ctx.fill();
  text(ctx, `END ${Math.min(state.end, state.endsTotal)} / ${state.endsTotal}`, 1042, 29, 19, '#ffd166', 'center', 900);
  const counting = countingStones(state.stones);
  const countText = counting.team
    ? `${TEAMS[counting.team].short} COUNTING ${counting.count}`
    : 'HOUSE EMPTY';
  text(ctx, countText, 1252, 29, 15, counting.team ? '#ffd166' : '#7fa6c9', 'right', 800);
}

function drawHouseCam(ctx, state) {
  const cx = 1142, cy = 600, R = 92;
  ctx.fillStyle = 'rgba(7,17,32,0.94)';
  roundRect(ctx, cx - R - 14, cy - R - 30, (R + 14) * 2, (R + 14) * 2 + 18, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(159,216,255,0.5)'; ctx.lineWidth = 1.6; ctx.stroke();
  text(ctx, 'HOUSE CAM', cx, cy - R - 15, 13, '#9fd8ff', 'center', 800);
  const scale = R / 2.05;
  const ringColors = ['#2f6fd0', '#ffffff', '#d64550', '#ffffff'];
  SHEET.houseRadii.forEach((radius, i) => {
    ctx.fillStyle = ringColors[i];
    ctx.beginPath(); ctx.arc(cx, cy, radius * scale, 0, Math.PI * 2); ctx.fill();
  });
  ctx.strokeStyle = 'rgba(49,89,126,0.7)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(cx - R, cy); ctx.lineTo(cx + R, cy); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx, cy - R); ctx.lineTo(cx, cy + R); ctx.stroke();
  const counting = countingStones(state.stones);
  const countingIds = new Set(counting.stones.map((s) => s.id));
  for (const s of state.stones) {
    if (!s.active) continue;
    const dx = (s.x - SHEET.teeX) * scale, dy = s.y * scale;
    if (Math.hypot(dx, dy) > R + 14) continue;
    const team = TEAMS[s.team];
    ctx.fillStyle = 'rgba(20,45,75,0.3)';
    ctx.beginPath(); ctx.arc(cx + dx + 2, cy + dy + 3, 10, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e8eef4';
    ctx.beginPath(); ctx.arc(cx + dx, cy + dy, 10, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = countingIds.has(s.id) ? '#ffb703' : '#54687c';
    ctx.lineWidth = countingIds.has(s.id) ? 3 : 1.4; ctx.stroke();
    ctx.save();
    ctx.translate(cx + dx, cy + dy); ctx.rotate(s.angle);
    ctx.strokeStyle = team.handle; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(6, 0); ctx.stroke();
    ctx.restore();
  }
}

function drawBottomPanel(ctx, state) {
  ctx.fillStyle = 'rgba(7,17,32,0.94)';
  roundRect(ctx, 28, 492, 972, 214, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(159,216,255,0.35)'; ctx.lineWidth = 1.4; ctx.stroke();

  const firstShot = state.tutorial && !state.tutorial.thrown;
  const aimInstruction = state.mouse.dragging
    ? `Release to throw at ${Math.round(state.aim.power * 100)}% power — drag farther for more.`
    : firstShot && !state.tutorial.aimed
      ? 'Your first stone: move the mouse — the dotted line shows where it will go.'
      : firstShot && !state.tutorial.adjusted
        ? 'Now set power with ↑↓ and bend with Q/E, then drag back & release to throw.'
        : firstShot
          ? 'Ready: drag back & release to throw, or press SPACE.'
          : 'Mouse aims  ·  drag back & release (or SPACE) to throw  ·  ↑↓ power  ·  Q/E bend';
  const instruction = {
    title: 'Goal: finish each end with red stones closest to the centre.',
    aim: aimInstruction,
    slide: state.turnTeam === 'player'
      ? state.tutorial && !state.tutorial.swept
        ? 'Your stone is sliding: hold SPACE or the mouse NOW to sweep it farther.'
        : 'SWEEP! Hold SPACE or mouse — sweeping carries the stone farther and straightens its bend'
      : 'Frostbyte threw — watch where the blue stone stops.',
    aiAim: 'Frostbyte is choosing a shot — your turn is next.',
    endScore: 'End complete — only the team closest to the centre scored.',
    gameOver: 'Match complete.',
  }[state.mode] || '';
  text(ctx, instruction, 52, 522, instruction.length > 88 ? 17.5 : 19, '#e8f4ff', 'left', 700);
  if (state.message) text(ctx, state.message, 52, 552, 17, '#ffd166', 'left', 700);

  // Power / sweep meter with shot-weight zones.
  const mx = 52, my = 596, mw = 620, mh = 26;
  const zones = [
    [0, 0.44, '#3d7ea6', 'SHORT'], [0.44, 0.62, '#37b24d', 'TO HOUSE'],
    [0.62, 0.82, '#f08c00', 'HIT'], [0.82, 1, '#e5484d', 'HARD HIT'],
  ];
  for (const [a, b, color, label] of zones) {
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.32;
    ctx.fillRect(mx + a * mw, my, (b - a) * mw, mh);
    ctx.globalAlpha = 1;
    text(ctx, label, mx + ((a + b) / 2) * mw, my + mh + 17, 12, '#9fd8ff', 'center', 800);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 1.4;
  ctx.strokeRect(mx, my, mw, mh);
  const fill = state.mode === 'slide' ? state.sweeping : state.aim.power;
  const grad = ctx.createLinearGradient(mx, 0, mx + mw, 0);
  grad.addColorStop(0, '#4dabf7'); grad.addColorStop(0.55, '#37b24d');
  grad.addColorStop(0.8, '#f08c00'); grad.addColorStop(1, '#e5484d');
  ctx.fillStyle = grad;
  ctx.fillRect(mx, my, clamp(fill, 0, 1) * mw, mh);
  text(ctx, state.mode === 'slide' ? 'SWEEPING' : 'POWER — HOW FAR', mx, my - 16, 13, '#9fd8ff', 'left', 800);
  text(ctx, `${Math.round(clamp(fill, 0, 1) * 100)}%`, mx + mw, my - 16, 15, '#ffffff', 'right', 800);

  // Curl selector.
  const cx = 806, cy = 609;
  text(ctx, 'BEND', cx, my - 16, 13, '#9fd8ff', 'center', 800);
  for (const [spin, label] of [[-1, 'BEND ↑'], [0, 'STRAIGHT'], [1, 'BEND ↓']]) {
    const bx = cx + spin * 82;
    const active = state.aim.spin === spin;
    ctx.fillStyle = active ? '#ffb703' : 'rgba(255,255,255,0.08)';
    roundRect(ctx, bx - 38, cy - 17, 76, 34, 8); ctx.fill();
    text(ctx, label, bx, cy + 1, 13, active ? '#14213d' : '#cfe6f7', 'center', 800);
    state.buttons.push({ id: `spin:${spin}`, x: bx - 38, y: cy - 17, w: 76, h: 34 });
  }
  text(ctx, 'P pause · H help · M sound · R restart', 52, 682, 14, '#7fa6c9', 'left', 600);
  const turn = state.mode === 'aim' ? 'YOUR STONE'
    : state.mode === 'aiAim' || (state.mode === 'slide' && state.turnTeam === 'ai') ? 'FROSTBYTE STONE'
      : state.mode === 'slide' ? 'STONE AWAY!' : '';
  if (turn) text(ctx, turn, 976, 682, 16, '#ffd166', 'right', 900);
}

function button(ctx, state, id, x, y, w, h, label, active = false, size = 17) {
  ctx.fillStyle = active ? '#ffb703' : 'rgba(255,255,255,0.10)';
  roundRect(ctx, x, y, w, h, 10); ctx.fill();
  ctx.strokeStyle = active ? '#ffd166' : 'rgba(159,216,255,0.55)';
  ctx.lineWidth = 1.6; ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + 1, size, active ? '#14213d' : '#e8f4ff', 'center', 800);
  state.buttons.push({ id, x, y, w, h });
}

function drawTitle(ctx, state) {
  ctx.fillStyle = 'rgba(5,12,24,0.78)';
  ctx.fillRect(0, 61, VIEW.w, VIEW.h - 61);
  ctx.fillStyle = 'rgba(8,22,40,0.96)';
  roundRect(ctx, 64, 104, 690, 566, 20); ctx.fill();
  ctx.strokeStyle = '#ffb703'; ctx.lineWidth = 2.4; ctx.stroke();
  text(ctx, 'LAST STONE', 104, 162, 54, '#ffffff', 'left', 900);
  text(ctx, 'at Northlight', 106, 204, 26, '#9fd8ff', 'left', 700);
  text(ctx, 'You are red. Finish each end with red stones closest', 106, 244, 17, '#cfe6f7', 'left', 600);
  text(ctx, 'to the centre to score. Hammer means throwing last.', 106, 268, 17, '#cfe6f7', 'left', 600);

  text(ctx, 'MATCH LENGTH', 106, 312, 14, '#9fd8ff', 'left', 800);
  END_CHOICES.forEach((n, i) => {
    button(ctx, state, `ends:${n}`, 106 + i * 118, 330, 104, 44, `${n} ENDS`, state.endsTotal === n);
  });
  text(ctx, 'DIFFICULTY', 106, 404, 14, '#9fd8ff', 'left', 800);
  DIFFICULTIES.forEach((d, i) => {
    button(ctx, state, `diff:${i}`, 106 + i * 150, 422, 136, 44, d.name.toUpperCase(), state.difficulty === i);
  });
  text(ctx, DIFFICULTIES[state.difficulty].blurb, 106, 486, 15, '#7fa6c9', 'left', 600);

  button(ctx, state, 'start', 106, 512, 300, 58, '▶  TAKE THE ICE', true, 21);
  text(ctx, 'HOW TO PLAY', 456, 512, 14, '#9fd8ff', 'left', 800);
  const help = [
    '1  Move mouse — dotted line is the path',
    '2  ↑↓ power · Q/E bend the stone',
    '3  Drag back & release, or SPACE, to throw',
    '4  Hold SPACE / mouse to sweep it farther',
  ];
  help.forEach((line, i) => text(ctx, line, 456, 538 + i * 24, 13.5, '#cfe6f7', 'left', 600));
  text(ctx, 'You throw red handles. Frostbyte throws blue.', 106, 614, 15, '#ffd166', 'left', 700);
}

function drawScoreTable(ctx, state, x, y) {
  const rows = state.endScores;
  text(ctx, 'END', x, y, 13, '#9fd8ff', 'left', 800);
  rows.forEach((_, i) => text(ctx, String(i + 1), x + 74 + i * 42, y, 14, '#cfe6f7', 'center', 700));
  text(ctx, 'TOTAL', x + 74 + rows.length * 42 + 16, y, 13, '#ffd166', 'left', 800);
  for (const [row, teamId] of [[0, 'player'], [1, 'ai']]) {
    const yy = y + 30 + row * 30;
    ctx.fillStyle = TEAMS[teamId].handle;
    ctx.beginPath(); ctx.arc(x + 8, yy, 7, 0, Math.PI * 2); ctx.fill();
    text(ctx, TEAMS[teamId].short, x + 22, yy, 14, '#ffffff', 'left', 800);
    rows.forEach((r, i) => text(ctx, String(r[teamId]), x + 74 + i * 42, yy, 16, '#e8f4ff', 'center', 700));
    text(ctx, String(state.scores[teamId]), x + 74 + rows.length * 42 + 34, yy, 18, '#ffd166', 'center', 900);
  }
}

function drawEndOverlay(ctx, state) {
  ctx.fillStyle = 'rgba(5,12,24,0.72)';
  ctx.fillRect(0, 61, VIEW.w, VIEW.h - 61);
  ctx.fillStyle = 'rgba(8,22,40,0.97)';
  roundRect(ctx, 330, 150, 620, 400, 20); ctx.fill();
  ctx.strokeStyle = '#ffb703'; ctx.lineWidth = 2.4; ctx.stroke();
  const last = state.endScores[state.endScores.length - 1] || { player: 0, ai: 0 };
  const title = state.mode === 'gameOver'
    ? (state.scores.player > state.scores.ai ? 'YOU WIN THE MATCH!'
      : state.scores.ai > state.scores.player ? 'FROSTBYTE TAKES IT' : 'A DEAD HEAT')
    : last.player > 0 ? `YOU SCORE ${last.player}`
      : last.ai > 0 ? `FROSTBYTE SCORES ${last.ai}` : 'BLANK END';
  text(ctx, title, 640, 214, 40, '#ffffff', 'center', 900);
  const sub = state.mode === 'gameOver'
    ? `Final score ${state.scores.player} – ${state.scores.ai}`
    : `After end ${state.endScores.length}:  You ${state.scores.player} – ${state.scores.ai} Frostbyte · ${TEAMS[state.hammer].name} has hammer`;
  text(ctx, sub, 640, 258, 18, '#9fd8ff', 'center', 700);
  drawScoreTable(ctx, state, 640 - (90 + state.endScores.length * 42) / 2, 316);
  if (state.mode === 'gameOver') {
    button(ctx, state, 'start', 490, 452, 300, 56, 'PLAY AGAIN', true, 20);
  } else {
    button(ctx, state, 'nextEnd', 490, 452, 300, 56, `START END ${state.end}`, true, 20);
  }
}

function drawPauseHelp(ctx, state) {
  ctx.fillStyle = 'rgba(5,12,24,0.72)';
  ctx.fillRect(0, 61, VIEW.w, VIEW.h - 61);
  ctx.fillStyle = 'rgba(8,22,40,0.97)';
  roundRect(ctx, 340, 130, 600, 460, 20); ctx.fill();
  ctx.strokeStyle = '#9fd8ff'; ctx.lineWidth = 2; ctx.stroke();
  text(ctx, state.help ? 'HOW TO PLAY' : 'PAUSED', 640, 182, 36, '#ffffff', 'center', 900);
  const lines = [
    'Goal: finish the end with red stones closest',
    'to the centre. Only that team scores.',
    '',
    '1  Move the mouse — the dotted line is the path.',
    '2  ↑↓ sets power; Q/E bends the stone.',
    '3  Drag back and release, or press SPACE, to throw.',
    '4  While it slides, hold SPACE or mouse to sweep:',
    '    sweeping carries it farther and straightens it.',
    '',
    'The power bar reads SHORT · TO HOUSE · HIT · HARD HIT.',
    'Hammer means throwing the last stone of the end.',
    'A stone stopping before the hog line is removed.',
  ];
  lines.forEach((line, i) => text(ctx, line, 640, 232 + i * 26, 17, '#cfe6f7', 'center', 600));
  button(ctx, state, 'resume', 490, 512, 300, 52, 'RESUME', true, 19);
}

export function drawGame(ctx, state) {
  state.buttons = [];
  drawArena(ctx, state);
  drawSheet(ctx);
  drawBrushTrail(ctx, state);
  if (state.mode === 'aim' || state.mode === 'aiAim') drawPreview(ctx, state);
  const counting = countingStones(state.stones);
  const countingIds = new Set(counting.stones.map((s) => s.id));
  const sorted = [...state.stones].filter((s) => s.active).sort((a, b) => a.y - b.y);
  for (const s of sorted) drawStone(ctx, s, 1, countingIds.has(s.id));
  drawBrush(ctx, state);
  for (const f of state.floaters) {
    const s = worldToScreen(f.x, f.y);
    text(ctx, f.text, s.x, s.y - f.age * 26, 17, f.color, 'center', 900);
  }
  drawHud(ctx, state);
  drawBottomPanel(ctx, state);
  drawHouseCam(ctx, state);
  if (state.mode === 'title') drawTitle(ctx, state);
  if (state.mode === 'endScore' || state.mode === 'gameOver') drawEndOverlay(ctx, state);
  if (state.paused || state.help) drawPauseHelp(ctx, state);
}
