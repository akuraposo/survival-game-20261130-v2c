// The roof garden's state: clock, weather, beds and crops, gather nodes,
// built structures, the player's satchel, and the score. Pure data plus the
// rules that move it; drawing lives in render.js, pests in pests.js.
import {
  CROP, DAY_SECONDS, DAYS_TO_WIN, FIELD, NIGHT_SECONDS, RAIN, RECIPES, ROOF, STATS, TILE,
} from './config.js';

export const EVENT_WIN = 1;
export const EVENT_OVER = 2;

/** A soil bed: one crop plot, or an empty patch waiting for seed. */
function makeBed(id, x, y) {
  return {
    id, x, y, w: TILE * 2, h: TILE * 1.5,
    crop: null, // { stage, timer, watered }
    wet: 0, // seconds of moisture left in the soil
  };
}

/** A gatherable node: a wood scrap pile, a rain puddle, a seed packet. */
function makeNode(id, kind, x, y, amount) {
  return { id, kind, x, y, amount, maxAmount: amount, alive: true };
}

export function createWorld(random) {
  const state = freshState(random);
  return {
    state,
    reset() {
      const next = freshState(random);
      for (const key of Object.keys(state)) delete state[key];
      Object.assign(state, next);
    },
    /** Advance the clock, weather, crops and barrels by `dt` seconds. */
    tick(dt) {
      if (state.over) return;
      state.time += dt;
      const cycle = DAY_SECONDS + NIGHT_SECONDS;
      const into = state.time % cycle;
      state.day = Math.min(DAYS_TO_WIN, Math.floor(state.time / cycle) + 1);
      state.isNight = into >= DAY_SECONDS;
      state.dayFrac = state.isNight ? (into - DAY_SECONDS) / NIGHT_SECONDS : into / DAY_SECONDS;
      // Dusk and dawn blend: 0 at noon, 1 deep in the night.
      const dusk = state.isNight
        ? Math.min(1, state.dayFrac * 4)
        : Math.min(1, Math.max(0, (state.dayFrac - 0.82) / 0.18));
      state.nightFactor = state.isNight ? Math.max(0.35, 1 - state.dayFrac * 0.4) : dusk * 0.55;

      updateRain(state, dt, random);
      updateCrops(state, dt);
      updateBarrels(state, dt);

      if (state.time >= DAYS_TO_WIN * cycle) {
        state.over = true;
        state.won = true;
        state.event |= EVENT_WIN;
      }
    },
    /** Hunger and thirst tick down; starving hurts. Returns damage dealt. */
    drainNeeds(dt) {
      const s = state;
      if (s.over) return 0;
      s.hunger = Math.max(0, s.hunger - dt * STATS.hungerDrain);
      s.thirst = Math.max(0, s.thirst - dt * STATS.thirstDrain);
      let damage = 0;
      if (s.hunger <= 0 || s.thirst <= 0) {
        damage = STATS.starveDamage * dt;
        s.health = Math.max(0, s.health - damage);
        if (s.health <= 0) {
          s.over = true;
          s.won = false;
          s.event |= EVENT_OVER;
        }
      }
      return damage;
    },
    addScore(n) { state.score += n; },
  };

  function freshState(rnd) {
    const s = {
      time: 0, day: 1, dayFrac: 0, isNight: false, nightFactor: 0,
      health: 100, hunger: 100, thirst: 100,
      score: 0, over: false, won: false, event: 0,
      rain: { active: false, until: 0, nextAt: 0, intensity: 0 },
      inv: { seeds: 4, water: 2, wood: 3, veg: 1 },
      beds: [], nodes: [], structures: [], pests: [],
      skyline: [], drops: [],
      message: '', messageUntil: 0,
      stats: { harvested: 0, pestsCaught: 0, built: 0, gathered: 0 },
    };
    // Four starter beds in two rows, centred on the roof.
    const bedY = [ROOF.y + 120, ROOF.y + 210];
    let id = 1;
    for (const y of bedY) {
      for (let i = 0; i < 2; i++) {
        s.beds.push(makeBed(id++, ROOF.x + 150 + i * 170, y));
      }
    }
    // One rain barrel pre-built beside the beds, one fence run, one trap.
    s.structures.push(
      { id: 1, kind: 'barrel', x: ROOF.x + 120, y: ROOF.y + 90, hp: 0, maxHp: 0, water: 1.5 },
      { id: 2, kind: 'fence', x: ROOF.x + 480, y: ROOF.y + 300, hp: 34, maxHp: 34 },
      { id: 3, kind: 'trap', x: ROOF.x + 700, y: ROOF.y + 120, hp: 0, maxHp: 0, armed: true, caught: null },
    );
    // Debris to gather: wood scrap piles, puddles, a seed packet on a crate.
    const spots = [
      ['wood', ROOF.x + 90, ROOF.y + 330, 3],
      ['wood', ROOF.x + 1050, ROOF.y + 110, 3],
      ['wood', ROOF.x + 980, ROOF.y + 350, 2],
      ['puddle', ROOF.x + 620, ROOF.y + 360, 3],
      ['puddle', ROOF.x + 220, ROOF.y + 60, 2],
      ['seeds', ROOF.x + 880, ROOF.y + 60, 2],
    ];
    spots.forEach(([kind, x, y, amount], i) => s.nodes.push(makeNode(i + 1, kind, x, y, amount)));
    // The city skyline behind the roof: seeded so every seed draws one city.
    let bx = -40;
    while (bx < FIELD.width + 60) {
      const w = rnd.range(46, 110);
      const h = rnd.range(70, 210);
      const windows = [];
      const cols = Math.floor(w / 18);
      const rows = Math.floor(h / 22);
      for (let c = 0; c < cols; c++) {
        for (let r = 0; r < rows; r++) {
          if (rnd.next() < 0.55) windows.push({ dx: 6 + c * 18, dy: 10 + r * 22, lit: rnd.next() });
        }
      }
      s.skyline.push({ x: bx, w, h, windows, antenna: rnd.next() < 0.3 });
      bx += w + rnd.range(4, 26);
    }
    // First rain is planned for mid-afternoon of day one.
    s.rain.nextAt = rnd.range(45, 70);
    return s;
  }
}

