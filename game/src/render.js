// Everything the eye sees: the city skyline and its lit windows, the roof
// garden with its beds and crops, the gardener, the night pests, the rain,
// and the HUD — day clock, health/hunger/thirst bars, satchel and prompts.
// One function per layer; draw(state, screen, ui) paints a whole frame.
import {
  CROP, DAYS_TO_WIN, DAY_SECONDS, FIELD, FONT, NIGHT_SECONDS, PALETTE, ROOF, TILE,
} from './config.js';
import { BUILD_KEYS } from './craft.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

const CROP_LABEL = ['seed', 'sprout', 'leafy', 'ripe'];

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  function fit() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = canvas.clientWidth || FIELD.width;
    const h = canvas.clientHeight || FIELD.height;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(canvas.width / FIELD.width, 0, 0, canvas.height / FIELD.height, 0, 0);
  }

  return {
    fit,
    draw(state, screen, ui) {
      fit();
      drawSky(ctx, state);
      drawSkyline(ctx, state);
      drawRoof(ctx, state);
      drawBeds(ctx, state);
      drawStructures(ctx, state);
      drawNodes(ctx, state);
      drawPests(ctx, state);
      if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) drawPlayer(ctx, state, ui);
      drawRain(ctx, state);
      if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) {
        drawHud(ctx, state, ui);
        if (ui.buildOpen) drawBuildMenu(ctx, state, ui);
        if (ui.ghost) drawGhost(ctx, state, ui);
      }
      if (screen === SCREEN_TITLE) drawTitle(ctx, state, ui);
      if (screen === SCREEN_PAUSED) drawPaused(ctx, ui);
      if (screen === SCREEN_OVER) drawEnd(ctx, state, ui, false);
      if (screen === SCREEN_WIN) drawEnd(ctx, state, ui, true);
    },
  };
}

// ---- sky and city ----

function skyColor(state) {
  const n = state.nightFactor;
  return mix(PALETTE.skyDay, PALETTE.skyNight, n);
}

function drawSky(ctx, state) {
  const g = ctx.createLinearGradient(0, 0, 0, ROOF.y);
  g.addColorStop(0, skyColor(state));
  g.addColorStop(1, mix(PALETTE.skyDay, PALETTE.skyDusk, Math.max(0, state.nightFactor - 0.3) * 1.4));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, FIELD.width, ROOF.y + 2);
  // Sun or moon riding its arc across the sky, kept below the HUD bar.
  const frac = state.dayFrac;
  const sx = 90 + frac * (FIELD.width - 180);
  const sy = ROOF.y - 6 - Math.sin(frac * Math.PI) * 92;
  if (state.isNight) {
    ctx.fillStyle = '#f4ead0';
    ctx.beginPath();
    ctx.arc(sx, sy, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = skyColor(state);
    ctx.beginPath();
    ctx.arc(sx - 10, sy - 6, 22, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = '#ffd94d';
    ctx.beginPath();
    ctx.arc(sx, sy, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 217, 77, 0.5)';
    ctx.lineWidth = 4;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + state.time * 0.1;
      ctx.beginPath();
      ctx.moveTo(sx + Math.cos(a) * 38, sy + Math.sin(a) * 38);
      ctx.lineTo(sx + Math.cos(a) * 50, sy + Math.sin(a) * 50);
      ctx.stroke();
    }
  }
  // Stars come out with the night.
  if (state.nightFactor > 0.25) {
    ctx.fillStyle = `rgba(255,255,255,${(state.nightFactor - 0.25) * 0.9})`;
    for (let i = 0; i < 60; i++) {
      const x = (i * 197.3) % FIELD.width;
      const y = (i * 89.7) % 150;
      ctx.fillRect(x, y, 2, 2);
    }
  }
}

