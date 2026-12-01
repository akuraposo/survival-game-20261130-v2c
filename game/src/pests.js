// Night pests: rats and raccoons. They slip in from the roof edge after
// dark, sniff out the ripest crop, chew through fences that stand in the
// way, and steal a crop — or bite the gardener who gets too close. A trap
// with bait snaps shut on the first pest that steps on it.
import { PEST, ROOF } from './config.js';
import { EVENT_OVER } from './world.js';

export function createPests(random) {
  return {
    /** A pest slips in at night; more of them as the days go on. */
    maybeSpawn(world, dt) {
      const s = world.state;
      if (!s.isNight || s.over) return;
      const want = Math.min(1 + Math.floor(s.day / 2), 4);
      const alive = s.pests.filter((p) => p.alive).length;
      if (alive >= want) return;
      // Spawn odds grow through the night.
      if (random.next() > dt * (0.12 + s.dayFrac * 0.25)) return;
      const kind = s.day >= 2 && random.next() < 0.35 + s.day * 0.05 ? 'raccoon' : 'rat';
      const edge = random.pick(['left', 'right', 'top']);
      const x = edge === 'left' ? ROOF.x + 10 : edge === 'right' ? ROOF.x + ROOF.width - 10 : random.range(ROOF.x + 60, ROOF.x + ROOF.width - 60);
      const y = edge === 'top' ? ROOF.y + 10 : random.range(ROOF.y + 60, ROOF.y + ROOF.height - 60);
      const spec = PEST[kind];
      s.pests.push({
        id: s.pests.length + 1, kind, x, y, vx: 0, vy: 0,
        health: spec.health, maxHealth: spec.health,
        radius: spec.radius, speed: spec.speed,
        state: 'seek', stateT: 0, target: null,
        stealT: 0, chewT: 0, phase: random.next() * 6.28,
        alive: true, fleeing: false,
      });
    },
    /** Move every pest one step: seek a crop, chew a fence, steal, flee. */
    update(world, player, dt) {
      const s = world.state;
      for (const p of s.pests) {
        if (!p.alive) continue;
        p.stateT += dt;
        if (p.fleeing) {
          flee(p, dt);
          if (p.stateT > 1.6) p.alive = false;
          continue;
        }
        if (p.state === 'seek') seekCrop(s, p, dt);
        else if (p.state === 'chew') chewFence(s, p, dt);
        else if (p.state === 'steal') stealCrop(s, p, dt);
        checkTrap(s, p);
        bitePlayer(s, p, player, dt);
      }
      s.pests = s.pests.filter((p) => p.alive);
    },
    /** The trowel swing lands: hurt pests in the arc, knock them back. */
    swingHit(world, arc) {
      const s = world.state;
      let hit = false;
      for (const p of s.pests) {
        if (!p.alive || p.fleeing) continue;
        if (Math.hypot(p.x - arc.x, p.y - arc.y) < arc.reach + p.radius) {
          p.health -= 1;
          p.fleeing = true;
          p.stateT = 0;
          hit = true;
          if (p.health <= 0) {
            p.alive = false;
            s.stats.pestsCaught += 1;
            world.addScore(p.kind === 'raccoon' ? 15 : 8);
          }
        }
      }
      return hit;
    },
  };
}

function nearestRipeBed(s, p) {
  let best = null;
  let bestD = Infinity;
  for (const bed of s.beds) {
    if (!bed.crop) continue;
    const d = Math.hypot(bed.x + bed.w / 2 - p.x, bed.y + bed.h / 2 - p.y);
    const ripe = bed.crop.stage >= 3 ? 0 : 400; // ripe crops smell strongest
    if (d + ripe < bestD) {
      bestD = d + ripe;
      best = bed;
    }
  }
  return best;
}