/** Rain starts and stops on its own schedule; barrels and soil drink it. */
function updateRain(state, dt, random) {
  const rain = state.rain;
  if (rain.active) {
    rain.intensity = Math.min(1, rain.intensity + dt * 0.5);
    if (state.time >= rain.until) {
      rain.active = false;
      rain.intensity = 0;
      rain.nextAt = state.time + random.range(55, 120);
    }
  } else if (state.time >= rain.nextAt && random.next() < RAIN.chancePerDay) {
    rain.active = true;
    rain.until = state.time + random.range(RAIN.minDuration, RAIN.maxDuration);
  }
  // Raindrops for the renderer: a small pool recycled every frame.
  if (rain.active && state.drops.length < 90) {
    for (let i = 0; i < 4; i++) {
      state.drops.push({
        x: random.range(0, FIELD.width), y: random.range(-20, 0),
        speed: random.range(420, 620),
      });
    }
  }
  for (const d of state.drops) d.y += d.speed * dt;
  state.drops = state.drops.filter((d) => d.y < FIELD.height + 10);
}

function updateCrops(state, dt) {
  for (const bed of state.beds) {
    if (!bed.crop) continue;
    bed.wet = Math.max(0, bed.wet - dt);
    if (state.rain.active) bed.wet = Math.min(8, bed.wet + dt * RAIN.cropWaterPerSecond * 10);
    const stage = bed.crop.stage;
    if (stage >= CROP.stages.length - 1) continue;
    const rate = bed.wet > 0 ? 1 + CROP.waterBonus : 1;
    bed.crop.timer += dt * rate;
    if (bed.crop.timer >= CROP.growSeconds[stage]) {
      bed.crop.stage += 1;
      bed.crop.timer = 0;
    }
  }
}

function updateBarrels(state, dt) {
  if (!state.rain.active) return;
  for (const b of state.structures) {
    if (b.kind === 'barrel') b.water = Math.min(10, b.water + dt * RAIN.barrelPerSecond);
  }
}

/** What it costs to build, and whether the satchel can pay it. */
export function canAfford(state, kind) {
  const r = RECIPES[kind];
  return state.inv.wood >= r.wood && (r.veg ?? 0) <= state.inv.veg;
}

export function payFor(state, kind) {
  const r = RECIPES[kind];
  state.inv.wood -= r.wood;
  if (r.veg) state.inv.veg -= r.veg;
  state.stats.built += 1;
}

/** Flash a one-line hint above the HUD for a few seconds. */
export function say(state, text, seconds = 3) {
  state.message = text;
  state.messageUntil = state.time + seconds;
}
