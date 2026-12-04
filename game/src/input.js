// Keyboard and mouse: the pilot's hands.
//
// The game reads a live `held` set each frame and edge-triggered `pressed`
// flags for one-shot actions (scan, survey, pause). Clicking the canvas picks
// a target body; the HUD buttons call the same actions by setting the flags
// directly, so mouse and keyboard play the same game.

import { KEYS } from './config.js';

/** Wire the listeners and return the live input state. */
export function createInput(canvas, onTargetPicked) {
  const held = new Set();
  const pressed = new Set();
  const state = {
    held,
    pressed,
    /** Where the mouse last clicked, in canvas pixels (or null). */
    click: null,
    /** The body the pilot picked by clicking, or null. */
    target: null,
  };

  function codeOf(event) {
    return event.code;
  }

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    held.add(codeOf(event));
    pressed.add(codeOf(event));
    if (KEYS.survey.includes(codeOf(event))) event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    held.delete(codeOf(event));
  });
  window.addEventListener('blur', () => {
    held.clear();
  });
  canvas.addEventListener('mousedown', (event) => {
    const rect = canvas.getBoundingClientRect();
    state.click = {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
    if (onTargetPicked) onTargetPicked(state.click);
  });

  return state;
}

/** Is any of the given codes held down right now? */
export function isHeld(input, codes) {
  return codes.some((code) => input.held.has(code));
}

/** Was any of the given codes pressed since the last frame? */
export function wasPressed(input, codes) {
  return codes.some((code) => input.pressed.has(code));
}

/** Forget the one-shot presses; call once a frame after the game reads them. */
export function clearPressed(input) {
  input.pressed.clear();
}

/** The flight controls as the ship step understands them. */
export function flightInput(input) {
  let rotate = 0;
  if (isHeld(input, KEYS.left)) rotate -= 1;
  if (isHeld(input, KEYS.right)) rotate += 1;
  return {
    rotate,
    thrust: isHeld(input, KEYS.thrust),
    reverse: isHeld(input, KEYS.reverse),
    boost: isHeld(input, KEYS.boost),
  };
}

/** The one-shot actions as the survey step understands them. */
export function actionInput(input) {
  return {
    scanPressed: wasPressed(input, KEYS.scan),
    surveyPressed: wasPressed(input, KEYS.survey),
    pausePressed: wasPressed(input, KEYS.pause),
    mutePressed: wasPressed(input, KEYS.mute),
    restartPressed: wasPressed(input, KEYS.restart),
  };
}