function drawSkyline(ctx, state) {
  const n = state.nightFactor;
  const base = ROOF.y;
  for (const b of state.skyline) {
    ctx.fillStyle = mix(PALETTE.skylineDay, PALETTE.skylineNight, n);
    ctx.fillRect(b.x, base - b.h, b.w, b.h);
    if (b.antenna) {
      ctx.strokeStyle = mix(PALETTE.skylineDay, PALETTE.skylineNight, n);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(b.x + b.w / 2, base - b.h);
      ctx.lineTo(b.x + b.w / 2, base - b.h - 22);
      ctx.stroke();
      if (n > 0.4) {
        ctx.fillStyle = `rgba(229, 83, 75, ${0.5 + 0.5 * Math.sin(state.time * 3 + b.x)})`;
        ctx.beginPath();
        ctx.arc(b.x + b.w / 2, base - b.h - 24, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Windows glow amber at night, a few lit by day.
    for (const win of b.windows) {
      const lit = win.lit < 0.12 + n * 0.6;
      if (!lit) continue;
      ctx.fillStyle = n > 0.4 ? 'rgba(255, 205, 110, 0.9)' : 'rgba(255, 240, 190, 0.55)';
      ctx.fillRect(b.x + win.dx, base - b.h + win.dy, 9, 12);
    }
  }
}

// ---- the roof ----

function drawRoof(ctx, state) {
  ctx.fillStyle = PALETTE.roof;
  ctx.fillRect(0, ROOF.y, FIELD.width, FIELD.height - ROOF.y);
  // Roofing seams and a parapet lip at the top edge.
  ctx.strokeStyle = 'rgba(0,0,0,0.18)';
  ctx.lineWidth = 2;
  for (let x = ROOF.x; x < ROOF.x + ROOF.width; x += 80) {
    ctx.beginPath();
    ctx.moveTo(x, ROOF.y + 10);
    ctx.lineTo(x, FIELD.height);
    ctx.stroke();
  }
  ctx.fillStyle = PALETTE.roofEdge;
  ctx.fillRect(0, ROOF.y - 8, FIELD.width, 14);
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fillRect(0, ROOF.y - 8, FIELD.width, 3);
  // A stair bulkhead and a vent pipe give the roof its shape.
  ctx.fillStyle = '#5a4f42';
  ctx.fillRect(ROOF.x + 1050, ROOF.y + 18, 90, 70);
  ctx.fillStyle = '#7a6a58';
  ctx.fillRect(ROOF.x + 1050, ROOF.y + 10, 90, 10);
  ctx.fillStyle = '#8a8a96';
  ctx.fillRect(ROOF.x + 60, ROOF.y + 40, 16, 60);
  ctx.fillStyle = '#6a6a76';
  ctx.fillRect(ROOF.x + 54, ROOF.y + 34, 28, 10);
  // Night darkens the roof.
  if (state.nightFactor > 0) {
    ctx.fillStyle = `rgba(10, 14, 34, ${state.nightFactor * 0.42})`;
    ctx.fillRect(0, ROOF.y, FIELD.width, FIELD.height - ROOF.y);
  }
}

function drawBeds(ctx, state) {
  for (const bed of state.beds) {
    ctx.fillStyle = bed.wet > 0 ? PALETTE.soilWet : PALETTE.soil;
    roundRect(ctx, bed.x, bed.y, bed.w, bed.h, 6);
    ctx.fill();
    ctx.strokeStyle = '#7a5a34';
    ctx.lineWidth = 4;
    roundRect(ctx, bed.x, bed.y, bed.w, bed.h, 6);
    ctx.stroke();
    // Furrows.
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.lineWidth = 2;
    for (let i = 1; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(bed.x + 6, bed.y + (bed.h / 3) * i);
      ctx.lineTo(bed.x + bed.w - 6, bed.y + (bed.h / 3) * i);
      ctx.stroke();
    }
    if (bed.crop) drawCrop(ctx, bed);
  }
}

function drawCrop(ctx, bed) {
  const cx = bed.x + bed.w / 2;
  const cy = bed.y + bed.h / 2;
  const stage = bed.crop.stage;
  if (stage === 0) {
    ctx.fillStyle = '#e8dcc0';
    ctx.beginPath();
    ctx.arc(cx - 12, cy, 3, 0, Math.PI * 2);
    ctx.arc(cx + 10, cy - 4, 3, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  const size = stage === 1 ? 10 : stage === 2 ? 18 : 22;
  const color = stage === 1 ? PALETTE.sprout : stage === 2 ? PALETTE.leafy : PALETTE.ripe;
  for (const [ox, oy] of [[-18, 6], [0, -4], [18, 6]]) {
    ctx.fillStyle = stage === 3 ? '#4da34a' : color;
    ctx.beginPath();
    ctx.ellipse(cx + ox, cy + oy, size * 0.5, size * 0.8, (ox / 18) * 0.5, 0, Math.PI * 2);
    ctx.fill();
  }
  if (stage === 3) {
    // Ripe tomatoes, the reason the pests come at night.
    ctx.fillStyle = '#d94f3d';
    for (const [ox, oy] of [[-14, 10], [4, 12], [16, 4]]) {
      ctx.beginPath();
      ctx.arc(cx + ox, cy + oy, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath();
      ctx.arc(cx + ox - 2, cy + oy - 2, 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#d94f3d';
    }
  }
  if (bed.wet > 0) {
    ctx.fillStyle = 'rgba(79, 195, 247, 0.5)';
    ctx.beginPath();
    ctx.arc(cx + 26, cy - 14, 3, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawStructures(ctx, state) {
  for (const b of state.structures) {
    if (b.kind === 'barrel') drawBarrel(ctx, b);
    else if (b.kind === 'fence') drawFence(ctx, b);
    else if (b.kind === 'trap') drawTrap(ctx, b);
  }
}

function drawBarrel(ctx, b) {
  ctx.fillStyle = PALETTE.barrel;
  roundRect(ctx, b.x - 20, b.y - 26, 40, 52, 6);
  ctx.fill();
  ctx.strokeStyle = '#4a3423';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(b.x - 20, b.y - 12);
  ctx.lineTo(b.x + 20, b.y - 12);
  ctx.moveTo(b.x - 20, b.y + 12);
  ctx.lineTo(b.x + 20, b.y + 12);
  ctx.stroke();
  // Water level inside the open top.
  const level = Math.min(1, b.water / 10);
  ctx.fillStyle = '#2f7fb8';
  ctx.fillRect(b.x - 17, b.y - 24 + (1 - level) * 20, 34, level * 20);
  ctx.fillStyle = '#4fc3f7';
  ctx.fillRect(b.x - 17, b.y - 24 + (1 - level) * 20, 34, 3);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `bold 11px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText(`WATER ${Math.floor(b.water)}`, b.x, b.y + 40);
}

function drawFence(ctx, b) {
  ctx.strokeStyle = PALETTE.fence;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(b.x - 34, b.y - 8);
  ctx.lineTo(b.x + 34, b.y - 8);
  ctx.moveTo(b.x - 34, b.y + 8);
  ctx.lineTo(b.x + 34, b.y + 8);
  ctx.stroke();
  ctx.fillStyle = '#8a6a3f';
  for (const ox of [-34, 0, 34]) {
    ctx.fillRect(b.x + ox - 3, b.y - 22, 6, 44);
  }
  if (b.hp < b.maxHp) {
    ctx.fillStyle = PALETTE.danger;
    ctx.fillRect(b.x - 24, b.y - 32, 48 * (b.hp / b.maxHp), 4);
  }
}

function drawTrap(ctx, b) {
  ctx.fillStyle = PALETTE.trap;
  ctx.beginPath();
  ctx.arc(b.x, b.y, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#55555f';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(b.x, b.y, 16, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(b.x - 16, b.y);
  ctx.lineTo(b.x + 16, b.y);
  ctx.moveTo(b.x, b.y - 16);
  ctx.lineTo(b.x, b.y + 16);
  ctx.stroke();
  if (b.caught) {
    ctx.fillStyle = '#e8b64c';
    ctx.font = `bold 11px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(`CAUGHT: ${b.caught.toUpperCase()}`, b.x, b.y - 24);
  } else if (b.armed) {
    ctx.fillStyle = '#d94f3d';
    ctx.beginPath();
    ctx.arc(b.x, b.y - 4, 4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawNodes(ctx, state) {
  for (const n of state.nodes) {
    if (!n.alive) continue;
    if (n.kind === 'wood') {
      ctx.save();
      ctx.translate(n.x, n.y);
      ctx.rotate(-0.2 + n.id * 0.15);
      ctx.fillStyle = '#a9804f';
      ctx.fillRect(-22, -6, 44, 10);
      ctx.fillStyle = '#8a6a3f';
      ctx.fillRect(-16, 4, 36, 9);
      ctx.restore();
      ctx.fillStyle = PALETTE.text;
      ctx.font = `bold 11px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(`WOOD x${n.amount}`, n.x, n.y + 26);
    } else if (n.kind === 'puddle') {
      ctx.fillStyle = 'rgba(79, 195, 247, 0.75)';
      ctx.beginPath();
      ctx.ellipse(n.x, n.y, 30, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath();
      ctx.ellipse(n.x - 8, n.y - 3, 12, 4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.text;
      ctx.font = `bold 11px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(`PUDDLE x${n.amount}`, n.x, n.y + 28);
    } else {
      // Seed packet on a crate.
      ctx.fillStyle = '#7a6a58';
      ctx.fillRect(n.x - 18, n.y - 8, 36, 22);
      ctx.fillStyle = '#e8a13c';
      ctx.fillRect(n.x - 12, n.y - 22, 24, 16);
      ctx.fillStyle = '#4da34a';
      ctx.beginPath();
      ctx.arc(n.x, n.y - 14, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.text;
      ctx.font = `bold 11px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText(`SEEDS x${n.amount}`, n.x, n.y + 32);
    }
  }
}

// ---- creatures ----

function drawPlayer(ctx, state, ui) {
  const p = ui.player;
  const bob = p.moving ? Math.sin(p.walkPhase) * 2 : 0;
  const blink = p.hurt > 0 && Math.floor(p.hurt * 12) % 2 === 0;
  ctx.save();
  ctx.translate(p.x, p.y + bob * 0.4);
  if (blink) ctx.globalAlpha = 0.4;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(0, 16, 16, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  // Legs.
  ctx.fillStyle = '#3a3f4a';
  const step = p.moving ? Math.sin(p.walkPhase) * 5 : 0;
  ctx.fillRect(-8 + step, 4, 6, 12);
  ctx.fillRect(2 - step, 4, 6, 12);
  // Body: green gardener's shirt, straw hat, apron.
  ctx.fillStyle = PALETTE.playerShirt;
  roundRect(ctx, -13, -12, 26, 18, 6);
  ctx.fill();
  ctx.fillStyle = '#6b5d3f';
  roundRect(ctx, -9, -10, 18, 14, 3);
  ctx.fill();
  // Head and hat.
  ctx.fillStyle = '#e8b98a';
  ctx.beginPath();
  ctx.arc(0, -18, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.player;
  ctx.beginPath();
  ctx.ellipse(0, -22, 13, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(-7, -30, 14, 8);
  // The trowel swing: a bright arc in front of the gardener.
  if (p.swing > 0) {
    const t = 1 - p.swing / 0.32;
    const a0 = -1.2 + t * 2.4;
    ctx.strokeStyle = 'rgba(232, 182, 76, 0.95)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(p.facing * 10, 0, 34, p.facing > 0 ? a0 - 0.9 : Math.PI - a0 - 0.9, p.facing > 0 ? a0 + 0.3 : Math.PI - a0 + 0.3);
    ctx.stroke();
  }
  ctx.restore();
  // "E" prompt over the nearest usable thing.
  if (ui.usable) {
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, ui.usable.x - 52, ui.usable.y - 62, 104, 24, 6);
    ctx.fill();
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 13px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(ui.usable.label, ui.usable.x, ui.usable.y - 45);
  }
}

function drawPests(ctx, state) {
  for (const p of state.pests) {
    if (!p.alive) continue;
    const isRaccoon = p.kind === 'raccoon';
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(0, p.radius * 0.8, p.radius, p.radius * 0.35, 0, 0, Math.PI * 2);
    ctx.fill();
    const dir = p.fleeing ? -1 : 1;
    ctx.fillStyle = isRaccoon ? PALETTE.raccoon : PALETTE.rat;
    ctx.beginPath();
    ctx.ellipse(0, 0, p.radius + 4, p.radius * 0.75, 0, 0, Math.PI * 2);
    ctx.fill();
    // Tail.
    ctx.strokeStyle = isRaccoon ? '#8a8a96' : '#b0b0ba';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-p.radius * dir, 2);
    ctx.quadraticCurveTo(-p.radius * 2 * dir, -6, -p.radius * 2.4 * dir, 6);
    ctx.stroke();
    if (isRaccoon) {
      // Bandit mask and ringed tail.
      ctx.fillStyle = '#2c2c38';
      ctx.fillRect(p.radius * 0.4, -8, p.radius * 0.9, 7);
      ctx.strokeStyle = '#e8e8f0';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-p.radius * 1.9, -4);
      ctx.lineTo(-p.radius * 1.9, 4);
      ctx.stroke();
    }
    // Ears and eyes.
    ctx.fillStyle = isRaccoon ? '#4a4a58' : '#a8a8b2';
    ctx.beginPath();
    ctx.arc(p.radius * 0.5, -p.radius * 0.7, 4, 0, Math.PI * 2);
    ctx.arc(p.radius * 0.9, -p.radius * 0.6, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(p.radius * 0.9, -3, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#111';
    ctx.beginPath();
    ctx.arc(p.radius * 1, -3, 1.4, 0, Math.PI * 2);
    ctx.fill();
    // Steal progress ring.
    if (p.state === 'steal') {
      ctx.strokeStyle = PALETTE.danger;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, p.radius + 10, -Math.PI / 2, -Math.PI / 2 + (p.stealT / 3) * Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
    // Health pips after a hit.
    if (p.health < p.maxHealth) {
      ctx.fillStyle = PALETTE.danger;
      ctx.fillRect(p.x - 14, p.y - p.radius - 14, 28 * (p.health / p.maxHealth), 4);
    }
  }
}

function drawRain(ctx, state) {
  if (!state.rain.active) return;
  ctx.strokeStyle = 'rgba(180, 210, 235, 0.55)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (const d of state.drops) {
    ctx.moveTo(d.x, d.y);
    ctx.lineTo(d.x - 3, d.y + 14);
  }
  ctx.stroke();
  // Rain sheen over the roof.
  ctx.fillStyle = 'rgba(120, 160, 200, 0.06)';
  ctx.fillRect(0, ROOF.y, FIELD.width, FIELD.height - ROOF.y);
}

// ---- HUD ----

function drawHud(ctx, state, ui) {
  // Top bar.
  ctx.fillStyle = PALETTE.panel;
  roundRect(ctx, 12, 10, FIELD.width - 24, 58, 10);
  ctx.fill();
  ctx.fillStyle = PALETTE.text;
  ctx.font = `bold 20px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText(`DAY ${state.day} / ${DAYS_TO_WIN}`, 26, 36);
  ctx.font = `13px ${FONT}`;
  ctx.fillStyle = PALETTE.muted;
  ctx.fillText(state.isNight ? 'NIGHT — pests are out' : state.rain.active ? 'RAIN — barrels filling' : 'DAYLIGHT — grow & gather', 26, 56);
  // Day clock: sun/moon arc with a moving marker.
  const cx = 330;
  const cy = 52;
  ctx.strokeStyle = PALETTE.muted;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, 20, Math.PI, 0);
  ctx.stroke();
  const total = DAY_SECONDS + NIGHT_SECONDS;
  const a = Math.PI + (state.time % total) / total * Math.PI;
  const mx = cx + Math.cos(a) * 20;
  const my = cy + Math.sin(a) * 20;
  ctx.fillStyle = state.isNight ? '#f4ead0' : '#ffd94d';
  ctx.beginPath();
  ctx.arc(mx, my, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `12px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText(state.isNight ? 'moon' : 'sun', cx, cy + 34 - 22);
  // Stat bars.
  drawBar(ctx, 430, 22, 150, 'HEALTH', state.health, '#e5534b');
  drawBar(ctx, 600, 22, 150, 'HUNGER', state.hunger, '#e8a13c');
  drawBar(ctx, 770, 22, 150, 'THIRST', state.thirst, PALETTE.water);
  // Score.
  ctx.fillStyle = PALETTE.text;
  ctx.font = `bold 18px ${FONT}`;
  ctx.textAlign = 'right';
  ctx.fillText(`SCORE ${state.score}`, FIELD.width - 26, 36);
  ctx.font = `12px ${FONT}`;
  ctx.fillStyle = PALETTE.muted;
  ctx.fillText(`harvested ${state.stats.harvested} · pests caught ${state.stats.pestsCaught}`, FIELD.width - 26, 56);

  // Satchel: four slots along the bottom.
  const slots = [
    ['SEEDS', state.inv.seeds, '#7bc96f'],
    ['WATER', state.inv.water, PALETTE.water],
    ['WOOD', state.inv.wood, '#a9804f'],
    ['VEG', state.inv.veg, '#d94f3d'],
  ];
  slots.forEach(([label, count, color], i) => {
    const x = FIELD.width / 2 - 170 + i * 86;
    const y = FIELD.height - 56;
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, x, y, 78, 44, 8);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x + 14, y + 22, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 15px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(String(count), x + 28, y + 27);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `10px ${FONT}`;
    ctx.fillText(label, x + 28, y + 15);
  });
  // Context hint under the satchel.
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `13px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('WASD move · E use · Space swing · Q eat · R drink · B build', FIELD.width / 2, FIELD.height - 8);
  // Flash message.
  if (state.message && state.time < state.messageUntil) {
    ctx.fillStyle = 'rgba(20, 24, 38, 0.85)';
    const w = ctx.measureText(state.message).width + 28;
    roundRect(ctx, FIELD.width / 2 - w / 2, 78, w, 30, 8);
    ctx.fill();
    ctx.fillStyle = PALETTE.text;
    ctx.font = `14px ${FONT}`;
    ctx.fillText(state.message, FIELD.width / 2, 98);
  }
}

function drawBar(ctx, x, y, w, label, value, color) {
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `bold 10px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText(label, x, y);
  ctx.fillStyle = 'rgba(255,255,255,0.15)';
  roundRect(ctx, x, y + 5, w, 12, 6);
  ctx.fill();
  ctx.fillStyle = value < 25 ? PALETTE.danger : color;
  const vw = Math.max(0, Math.min(1, value / 100)) * w;
  if (vw > 0) {
    roundRect(ctx, x, y + 5, vw, 12, 6);
    ctx.fill();
  }
  ctx.fillStyle = PALETTE.text;
  ctx.font = `bold 11px ${FONT}`;
  ctx.textAlign = 'right';
  ctx.fillText(String(Math.ceil(value)), x + w, y + 15);
}

function drawBuildMenu(ctx, state, ui) {
  const items = ui.buildMenu;
  const w = 300;
  const h = 34 + items.length * 44;
  const x = FIELD.width - w - 16;
  const y = 80;
  ctx.fillStyle = PALETTE.panel;
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.fillStyle = PALETTE.text;
  ctx.font = `bold 15px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText('BUILD  (1-4, click to place)', x + 14, y + 24);
  items.forEach((item, i) => {
    const iy = y + 34 + i * 44;
    const sel = ui.buildSelected === item.kind;
    ctx.fillStyle = sel ? 'rgba(123, 201, 111, 0.25)' : 'rgba(255,255,255,0.05)';
    roundRect(ctx, x + 8, iy, w - 16, 38, 6);
    ctx.fill();
    ctx.fillStyle = item.afford ? PALETTE.text : PALETTE.danger;
    ctx.font = `bold 14px ${FONT}`;
    ctx.fillText(`${item.index}  ${item.name}`, x + 16, iy + 16);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `12px ${FONT}`;
    const cost = `${item.wood} wood${item.veg ? ` + ${item.veg} veg` : ''} — ${item.desc}`;
    ctx.fillText(cost, x + 16, iy + 31);
  });
}

function drawGhost(ctx, state, ui) {
  const g = ui.ghost;
  ctx.save();
  ctx.globalAlpha = 0.65;
  ctx.fillStyle = g.ok ? PALETTE.ok : PALETTE.danger;
  ctx.beginPath();
  ctx.arc(g.x, g.y, 18, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = PALETTE.text;
  ctx.font = `bold 12px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText(g.ok ? 'click to build' : 'cannot build here', g.x, g.y - 26);
}

// ---- screens ----

function overlay(ctx) {
  ctx.fillStyle = 'rgba(10, 14, 26, 0.72)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
}

function drawTitle(ctx, state, ui) {
  overlay(ctx);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.text;
  ctx.font = `bold 54px ${FONT}`;
  ctx.fillText('ROOFTOP HARVEST', FIELD.width / 2, 210);
  ctx.fillStyle = '#e8b64c';
  ctx.font = `20px ${FONT}`;
  ctx.fillText('A rooftop garden survival game — five days above the city', FIELD.width / 2, 248);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `16px ${FONT}`;
  const lines = [
    'Plant seeds, water the beds, harvest vegetables before night falls.',
    'Rain fills your barrels — water is for drinking AND for watering.',
    'Rats and raccoons steal your crops after dark. Build fences and traps.',
    'Eat (Q) and drink (R) to stay alive. Survive all 5 days to win.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, FIELD.width / 2, 300 + i * 28));
  ctx.fillStyle = PALETTE.text;
  ctx.font = `bold 20px ${FONT}`;
  ctx.fillText('Press ENTER or click to start', FIELD.width / 2, 460);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `14px ${FONT}`;
  ctx.fillText('WASD / arrows move · E use · Space swing · Q eat · R drink · B build · M mute', FIELD.width / 2, 492);
  if (ui.bestDay > 1) {
    ctx.fillStyle = '#e8b64c';
    ctx.fillText(`Best run so far: day ${ui.bestDay}`, FIELD.width / 2, 528);
  }
}

function drawPaused(ctx, ui) {
  overlay(ctx);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.text;
  ctx.font = `bold 40px ${FONT}`;
  ctx.fillText('PAUSED', FIELD.width / 2, 330);
  ctx.font = `18px ${FONT}`;
  ctx.fillStyle = PALETTE.muted;
  ctx.fillText('Press ESC to keep gardening', FIELD.width / 2, 368);
}

function drawEnd(ctx, state, ui, won) {
  overlay(ctx);
  ctx.textAlign = 'center';
  ctx.fillStyle = won ? '#7bc96f' : PALETTE.danger;
  ctx.font = `bold 52px ${FONT}`;
  ctx.fillText(won ? 'HARVEST SURVIVED!' : 'THE GARDEN WITHERED', FIELD.width / 2, 250);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `20px ${FONT}`;
  ctx.fillText(
    won
      ? `Five days above the city — ${state.stats.harvested} crops harvested, ${state.stats.pestsCaught} pests caught.`
      : `You lasted until day ${state.day}. The rooftop keeps growing without you.`,
    FIELD.width / 2, 296,
  );
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `16px ${FONT}`;
  ctx.fillText(`Score ${state.score} · harvested ${state.stats.harvested} · built ${state.stats.built} · gathered ${state.stats.gathered}`, FIELD.width / 2, 332);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `bold 20px ${FONT}`;
  ctx.fillText('Press ENTER to play again', FIELD.width / 2, 400);
}

// ---- helpers ----

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function mix(a, b, t) {
  const pa = parseHex(a);
  const pb = parseHex(b);
  const r = Math.round(pa[0] + (pb[0] - pa[0]) * t);
  const g = Math.round(pa[1] + (pb[1] - pa[1]) * t);
  const bl = Math.round(pa[2] + (pb[2] - pa[2]) * t);
  return `rgb(${r},${g},${bl})`;
}

function parseHex(hex) {
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
}
