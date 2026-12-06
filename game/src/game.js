// Vela Survey — the game itself: state, rules and the one loop.
//
// The game owns the mission: the clock, the credits, the chart, the win and
// the loss. It asks the ship to fly, the survey to channel, the renderer to
// paint and the HUD to report. A mission ends when the Reach is fully
// charted (complete), the clock runs out, the hull breaks, or the skiff is
// stranded with no fuel and no way to buy or scoop more.

import {
  ASTEROID_HIT,
  HIT_GRACE_SECONDS,
  MISSION_SECONDS,
  SCAN_RANGE,
  DOCK_RANGE,
  STEP,
} from './config.js';
import { buildSystem, bodyPosition, chartTotal } from './system.js';
import { createShip, stepShip, turnToward, distanceTo } from './ship.js';
import {
  buyFuel,
  buyRepairs,
  chartPercent,
  createSurvey,
  missionScore,
  nearGasGiant,
  nearestDockable,
  nearestScannable,
  stepScoop,
  stepSurvey,
} from './scan.js';
import {
  createRenderer,
  drawWorld,
  prepareArt,
  spawnDiscoveryBurst,
  spawnScanPing,
  spawnThrust,
  toWorld,
  updateCamera,
} from './render.js';
import {
  addLog,
  createHud,
  formatTime,
  hideOverlay,
  showOverlay,
  showToast,
  updateHud,
  updateTarget,
} from './hud.js';
import {
  createAudio,
  ensureAudio,
  playAlarm,
  playDiscovery,
  playDock,
  playError,
  playScan,
  playSurvey,
  setThrustSound,
  toggleMute,
} from './audio.js';
import { actionInput, clearPressed, createInput, flightInput } from './input.js';
import { createRandom } from './rng.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_COMPLETE = 'complete';
export const SCREEN_FAILED = 'failed';

/** A fresh mission: the system, the skiff, the ledger and the clock. */
export function createGame(canvas, minimap, seed) {
  const random = createRandom(seed);
  const system = buildSystem(random);
  system.time = 0;
  const depot = system.stations.find((body) => body.id === 'depot');
  const depotPos = bodyPosition(depot, 0);
  const ship = createShip(depotPos.x + 220, depotPos.y + 160);
  const renderer = createRenderer(canvas, minimap);
  prepareArt(renderer, system);
  renderer.camera.x = ship.x;
  renderer.camera.y = ship.y;
  const game = {
    seed,
    system,
    ship,
    survey: createSurvey(),
    renderer,
    hud: createHud(),
    audio: createAudio(),
    screen: SCREEN_TITLE,
    credits: 40,
    samples: 0,
    timeLeft: MISSION_SECONDS,
    chartPercent: 0,
    target: null,
    targetDistance: null,
    score: 0,
    failReason: '',
    elapsed: 0,
    scoopNoteAt: -10,
  };
  game.chartPercent = chartPercent(system);
  return game;
}

/** The pilot clicked the canvas: pick the nearest body to that world point. */
export function pickTargetAt(game, screenPoint) {
  const world = toWorld(game.renderer, screenPoint.x, screenPoint.y);
  let best = null;
  let bestDist = Infinity;
  for (const body of game.system.chartables) {
    if (body.hidden) continue;
    const p = bodyPosition(body, game.system.time);
    const d = Math.hypot(p.x - world.x, p.y - world.y) - body.radius;
    if (d < bestDist) {
      best = body;
      bestDist = d;
    }
  }
  if (best && bestDist < 260) {
    game.target = best;
    addLog(game.hud, `Target locked: ${best.name}.`);
  } else {
    game.target = null;
  }
}

/** Start the mission from the title screen. */
export function startMission(game) {
  game.screen = SCREEN_PLAY;
  hideOverlay(game.hud);
  addLog(game.hud, 'Launch from Depot Halcyon. Chart the whole Reach before the clock runs out.');
  addLog(game.hud, 'Tip: scan uncharted bodies [E], survey charted ones [Space], scoop fuel at Norvane.');
  ensureAudio(game.audio);
}

/** Restart after a win or a loss: a fresh system from the same seed. */
export function restartMission(game, canvas, minimap) {
  const fresh = createGame(canvas, minimap, game.seed);
  Object.assign(game, fresh, { screen: SCREEN_PLAY });
  hideOverlay(game.hud);
  addLog(game.hud, 'A new launch. Same Reach, same clock — fly it better.');
  ensureAudio(game.audio);
}

