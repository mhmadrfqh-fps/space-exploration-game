// Boot and the one loop: input every frame, the world in fixed 1/60 s steps,
// the renderer painting what is there.
//
// ?seed=N fixes the Reach. ?shot=cover|scan|survey|map (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.

import { STEP, VIEW } from './config.js';
import { createGame, drawGame, handleMetaKeys, pickTargetAt, restartMission, showTitle, startMission, stepGame, SCREEN_COMPLETE, SCREEN_FAILED, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './game.js';
import { actionInput, clearPressed, createInput, flightInput } from './input.js';
import { ensureAudio } from './audio.js';
import { stageShot } from './shots.js';
import { updateCamera } from './render.js';

/** The longest frame the loop catches up on; a longer stall is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const minimap = document.getElementById('minimap');
canvas.width = VIEW.width;
canvas.height = VIEW.height;

const game = createGame(canvas, minimap, seed);
const input = createInput(canvas, (point) => {
  if (game.screen === SCREEN_PLAY) pickTargetAt(game, point);
});

// The HUD buttons drive the same one-shot actions as the keyboard.
const scanButton = document.getElementById('scan-btn');
const surveyButton = document.getElementById('survey-btn');
if (scanButton) scanButton.addEventListener('click', () => input.pressed.add('KeyE'));
if (surveyButton) surveyButton.addEventListener('click', () => input.pressed.add('Space'));
const launchButton = document.getElementById('launch-btn');
if (launchButton) {
  launchButton.addEventListener('click', () => {
    if (game.screen === SCREEN_TITLE) startMission(game);
  });
}
const muteButton = document.getElementById('mute-btn');
if (muteButton) muteButton.addEventListener('click', () => input.pressed.add('KeyM'));
const pauseButton = document.getElementById('pause-btn');
if (pauseButton) pauseButton.addEventListener('click', () => input.pressed.add('KeyP'));

/** Paint one staged screenshot scene and announce it is ready. */
function runShot(name) {
  stageShot(name, game);
  // The map scene centres on the star, not the ship — leave its camera alone.
  if (name !== 'map') updateCamera(game.renderer, game.ship, 1);
  let painted = 0;
  function paint() {
    drawGame(game);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

/** The live game loop. */
function runGame() {
  showTitle(game);
  let accumulator = 0;
  let last = performance.now();
  let frames = 0;

  function frame(now) {
    const elapsed = Math.min(MAX_FRAME, (now - last) / 1000);
    last = now;
    const actions = actionInput(input);
    const flight = flightInput(input);

    if (game.screen === SCREEN_TITLE && (actions.scanPressed || actions.surveyPressed || actions.restartPressed || input.pressed.has('Enter'))) {
      startMission(game);
    } else if ((game.screen === SCREEN_COMPLETE || game.screen === SCREEN_FAILED) && actions.restartPressed) {
      restartMission(game, canvas, minimap);
    }
    handleMetaKeys(game, input, actions);

    if (game.screen === SCREEN_PLAY) {
      accumulator += elapsed;
      while (accumulator >= STEP) {
        stepGame(game, flight, actions, STEP);
        accumulator -= STEP;
        if (game.screen !== SCREEN_PLAY) break;
      }
    }

    updateCamera(game.renderer, game.ship, elapsed);
    drawGame(game);
    clearPressed(input);
    frames += 1;
    if (frames === 5) window.__gameReady = true;
    requestAnimationFrame(frame);
  }

  // Audio needs a gesture first; unlock it on the first click or key.
  const unlock = () => ensureAudio(game.audio);
  window.addEventListener('pointerdown', unlock, { once: true });
  window.addEventListener('keydown', unlock, { once: true });
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
