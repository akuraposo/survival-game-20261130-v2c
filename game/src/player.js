// The rooftop gardener: where they stand, which way they face, the swing of
// their trowel, and every interaction with beds, nodes and barrels.
import { CROP, PLAYER, ROOF, STATS } from './config.js';
import { say } from './world.js';

export function createPlayer() {
  const state = {
    x: ROOF.x + 420, y: ROOF.y + 260,
    facing: 1, moving: false, walkPhase: 0,
    swing: 0, swingHitDone: false,
    hurt: 0, // seconds of invulnerability left after a bite
  };
  return {
    state,
    reset() {
      state.x = ROOF.x + 420;
      state.y = ROOF.y + 260;
      state.facing = 1;
      state.moving = false;
      state.walkPhase = 0;
      state.swing = 0;
      state.swingHitDone = false;
      state.hurt = 0;
    },
    /** Walk, clamped to the roof, and cool the swing and hurt timers down. */
    move(dx, dy, dt) {
      const len = Math.hypot(dx, dy);
      state.moving = len > 0;
      if (len > 0) {
        // Normalise diagonals so moving diagonally is not faster.
        const nx = dx / len;
        const ny = dy / len;
        if (Math.abs(nx) > 0.2) state.facing = nx > 0 ? 1 : -1;
        state.x = clamp(state.x + nx * PLAYER.speed * dt, ROOF.x + 24, ROOF.x + ROOF.width - 24);
        state.y = clamp(state.y + ny * PLAYER.speed * dt, ROOF.y + 30, ROOF.y + ROOF.height - 24);
        state.walkPhase += dt * 9;
      }
      if (state.swing > 0) state.swing = Math.max(0, state.swing - dt);
      if (state.hurt > 0) state.hurt = Math.max(0, state.hurt - dt);
    },
    startSwing() {
      if (state.swing <= 0) {
        state.swing = PLAYER.swingSeconds;
        state.swingHitDone = false;
      }
    },
    /** The trowel's arc this frame: centre, reach and whether it is live. */
    swingArc() {
      if (state.swing <= 0) return null;
      return {
        x: state.x + state.facing * 26,
        y: state.y + 4,
        reach: PLAYER.swingReach,
      };
    },
    /** The nearest thing the player can use, within arm's reach. */
    nearestUsable(world) {
      const s = world.state;
      const reach = 62;
      let best = null;
      let bestD = reach;
      const consider = (kind, x, y, data) => {
        const d = Math.hypot(x - state.x, y - state.y);
        if (d < bestD) {
          bestD = d;
          best = { kind, x, y, ...data };
        }
      };
      for (const bed of s.beds) consider('bed', bed.x + bed.w / 2, bed.y + bed.h / 2, { bed });
      for (const n of s.nodes) if (n.alive) consider('node', n.x, n.y, { node: n });
      for (const b of s.structures) {
        if (b.kind === 'barrel') consider('barrel', b.x, b.y, { structure: b });
      }
      return best;
    },
    /** Use the nearest bed, node or barrel. Returns a short event label. */
    interact(world) {
      const target = this.nearestUsable(world);
      if (!target) return 'none';
      const s = world.state;
      if (target.kind === 'bed') return interactBed(s, target.bed);
      if (target.kind === 'node') return interactNode(s, target.node);
      if (target.kind === 'barrel') return interactBarrel(s, target.structure);
      return 'none';
    },
    eat(world) {
      const s = world.state;
      if (s.inv.veg <= 0) {
        say(s, 'No vegetables to eat — harvest a ripe crop first.');
        return false;
      }
      s.inv.veg -= 1;
      s.hunger = Math.min(100, s.hunger + STATS.healPerVeg);
      s.health = Math.min(100, s.health + 4);
      world.addScore(2);
      say(s, 'Ate a fresh tomato. Hunger restored.');
      return true;
    },
    drink(world) {
      const s = world.state;
      if (s.inv.water <= 0) {
        say(s, 'No water in the satchel — scoop from a barrel or puddle.');
        return false;
      }
      s.inv.water -= 1;
      s.thirst = Math.min(100, s.thirst + STATS.drinkPerWater);
      say(s, 'Drank cool rainwater.');
      return true;
    },
  };
}

function interactBed(s, bed) {
  if (!bed.crop) {
    if (s.inv.seeds <= 0) {
      say(s, 'No seeds left — find the seed packet by the crates.');
      return 'noseed';
    }
    s.inv.seeds -= 1;
    bed.crop = { stage: 0, timer: 0, watered: false };
    say(s, 'Seed planted. Water it to grow faster.');
    return 'plant';
  }
  const crop = bed.crop;
  if (crop.stage < CROP.stages.length - 1) {
    if (s.inv.water <= 0) {
      say(s, 'The crop is still growing. Water it if you have any.');
      return 'growing';
    }
    s.inv.water -= 1;
    bed.wet = 8;
    say(s, 'Watered the crop — it grows faster now.');
    return 'water';
  }
  // Ripe: harvest.
  s.inv.veg += CROP.yieldVeg;
  s.inv.seeds += CROP.yieldSeeds;
  s.stats.harvested += 1;
  bed.crop = null;
  bed.wet = 0;
  say(s, `Harvested +${CROP.yieldVeg} vegetables, +${CROP.yieldSeeds} seed.`);
  return 'harvest';
}

function interactNode(s, node) {
  if (node.kind === 'wood') {
    node.amount -= 1;
    s.inv.wood += 1;
    s.stats.gathered += 1;
    if (node.amount <= 0) node.alive = false;
    say(s, 'Picked up a scrap plank. +1 wood.');
    return 'wood';
  }
  if (node.kind === 'puddle') {
    node.amount -= 1;
    s.inv.water += 1;
    s.stats.gathered += 1;
    if (node.amount <= 0) node.alive = false;
    say(s, 'Scooped rainwater from the puddle. +1 water.');
    return 'water';
  }
  // seeds: a packet of tomato seeds on a crate.
  node.amount -= 1;
  s.inv.seeds += 3;
  s.stats.gathered += 1;
  if (node.amount <= 0) node.alive = false;
  say(s, 'Found a seed packet. +3 seeds.');
  return 'seeds';
}

function interactBarrel(s, barrel) {
  if (barrel.water < 1) {
    say(s, 'The barrel is empty — it fills when it rains.');
    return 'empty';
  }
  barrel.water -= 1;
  s.inv.water += 1;
  say(s, 'Scooped water from the rain barrel. +1 water.');
  return 'barrel';
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}