/** One fixed step while the mission is running. */
export function stepGame(game, flight, actions, dt) {
  const { system, ship, survey, hud, audio } = game;
  system.time += dt;
  game.elapsed += dt;
  game.timeLeft -= dt;
  hud.missionElapsed = game.elapsed;

  // Fly.
  const report = stepShip(ship, flight, system, dt);
  if (ship.thrusting) spawnThrust(game.renderer, ship, flight.boost ? 3 : 2);
  setThrustSound(audio, ship.thrusting, flight.boost);

  // Scoop fuel off the gas giant, quietly, while skimming.
  const scooped = stepScoop(ship, system, dt);
  if (scooped > 0 && game.elapsed - game.scoopNoteAt > 8) {
    game.scoopNoteAt = game.elapsed;
    addLog(hud, 'Scooping helium-3 from Norvane’s clouds — tanks filling.');
  }

  // Asteroid hits.
  if (ship.grace <= 0) {
    for (const rock of system.asteroids) {
      const a = rock.orbitAngle + rock.orbitSpeed * system.time;
      const rx = Math.cos(a) * rock.orbitRadius;
      const ry = Math.sin(a) * rock.orbitRadius;
      if (Math.hypot(rx - ship.x, ry - ship.y) < rock.size + 12) {
        ship.hull = Math.max(0, ship.hull - ASTEROID_HIT);
        ship.grace = HIT_GRACE_SECONDS;
        game.renderer.shake = 14;
        playAlarm(audio);
        addLog(hud, `Hull strike — asteroid impact, −${ASTEROID_HIT} hull.`, 'warn');
        break;
      }
    }
  }

  // The survey channels: scan, survey, dock.
  const events = [];
  stepSurvey(survey, ship, system, actions, dt, events);
  for (const event of events) handleSurveyEvent(game, event);

  // Target tracking for the HUD and the edge arrow.
  if (game.target) {
    const p = bodyPosition(game.target, system.time);
    game.targetDistance = distanceTo(ship, p.x, p.y);
  }

  game.chartPercent = chartPercent(system);

  // Endings.
  if (game.chartPercent >= 100) return endMission(game, true, 'The Reach is fully charted.');
  if (game.timeLeft <= 0) return endMission(game, false, 'The mission clock ran out.');
  if (ship.hull <= 0) return endMission(game, false, 'The skiff broke apart.');
  // Stranded: no fuel, no credits to buy any, and not skimming the giant.
  if (ship.fuel <= 0 && game.credits < 1 && !nearGasGiant(ship, system, system.time)) {
    return endMission(game, false, 'Stranded — no fuel, no credits, no way home.');
  }
  return null;
}

/** What a survey event means for the ledger, the log and the sound. */
function handleSurveyEvent(game, event) {
  const { hud, audio, renderer } = game;
  const body = event.body;
  switch (event.type) {
    case 'scanStart':
      playScan(audio);
      spawnScanPing(renderer, game.ship.x, game.ship.y);
      addLog(hud, `Scanning ${body.name}… hold steady.`);
      break;
    case 'scanned': {
      playDiscovery(audio);
      const p = bodyPosition(body, game.system.time);
      spawnDiscoveryBurst(renderer, p.x, p.y);
      addLog(hud, `Charted: ${body.name} — ${body.note}`, 'good');
      if (body.hint) addLog(hud, body.hint);
      showToast(hud, `Discovered: ${body.name}`);
      break;
    }
    case 'revealed': {
      playDiscovery(audio);
      const rp = bodyPosition(body, game.system.time);
      spawnDiscoveryBurst(renderer, rp.x, rp.y);
      addLog(hud, `${event.line} — a new world: ${body.name}!`, 'good');
      if (body.hint) addLog(hud, body.hint);
      showToast(hud, `Hidden world revealed: ${body.name}`);
      break;
    }
    case 'salvaged':
      game.credits += event.credits;
      addLog(hud, `Salvaged the Marrow’s manifest: +${event.credits} credits.`, 'good');
      break;
    case 'surveyStart':
      playSurvey(audio);
      addLog(hud, `Surveying ${body.name} for ${body.resource}…`);
      break;
    case 'surveyed':
      game.credits += event.credits;
      game.samples += 1;
      playDiscovery(audio);
      addLog(hud, `Surveyed ${body.name}: +${event.credits} credits of ${body.resource}.`, 'good');
      break;
    case 'depleted':
      playError(audio);
      addLog(hud, `${body.name} is tapped out — nothing left to survey.`, 'warn');
      break;
    case 'broken':
      playError(audio);
      addLog(hud, `Lost the lock on ${body.name} — drifted out of range.`, 'warn');
      break;
    case 'dockStart':
      playDock(audio);
      addLog(hud, 'Docking at Depot Halcyon…');
      break;
    case 'docked': {
      const fuel = buyFuel(game.ship, game.credits);
      game.credits -= fuel.spent;
      const repairs = buyRepairs(game.ship, game.credits);
      game.credits -= repairs.spent;
      playDock(audio);
      addLog(hud, `Docked. Fuel +${fuel.fuel} (−${fuel.spent} cr), hull +${repairs.hull} (−${repairs.spent} cr).`, 'good');
      break;
    }
    default:
      break;
  }
}

