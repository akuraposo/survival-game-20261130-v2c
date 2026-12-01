// Building on the roof: recipes, placement rules and the ghost preview that
// follows the pointer while the build menu is open.
import { RECIPES, ROOF, TILE } from './config.js';
import { canAfford, payFor, say } from './world.js';

export const BUILD_KEYS = ['barrel', 'fence', 'trap', 'bed'];

/** The build menu's four entries, in the order the 1-4 keys pick them. */
export function buildMenu(state) {
  return BUILD_KEYS.map((kind, i) => ({
    index: i + 1,
    kind,
    ...RECIPES[kind],
    afford: canAfford(state, kind),
  }));
}

/** Where a structure of this kind may stand: on the roof, clear of beds and
 * of other structures. A bed needs its own full tile plus a margin. */
export function placementOk(world, kind, x, y) {
  const s = world.state;
  const pad = kind === 'bed' ? TILE : 26;
  if (x < ROOF.x + pad || x > ROOF.x + ROOF.width - pad) return false;
  if (y < ROOF.y + pad || y > ROOF.y + ROOF.height - pad) return false;
  for (const bed of s.beds) {
    if (x > bed.x - 30 && x < bed.x + bed.w + 30 && y > bed.y - 30 && y < bed.y + bed.h + 30) return false;
  }
  for (const b of s.structures) {
    if (Math.hypot(b.x - x, b.y - y) < 46) return false;
  }
  return true;
}

/** Place the structure, charging the satchel. Returns the new structure. */
export function placeStructure(world, kind, x, y) {
  const s = world.state;
  if (!canAfford(s, kind)) {
    say(s, `Not enough for a ${RECIPES[kind].name} — gather more first.`);
    return null;
  }
  if (!placementOk(world, kind, x, y)) {
    say(s, 'No room there — keep it on the open roof, clear of the beds.');
    return null;
  }
  payFor(s, kind);
  const id = s.structures.length + 1;
  let structure;
  if (kind === 'bed') {
    const bed = { id: 100 + id, x: x - TILE, y: y - TILE * 0.75, w: TILE * 2, h: TILE * 1.5, crop: null, wet: 0 };
    s.beds.push(bed);
    say(s, 'New planter bed ready — plant seeds in it.');
    return { kind, bed };
  }
  if (kind === 'barrel') structure = { id, kind, x, y, hp: 0, maxHp: 0, water: 0 };
  else if (kind === 'fence') structure = { id, kind, x, y, hp: 34, maxHp: 34 };
  else structure = { id, kind, x, y, hp: 0, maxHp: 0, armed: true, caught: null };
  s.structures.push(structure);
  world.addScore(5);
  say(s, `${RECIPES[kind].name} built.`);
  return structure;
}

/** Snap a pointer position to the roof grid for tidy fence lines. */
export function snapToRoof(x, y) {
  const gx = Math.round((x - ROOF.x) / (TILE / 2)) * (TILE / 2) + ROOF.x;
  const gy = Math.round((y - ROOF.y) / (TILE / 2)) * (TILE / 2) + ROOF.y;
  return { x: gx, y: gy };
}
