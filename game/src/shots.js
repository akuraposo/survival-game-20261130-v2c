// The screenshot scenes behind ?shot=day|night|gather|craft. Each one sets
// the real game state — clock, satchel, beds, barrels, pests, a swing in
// flight — then lets the renderer paint it, so the frame is what the game
// really looks like and the same seed always gives the same frame.
import { DAY_SECONDS, NIGHT_SECONDS, ROOF, TILE } from './config.js';
import { SCREEN_PLAY } from './render.js';

// Put the gardener in open ground between the beds and the barrel.
function placeGardener(player) {
  player.state.x = ROOF.x + 380;
  player.state.y = ROOF.y + 300;
  player.state.facing = 1;
}

function setClock(world, day, secondsIntoCycle) {
  const cycle = DAY_SECONDS + NIGHT_SECONDS;
  world.state.time = (day - 1) * cycle + secondsIntoCycle;
  world.state.day = day;
  world.state.isNight = secondsIntoCycle >= DAY_SECONDS;
  world.state.dayFrac = world.state.isNight
    ? (secondsIntoCycle - DAY_SECONDS) / NIGHT_SECONDS
    : secondsIntoCycle / DAY_SECONDS;
  world.state.nightFactor = world.state.isNight ? 0.9 : 0;
}

function plantBed(world, index, stage, wet) {
  const bed = world.state.beds[index];
  if (bed) {
    bed.crop = { stage, timer: 0, watered: wet > 0 };
    bed.wet = wet;
  }
}

function addPest(world, kind, x, y) {
  const spec = kind === 'raccoon'
    ? { radius: 15, speed: 62, health: 4 }
    : { radius: 10, speed: 96, health: 2 };
  world.state.pests.push({
    id: world.state.pests.length + 1, kind, x, y, vx: 0, vy: 0,
    health: spec.health, maxHealth: spec.health,
    radius: spec.radius, speed: spec.speed,
    state: 'seek', stateT: 0.4, target: world.state.beds[2],
    stealT: kind === 'rat' ? 1.4 : 0, chewT: 0, phase: 0.4,
    alive: true, fleeing: false,
  });
}

function addFence(world, x, y) {
  world.state.structures.push({
    id: world.state.structures.length + 1, kind: 'fence',
    x, y, hp: 34, maxHp: 34,
  });
}

/**
 * Set `world` and `player` to the named scene and return the screen to draw.
 * Scenes: day (cover — noon, beds growing, barrel full, skyline, full HUD),
 * night (raccoon and rats closing on the ripe beds under the lit windows),
 * gather (mid-swing on a wood pile, watering can out, crops mid-growth),
 * craft (the build menu open at dusk, fence ghost over the roof).
 */
export function stageShot(name, world, player) {
  const s = world.state;
  placeGardener(player);
  s.inv = { seeds: 6, water: 4, wood: 7, veg: 3 };
  s.health = 92;
  s.hunger = 78;
  s.thirst = 84;
  s.score = 145;
  s.stats = { harvested: 6, pestsCaught: 2, built: 3, gathered: 11 };

  if (name === 'day') {
    setClock(world, 2, 42);
    plantBed(world, 0, 3, 4); // ripe tomatoes
    plantBed(world, 1, 2, 6); // leafy, watered
    plantBed(world, 2, 1, 0); // sprouts
    plantBed(world, 3, 3, 2);
    const barrel = s.structures.find((b) => b.kind === 'barrel');
    if (barrel) barrel.water = 8;
    return { screen: SCREEN_PLAY, ui: {} };
  }

  if (name === 'night') {
    setClock(world, 3, DAY_SECONDS + 26);
    plantBed(world, 0, 3, 0);
    plantBed(world, 1, 3, 0);
    plantBed(world, 2, 2, 0);
    plantBed(world, 3, 1, 0);
    addFence(world, ROOF.x + 560, ROOF.y + 150);
    addFence(world, ROOF.x + 560, ROOF.y + 330);
    addPest(world, 'raccoon', ROOF.x + 620, ROOF.y + 180);
    addPest(world, 'rat', ROOF.x + 700, ROOF.y + 330);
    addPest(world, 'rat', ROOF.x + 560, ROOF.y + 260);
    s.pests[0].state = 'steal';
    s.pests[0].stealT = 1.8;
    s.health = 74;
    s.hunger = 52;
    s.thirst = 48;
    return { screen: SCREEN_PLAY, ui: {} };
  }

  if (name === 'gather') {
    setClock(world, 2, 58);
    plantBed(world, 0, 2, 8);
    plantBed(world, 1, 3, 0);
    plantBed(world, 2, 1, 6);
    player.state.x = ROOF.x + 150;
    player.state.y = ROOF.y + 320;
    player.state.facing = -1;
    player.state.swing = 0.18;
    player.state.moving = true;
    player.state.walkPhase = 1.2;
    const node = s.nodes.find((n) => n.kind === 'wood');
    if (node) {
      node.x = ROOF.x + 90;
      node.y = ROOF.y + 330;
    }
    s.rain.active = true;
    s.rain.intensity = 0.8;
    s.rain.until = s.time + 20;
    // Scattered drops: a seeded spread, not a diagonal line.
    s.drops = Array.from({ length: 60 }, (_, i) => ({
      x: (i * 173 + 61) % 1280, y: (i * 269 + 37) % 720, speed: 520,
    }));
    const barrel = s.structures.find((b) => b.kind === 'barrel');
    if (barrel) barrel.water = 6.5;
    return { screen: SCREEN_PLAY, ui: {} };
  }

  // craft: dusk, build menu open, fence ghost waiting over the roof.
  setClock(world, 2, DAY_SECONDS - 6);
  plantBed(world, 0, 3, 0);
  plantBed(world, 1, 2, 4);
  plantBed(world, 2, 0, 0);
  addFence(world, ROOF.x + 480, ROOF.y + 150);
  const menu = [
    { index: 1, kind: 'barrel', name: 'Rain Barrel', wood: 4, desc: 'Catches rain water', afford: true },
    { index: 2, kind: 'fence', name: 'Fence', wood: 2, desc: 'Blocks rats & raccoons', afford: true },
    { index: 3, kind: 'trap', name: 'Trap', wood: 3, veg: 1, desc: 'Catches one pest', afford: true },
    { index: 4, kind: 'bed', name: 'Planter Bed', wood: 3, desc: 'One more crop plot', afford: true },
  ];
  return {
    screen: SCREEN_PLAY,
    ui: {
      buildOpen: true,
      buildMenu: menu,
      buildSelected: 'fence',
      ghost: { x: ROOF.x + 640, y: ROOF.y + 250, ok: true },
    },
  };
}