/** Close the mission, win or lose, and show the overlay. */
function endMission(game, won, reason) {
  const { hud } = game;
  game.screen = won ? SCREEN_COMPLETE : SCREEN_FAILED;
  game.failReason = reason;
  game.score = missionScore(game.system, game.credits, game.timeLeft);
  setThrustSound(game.audio, false, false);
  if (won) {
    playDiscovery(game.audio);
    showOverlay(
      hud,
      'MISSION COMPLETE',
      `<p>${reason}</p><p>Chart: <b>${game.chartPercent}%</b> · Credits: <b>${game.credits}</b> · ` +
        `Samples: <b>${game.samples}</b> · Time left: <b>${formatTime(game.timeLeft)}</b></p>` +
        `<p>Final score: <b>${game.score}</b></p>`,
      'Press R to fly again.',
    );
    addLog(hud, `Mission complete! Final score ${game.score}.`, 'good');
  } else {
    playAlarm(game.audio);
    showOverlay(
      hud,
      'MISSION FAILED',
      `<p>${reason}</p><p>Chart: <b>${game.chartPercent}%</b> · Credits: <b>${game.credits}</b> · ` +
        `Samples: <b>${game.samples}</b></p><p>Final score: <b>${game.score}</b></p>`,
      'Press R to fly again.',
    );
    addLog(hud, `Mission failed — ${reason}`, 'warn');
  }
  return game.screen;
}

/** The title overlay: the fiction, the goal and the controls. */
export function showTitle(game) {
  showOverlay(
    game.hud,
    'VELA SURVEY',
    `<p>Chart the Halcyon Reach before the clock runs out. ` +
      `Ten worlds, two stations, six anomalies — and three worlds that are not on any chart.</p>` +
      `<p><b>W A S D</b> thrust &amp; turn · <b>Shift</b> boost · <b>E</b> scan · <b>Space</b> survey / dock · ` +
      `<b>Click</b> a body to target it · <b>Z / X</b> zoom · <b>P</b> pause · <b>M</b> mute</p>` +
      `<p>Fuel burns with every thrust. Scoop free fuel at Norvane, buy it at Depot Halcyon. ` +
      `Scans chart the Reach; surveys sell what you find.</p>`,
    'Press Enter or click Launch to begin.',
  );
}

/** Draw the current frame and refresh the HUD. */
export function drawGame(game) {
  drawWorld(game.renderer, game);
  updateHud(game.hud, game);
  updateTarget(game.hud, game);
}

/** Handle the one-shot keys that are not flight: pause, mute, restart, zoom. */
export function handleMetaKeys(game, input, actions) {
  const { renderer } = game;
  if (actions.mutePressed) {
    const muted = toggleMute(game.audio);
    addLog(game.hud, muted ? 'Sound muted.' : 'Sound on.');
  }
  if (game.screen === SCREEN_PLAY && actions.pausePressed) {
    game.screen = SCREEN_PAUSED;
    setThrustSound(game.audio, false, false);
    showOverlay(game.hud, 'PAUSED', '<p>The skiff holds position. The Reach waits.</p>', 'Press P to resume.');
    return;
  }
  if (game.screen === SCREEN_PAUSED && actions.pausePressed) {
    game.screen = SCREEN_PLAY;
    hideOverlay(game.hud);
    return;
  }
  if ((game.screen === SCREEN_COMPLETE || game.screen === SCREEN_FAILED) && actions.restartPressed) {
    return;
  }
  if (input.held.has('KeyZ')) renderer.camera.wantZoom = Math.min(1.7, renderer.camera.wantZoom + 0.02);
  if (input.held.has('KeyX')) renderer.camera.wantZoom = Math.max(0.42, renderer.camera.wantZoom - 0.02);
}

/** The nearest body the pilot could scan or survey right now (for hints). */
export function nearbyBody(game) {
  const { ship, system } = game;
  const scan = nearestScannable(ship, system, system.time);
  if (scan) return { body: scan, action: 'scan' };
  const dock = nearestDockable(ship, system, system.time);
  if (dock) return { body: dock, action: dock.id === 'depot' ? 'dock' : 'survey' };
  return null;
}

export { STEP, SCAN_RANGE, DOCK_RANGE, turnToward };
