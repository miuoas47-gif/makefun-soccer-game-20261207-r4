// Lantern League Soccer — the entry point.
// One clear job: wire input, world, sound and rendering into a frame loop,
// and stage fixed scenes for screenshots (?shot=start|play|goal|end&seed=N).

import { VIEW } from './config.js';
import { makeRng } from './random.js';
import { createInput } from './input.js';
import { createSoundBank } from './audio.js';
import { createWorld } from './world.js';
import { createRenderer } from './render.js';

const canvas = document.getElementById('game');
canvas.width = VIEW.w;
canvas.height = VIEW.h;

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') || '20261207');
const shot = params.get('shot');
const rng = makeRng(seed);
const sound = createSoundBank();
const input = createInput(canvas);
const world = createWorld(rng, sound);
const renderer = createRenderer(canvas, seed + 7);

// Fixed scenes for the entry's screenshots: real renders of this code.
if (shot) {
  world.stage(shot, seed);
}

let last = performance.now();
let fps = 60;

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
  last = now;
  fps = fps * 0.95 + (1 / Math.max(dt, 0.001)) * 0.05;
  try {
    world.update(dt, input);
    renderer.draw(world);
  } catch (err) {
    // Never let one bad frame kill the match: report it and carry on.
    console.error('Lantern League frame error:', err);
  }
  input.endFrame(world.clock);
  requestAnimationFrame(frame);
}

// A handle for playtesting: state is readable, nothing here drives the game.
window.__lantern = {
  world,
  fps: () => Math.round(fps),
  debug: () => world.debug(),
};

requestAnimationFrame(frame);
