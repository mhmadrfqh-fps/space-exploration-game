// The HUD: the DOM panels around the canvas.
//
// Top bar: fuel, hull, credits, chart, mission clock. Right panel: the
// ship's log and the current target, with Scan and Survey buttons the mouse
// can press. Overlays: title, pause, mission complete and mission failed.
// The HUD never touches the canvas; the renderer never touches the DOM.

import { COLORS } from './config.js';

/** Grab every HUD element by id; returns nulls where the page lacks one. */
export function createHud() {
  const byId = (id) => document.getElementById(id);
  return {
    fuelFill: byId('fuel-fill'),
    fuelText: byId('fuel-text'),
    hullFill: byId('hull-fill'),
    hullText: byId('hull-text'),
    creditsText: byId('credits-text'),
    chartText: byId('chart-text'),
    chartFill: byId('chart-fill'),
    timeText: byId('time-text'),
    samplesText: byId('samples-text'),
    logList: byId('log-list'),
    targetName: byId('target-name'),
    targetInfo: byId('target-info'),
    targetHint: byId('target-hint'),
    scanButton: byId('scan-btn'),
    surveyButton: byId('survey-btn'),
    toast: byId('toast'),
    overlay: byId('overlay'),
    overlayTitle: byId('overlay-title'),
    overlayBody: byId('overlay-body'),
    overlayHint: byId('overlay-hint'),
    speedText: byId('speed-text'),
    muteButton: byId('mute-btn'),
    pauseButton: byId('pause-btn'),
    entries: [],
  };
}

/** Format seconds as M:SS. */
export function formatTime(seconds) {
  const total = Math.max(0, Math.ceil(seconds));
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${minutes}:${rest < 10 ? '0' : ''}${rest}`;
}

function setWidth(element, percent) {
  if (element) element.style.width = `${Math.max(0, Math.min(100, percent))}%`;
}

function setText(element, text) {
  if (element && element.textContent !== text) element.textContent = text;
}

/** Refresh the top bar from the live game state. */
export function updateHud(hud, game) {
  const { ship, credits, samples } = game;
  setWidth(hud.fuelFill, ship.fuel);
  setText(hud.fuelText, `${Math.floor(ship.fuel)} fuel`);
  setWidth(hud.hullFill, ship.hull);
  setText(hud.hullText, `${Math.floor(ship.hull)} hull`);
  setText(hud.creditsText, `${credits} cr`);
  setText(hud.samplesText, `${samples} samples`);
  setText(hud.chartText, `${game.chartPercent}% charted`);
  setWidth(hud.chartFill, game.chartPercent);
  setText(hud.timeText, formatTime(game.timeLeft));
  setText(hud.speedText, `${Math.round(Math.hypot(ship.vx, ship.vy))} u/s`);
  if (hud.timeText) {
    hud.timeText.style.color = game.timeLeft < 60 ? COLORS.red : COLORS.text;
  }
  if (hud.fuelFill) {
    hud.fuelFill.style.background = ship.fuel < 20 ? COLORS.red : COLORS.fuel;
  }
}

/** Show the target panel for a body, or the idle hint when there is none. */
export function updateTarget(hud, game) {
  const { target } = game;
  if (!target) {
    setText(hud.targetName, 'No target');
    setText(hud.targetInfo, 'Click a planet, station or anomaly to target it.');
    setText(hud.targetHint, '');
    setButton(hud.scanButton, false, 'Scan [E]');
    setButton(hud.surveyButton, false, 'Survey [Space]');
    return;
  }
  setText(hud.targetName, target.name);
  const dist = Math.round(game.targetDistance ?? 0);
  const bits = [];
  bits.push(target.scanned ? 'Charted ✓' : 'Uncharted');
  bits.push(`${dist} u away`);
  if (target.scanned && target.yieldLeft > 0) bits.push(`${target.yieldLeft} × ${target.resource} left`);
  if (target.scanned && target.yieldLeft <= 0 && target.resourceValue > 0) bits.push('Depleted');
  if (target.kind === 'station' && target.id === 'depot') bits.push('Fuel & repairs here');
  if (target.kind === 'station' && target.id === 'relay') bits.push('Scans are faster here');
  if (target.kind === 'gas') bits.push('Skim the clouds to scoop fuel');
  setText(hud.targetInfo, bits.join(' · '));
  setText(hud.targetHint, target.note ?? '');
  const inScan = (game.targetDistance ?? Infinity) - target.radius < 340;
  const inDock = (game.targetDistance ?? Infinity) - target.radius < 300;
  setButton(hud.scanButton, !target.scanned && inScan, 'Scan [E]');
  const canSurvey = target.scanned && target.yieldLeft > 0 && inDock;
  const canDock = target.kind === 'station' && target.id === 'depot' && inDock;
  setButton(hud.surveyButton, canSurvey || canDock, canDock ? 'Dock [Space]' : 'Survey [Space]');
}

function setButton(button, enabled, label) {
  if (!button) return;
  button.disabled = !enabled;
  if (button.textContent !== label) button.textContent = label;
}

/** Add one line to the ship's log, newest on top, capped at 30 lines. */
export function addLog(hud, text, kind = 'info') {
  if (!hud.logList) return;
  const time = formatTime(hud.missionElapsed ?? 0);
  const item = document.createElement('div');
  item.className = `log-line log-${kind}`;
  item.textContent = `${time} — ${text}`;
  hud.logList.prepend(item);
  hud.entries.unshift(text);
  while (hud.logList.children.length > 30) hud.logList.removeChild(hud.logList.lastChild);
}

/** A short toast across the canvas, for discoveries that should land. */
export function showToast(hud, text, seconds = 3.5) {
  if (!hud.toast) return;
  hud.toast.textContent = text;
  hud.toast.classList.add('show');
  window.clearTimeout(hud.toast._timer);
  hud.toast._timer = window.setTimeout(() => hud.toast.classList.remove('show'), seconds * 1000);
}

/** Show a full-screen overlay (title, pause, complete, failed). */
export function showOverlay(hud, title, body, hint) {
  if (!hud.overlay) return;
  setText(hud.overlayTitle, title);
  if (hud.overlayBody) hud.overlayBody.innerHTML = body;
  setText(hud.overlayHint, hint);
  hud.overlay.classList.add('show');
}

/** Hide the overlay and return to play. */
export function hideOverlay(hud) {
  if (hud.overlay) hud.overlay.classList.remove('show');
}