function seekCrop(s, p, dt) {
  const bed = nearestRipeBed(s, p);
  if (!bed) {
    // Nothing planted: wander toward the roof's middle, then slip away.
    wander(p, dt, ROOF.x + ROOF.width / 2, ROOF.y + ROOF.height / 2);
    if (p.stateT > 6) p.alive = false;
    return;
  }
  const tx = bed.x + bed.w / 2;
  const ty = bed.y + bed.h / 2;
  const fence = fenceBetween(s, p, tx, ty);
  if (fence) {
    p.state = 'chew';
    p.target = fence;
    p.chewT = 0;
    return;
  }
  moveToward(p, tx, ty, dt);
  if (Math.hypot(tx - p.x, ty - p.y) < 34) {
    p.state = 'steal';
    p.target = bed;
    p.stealT = 0;
  }
}

function chewFence(s, p, dt) {
  const fence = p.target;
  if (!fence || fence.hp <= 0) {
    p.state = 'seek';
    p.target = null;
    return;
  }
  moveToward(p, fence.x, fence.y, dt);
  if (Math.hypot(fence.x - p.x, fence.y - p.y) < 30) {
    p.chewT += dt;
    if (p.chewT > 1.2) {
      fence.hp -= 6;
      p.chewT = 0;
      if (fence.hp <= 0) {
        s.structures = s.structures.filter((b) => b !== fence);
        p.state = 'seek';
        p.target = null;
      }
    }
  }
}

function stealCrop(s, p, dt) {
  const bed = p.target;
  if (!bed || !bed.crop) {
    p.state = 'seek';
    p.target = null;
    return;
  }
  p.stealT += dt;
  const need = PEST[p.kind].stealSeconds;
  if (p.stealT >= need) {
    bed.crop = null;
    bed.wet = 0;
    p.fleeing = true;
    p.stateT = 0;
  }
}

function checkTrap(s, p) {
  for (const t of s.structures) {
    if (t.kind !== 'trap' || !t.armed || t.caught) continue;
    if (Math.hypot(t.x - p.x, t.y - p.y) < 30) {
      t.armed = false;
      t.caught = p.kind;
      p.alive = false;
      s.stats.pestsCaught += 1;
    }
  }
}

function bitePlayer(s, p, player, dt) {
  if (player.state.hurt > 0) return;
  const d = Math.hypot(p.x - player.state.x, p.y - player.state.y);
  if (d < p.radius + 18) {
    s.health = Math.max(0, s.health - PEST[p.kind].bite);
    player.state.hurt = 1.2;
    p.fleeing = true;
    p.stateT = 0;
    if (s.health <= 0) {
      s.over = true;
      s.won = false;
      s.event = EVENT_OVER;
    }
  }
}

function fenceBetween(s, p, tx, ty) {
  for (const b of s.structures) {
    if (b.kind !== 'fence') continue;
    // A fence blocks the way if it sits near the straight line to the crop.
    const d = distanceToSegment(b.x, b.y, p.x, p.y, tx, ty);
    if (d < 26) return b;
  }
  return null;
}

function distanceToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy || 1;
  let t = ((px - x1) * dx + (py - y1) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function moveToward(p, tx, ty, dt) {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.hypot(dx, dy) || 1;
  const wobble = Math.sin(p.phase + p.stateT * 6) * 0.35;
  p.x += (dx / d) * p.speed * dt + -dy / d * wobble * p.speed * dt * 0.4;
  p.y += (dy / d) * p.speed * dt + dx / d * wobble * p.speed * dt * 0.4;
}

function wander(p, dt, tx, ty) {
  moveToward(p, tx, ty, dt * 0.5);
}

function flee(p, dt) {
  const cx = ROOF.x + ROOF.width / 2;
  const cy = ROOF.y + ROOF.height / 2;
  const dx = p.x - cx;
  const dy = p.y - cy;
  const d = Math.hypot(dx, dy) || 1;
  p.x += (dx / d) * p.speed * 1.6 * dt;
  p.y += (dy / d) * p.speed * 1.6 * dt;
}
