// Rooftop Harvest — every tuning number and colour in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to
// the window, so no rule below depends on the screen size.
export const FIELD = { width: 1280, height: 720 };

/** Fixed simulation step, in seconds: 60 updates a second. */
export const STEP = 1 / 60;

/** One in-game day: 100 s of daylight, then 70 s of night. Survive 5 days. */
export const DAY_SECONDS = 100;
export const NIGHT_SECONDS = 70;
export const DAYS_TO_WIN = 5;

/** The roof garden the player walks on (logical pixels). */
export const ROOF = { x: 60, y: 210, width: 1160, height: 440 };

export const TILE = 40;

export const PLAYER = {
  radius: 15,
  speed: 205,
  swingSeconds: 0.32,
  swingReach: 58,
  invulnerable: 1.2,
};

export const STATS = {
  healthMax: 100,
  hungerMax: 100,
  thirstMax: 100,
  hungerDrain: 100 / 240, // a full belly lasts about 4 minutes of play
  thirstDrain: 100 / 200, // a full canteen lasts a little over 3 minutes
  starveDamage: 3.2, // health per second while hungry or thirsty
  pestBite: 9,
  raccoonBite: 14,
  healPerVeg: 26, // hunger restored by eating one vegetable
  drinkPerWater: 34, // thirst restored by drinking one water
};

/** A planted crop: growth stages, water need and yield. */
export const CROP = {
  stages: ['seed', 'sprout', 'leafy', 'ripe'],
  growSeconds: [14, 16, 18], // dry soil; watering halves the current stage
  yieldVeg: 2,
  yieldSeeds: 1,
  waterBonus: 0.5,
};

export const RECIPES = {
  barrel: { name: 'Rain Barrel', wood: 4, desc: 'Catches rain water' },
  fence: { name: 'Fence', wood: 2, desc: 'Blocks rats & raccoons' },
  trap: { name: 'Trap', wood: 3, veg: 1, desc: 'Catches one pest' },
  bed: { name: 'Planter Bed', wood: 3, desc: 'One more crop plot' },
};

export const PEST = {
  rat: { radius: 10, speed: 96, health: 2, bite: STATS.pestBite, stealSeconds: 2.2 },
  raccoon: { radius: 15, speed: 62, health: 4, bite: STATS.raccoonBite, stealSeconds: 3.0 },
};

export const RAIN = {
  chancePerDay: 0.75,
  minDuration: 18,
  maxDuration: 34,
  barrelPerSecond: 0.55, // water units per second of rain, per barrel
  cropWaterPerSecond: 0.06, // rain slowly waters every bed
};

export const PALETTE = {
  skyDay: '#7ec8e3',
  skyDusk: '#e8917a',
  skyNight: '#141a33',
  skylineDay: '#5d7a94',
  skylineNight: '#232c4a',
  roof: '#6b5d4f',
  roofEdge: '#4a4036',
  soil: '#4a3423',
  soilWet: '#33241a',
  sprout: '#7bc96f',
  leafy: '#4da34a',
  ripe: '#e8a13c',
  player: '#e8b64c',
  playerShirt: '#3f7d5a',
  rat: '#8d8d99',
  raccoon: '#6f6f7d',
  barrel: '#7a5a34',
  fence: '#a9804f',
  trap: '#b8b8c8',
  panel: 'rgba(20, 24, 38, 0.88)',
  text: '#f4f1e6',
  muted: '#b9b3a0',
  danger: '#e5534b',
  ok: '#7bc96f',
  water: '#4fc3f7',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best run is kept between visits (this browser only). */
export const BEST_KEY = 'rooftop-harvest.best-day';
