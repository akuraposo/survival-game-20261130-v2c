// Rooftop Harvest — boot and the one loop. Input is read every frame, the
// world advances in fixed 1/60 s steps, and the renderer paints what is
// there. The game moves between five screens: title, play, paused, win and
// game over.
//
// ?seed=N fixes the garden layout. ?shot=day|night|gather|craft (with
// &seed=N) stages that scene instead of running the loop, paints it twice
// and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_OVER, EVENT_WIN } from './world.js';
import { createPlayer } from './player.js';
import { createPests } from './pests.js';
import {
  ACTION_BUILD_MENU, ACTION_CONFIRM, ACTION_DRINK, ACTION_EAT,
  ACTION_INTERACT, ACTION_PAUSE, ACTION_SWING, createInput,
} from './input.js';
import { buildMenu, placeStructure, snapToRoof } from './craft.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const random = createRandom(seed);
const world = createWorld(random);
const player = createPlayer();
const pests = createPests(random);
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '1', 10) || 1;
  } catch {
    return 1;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best run then lasts one visit.
  }
}

function runShot(name) {
  const scene = stageShot(name, world, player);
  const ui = {
    player: player.state,
    bestDay: readBest(),
    usable: usableLabel(world, player),
    buildOpen: scene.ui.buildOpen ?? false,
    buildMenu: scene.ui.buildMenu ?? [],
    buildSelected: scene.ui.buildSelected ?? null,
    ghost: scene.ui.ghost ?? null,
  };
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, ui);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  const audio = createAudio();
  let screen = SCREEN_TITLE;
  let bestDay = readBest();
  let accumulator = 0;
  let last = performance.now();
  let buildOpen = false;
  let buildSelected = 'fence';
  let wasNight = false;
  let wasRaining = false;

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    player.reset();
    buildOpen = false;
    buildSelected = 'fence';
    wasNight = false;
    wasRaining = false;
    accumulator = 0;
    screen = SCREEN_PLAY;
    audio.unlock();
    announce('Playing. Survive 5 days on the rooftop.');
  }

  function endGame(won) {
    screen = won ? SCREEN_WIN : SCREEN_OVER;
    if (world.state.day > bestDay) {
      bestDay = world.state.day;
      saveBest(bestDay);
    }
    if (won) audio.win();
    else audio.over();
    announce(won ? `You survived! Score ${world.state.score}.` : `Game over on day ${world.state.day}. Score ${world.state.score}.`);
  }

  /** The label under the nearest usable thing: "E — Plant seeds", etc. */
  function usable() {
    return usableLabel(world, player);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WIN)) {
      startGame();
      return;
    }
    // Paused: ESC or Enter resumes. This must run before the PLAY guard
    // below, because handleActions already consumed this frame's actions.
    if (screen === SCREEN_PAUSED) {
      if (actions & (ACTION_PAUSE | ACTION_CONFIRM)) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    if (actions & ACTION_PAUSE) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
      return;
    }
    if (actions & ACTION_BUILD_MENU) {
      buildOpen = !buildOpen;
      return;
    }
    const choice = input.takeBuildChoice();
    if (buildOpen && choice >= 1 && choice <= 4) {
      buildSelected = ['barrel', 'fence', 'trap', 'bed'][choice - 1];
      return;
    }
    if (actions & ACTION_INTERACT) {
      const event = player.interact(world);
      if (event === 'plant') audio.plant();
      else if (event === 'water' || event === 'barrel') audio.water();
      else if (event === 'harvest') audio.harvest();
      else if (event === 'wood' || event === 'seeds') audio.pickup();
    }
    if (actions & ACTION_EAT && player.eat(world)) audio.harvest();
    if (actions & ACTION_DRINK && player.drink(world)) audio.water();
    if (actions & ACTION_SWING) {
      player.startSwing();
      audio.swing();
    }
    const click = input.takeClick();
    if (click) {
      audio.unlock();
      if (screen === SCREEN_TITLE) {
        startGame();
        return;
      }
      if (buildOpen) {
        const p = snapToRoof(click.x, click.y);
        const placed = placeStructure(world, buildSelected, p.x, p.y);
        if (placed) audio.build();
      } else {
        player.startSwing();
        audio.swing();
      }
    }
  }

  function tick(dt) {
    const wasNightBefore = world.state.isNight;
    world.tick(dt);
    if (world.state.isNight && !wasNightBefore) audio.night();
    if (!world.state.isNight && wasNightBefore) audio.day();
    world.drainNeeds(dt);
    pests.maybeSpawn(world, dt);
    pests.update(world, player, dt);
    const arc = player.swingArc();
    if (arc && !player.state.swingHitDone) {
      player.state.swingHitDone = true;
      if (pests.swingHit(world, arc)) audio.hit();
    }
    const raining = world.state.rain.active;
    if (raining !== wasRaining) {
      audio.setRain(raining);
      wasRaining = raining;
    }
    const event = world.state.event;
    world.state.event = 0;
    if (event & EVENT_WIN) endGame(true);
    else if (event & EVENT_OVER) endGame(false);
  }

  function frame(now) {
    const dt = Math.min(MAX_FRAME, (now - last) / 1000);
    last = now;
    handleActions();
    if (screen === SCREEN_PLAY) {
      const mv = input.move();
      player.move(mv.x, mv.y, dt);
      accumulator += dt;
      while (accumulator >= STEP) {
        tick(STEP);
        accumulator -= STEP;
        if (screen !== SCREEN_PLAY) break;
      }
    } else if (screen === SCREEN_PAUSED) {
      // Resume is handled inside handleActions (it owns the action queue).
    }
    const ghost = buildOpen && screen === SCREEN_PLAY
      ? (() => {
        const p = snapToRoof(input.pointer().x, input.pointer().y);
        return { x: p.x, y: p.y, ok: true };
      })()
      : null;
    renderer.draw(world.state, screen, {
      player: player.state,
      bestDay,
      usable: screen === SCREEN_PLAY ? usable() : null,
      buildOpen,
      buildMenu: buildOpen ? buildMenu(world.state) : [],
      buildSelected,
      ghost,
    });
    requestAnimationFrame(frame);
  }

  window.addEventListener('keydown', (e) => {
    if (e.code === 'KeyM') {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
  });
  requestAnimationFrame(frame);
}

/** One line for the prompt bubble: what E does at the nearest thing. */
export function usableLabel(world, player) {
  const target = player.nearestUsable(world);
  if (!target) return null;
  if (target.kind === 'bed') {
    const bed = target.bed;
    if (!bed.crop) return { x: bed.x + bed.w / 2, y: bed.y, label: 'E — Plant seeds' };
    if (bed.crop.stage >= 3) return { x: bed.x + bed.w / 2, y: bed.y, label: 'E — Harvest!' };
    return { x: bed.x + bed.w / 2, y: bed.y, label: 'E — Water crop' };
  }
  if (target.kind === 'node') {
    const label = target.node.kind === 'wood' ? 'E — Gather wood' : target.node.kind === 'puddle' ? 'E — Scoop water' : 'E — Take seeds';
    return { x: target.node.x, y: target.node.y - 20, label };
  }
  return { x: target.structure.x, y: target.structure.y - 30, label: 'E — Scoop water' };
}

if (shot) runShot(shot);
else runGame();
