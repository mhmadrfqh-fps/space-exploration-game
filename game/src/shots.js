// Screenshot scenes: the game playing itself, for real.
//
// Each scene runs the same rules forward from a fresh mission with a simple
// autopilot — steer at the nearest uncharted body, scan it, survey it, move
// on — for a fixed number of steps at a fixed seed. The frame is what a short
// game really looks like, and the same seed always gives the same frame.
//
// ?shot=cover|scan|survey|map (with &seed=N) stages that scene instead of
// running the loop, paints it twice and sets window.__shotReady.

import { STEP } from './config.js';
import { bodyPosition } from './system.js';
import { turnToward } from './ship.js';
import { nearestDockable, nearestScannable } from './scan.js';
import { stepGame, SCREEN_PLAY } from './game.js';

const SAMPLE = STEP;

/** Pick what the autopilot wants this step: fly, scan or survey. */
function autopilot(game) {
  const { ship, system, survey } = game;
  const t = system.time;
  if (survey.mode) {
    // Hold still-ish while a channel runs: gentle counter-thrust only.
    const speed = Math.hypot(ship.vx, ship.vy);
    return {
      flight: { rotate: 0, thrust: false, reverse: speed > 60, boost: false },
      actions: { scanPressed: false, surveyPressed: false },
    };
  }
  const scan = nearestScannable(ship, system, t);
  if (scan) {
    return {
      flight: { rotate: 0, thrust: false, reverse: false, boost: false },
      actions: { scanPressed: true, surveyPressed: false },
    };
  }
  const dock = nearestDockable(ship, system, t);
  if (dock && dock.scanned && dock.yieldLeft > 0) {
    return {
      flight: { rotate: 0, thrust: false, reverse: false, boost: false },
      actions: { scanPressed: false, surveyPressed: true },
    };
  }
  // Fly to the nearest uncharted body, or the nearest surveyed-out one.
  let goal = null;
  let goalDist = Infinity;
  for (const body of system.chartables) {
    if (body.hidden || body.scanned) continue;
    const p = bodyPosition(body, t);
    const d = Math.hypot(p.x - ship.x, p.y - ship.y);
    if (d < goalDist) {
      goal = body;
      goalDist = d;
    }
  }
  if (!goal) {
    for (const body of system.chartables) {
      if (body.hidden || !body.scanned || body.yieldLeft <= 0) continue;
      const p = bodyPosition(body, t);
      const d = Math.hypot(p.x - ship.x, p.y - ship.y);
      if (d < goalDist) {
        goal = body;
        goalDist = d;
      }
    }
  }
  if (!goal) {
    return {
      flight: { rotate: 0, thrust: false, reverse: false, boost: false },
      actions: { scanPressed: false, surveyPressed: false },
    };
  }
  // Keep the HUD's target panel on the world the autopilot is flying to.
  game.target = goal;
  const p = bodyPosition(goal, t);
  const dist = Math.hypot(p.x - ship.x, p.y - ship.y);
  const rotate = turnToward(ship, p.x, p.y);
  const speed = Math.hypot(ship.vx, ship.vy);
  const facing = Math.abs(rotate) === 0;
  // Brake when close and fast; boost on long straight runs.
  const thrust = facing && (dist > 420 || speed < 180);
  const reverse = dist < 380 && speed > 120;
  return {
    flight: { rotate, thrust, reverse, boost: facing && dist > 1500 && speed < 300 },
    actions: { scanPressed: false, surveyPressed: false },
  };
}

/** Run the mission forward `seconds` under the autopilot. */
function simulate(game, seconds) {
  const steps = Math.floor(seconds / SAMPLE);
  for (let i = 0; i < steps; i += 1) {
    const { flight, actions } = autopilot(game);
    const ended = stepGame(game, flight, actions, SAMPLE);
    if (ended) break;
  }
}

/**
 * Stage the named scene on a fresh game and return the screen to draw.
 * The game is left mid-play so the frame shows a living mission.
 */
export function stageShot(name, game) {
  game.screen = SCREEN_PLAY;
  game.hud.missionElapsed = 0;
  if (name === 'scan') {
    // Fly until a scan channel is running, then freeze mid-ping.
    for (let round = 0; round < 12; round += 1) {
      simulate(game, 12);
      if (game.survey.mode === 'scan' && game.survey.progress > 0.3) break;
      if (game.survey.mode === 'scan') break;
      if (game.screen !== SCREEN_PLAY) break;
    }
  } else if (name === 'survey') {
    // Fly until a survey channel is running on a charted world.
    simulate(game, 70);
    if (game.survey.mode !== 'survey') simulate(game, 40);
  } else if (name === 'map') {
    // A long flight, then pull right out and centre on the star: the whole
    // Reach — orbits, worlds and the skiff's wake — in one frame. Stop well
    // short of a finished chart so no overlay covers the map.
    simulate(game, 95);
    game.renderer.camera.x = 0;
    game.renderer.camera.y = 0;
    game.renderer.camera.zoom = 0.14;
    game.renderer.camera.wantZoom = 0.14;
    return { screen: SCREEN_PLAY };
  }
  // Cover: a busy mid-game — some worlds charted, the log full, a survey
  // or scan in progress near a planet.
  if (name !== 'scan' && name !== 'survey') simulate(game, 95);
  // Point the camera at the ship and settle it.
  game.renderer.camera.x = game.ship.x;
  game.renderer.camera.y = game.ship.y;
  return { screen: SCREEN_PLAY };
}
