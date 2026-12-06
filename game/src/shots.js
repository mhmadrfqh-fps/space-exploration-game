// Screenshot scenes: the game playing itself, for real.
//
// Each scene runs the same rules forward from a fresh mission with a simple
// autopilot — steer at the nearest uncharted body, scan it, survey it, move
// on — for a fixed number of steps at a fixed seed. The frame is what a short
// game really looks like, and the same seed always gives the same frame.
//
// ?shot=cover|scan|survey|map (with &seed=N) stages that scene instead of
// running the loop, paints it twice and sets window.__shotReady.

import { MISSION_SECONDS, STEP } from './config.js';
import { bodyPosition } from './system.js';
import { DISCOVERY_CHAINS } from './chains.js';
import { distanceTo, turnToward } from './ship.js';
import { nearestDockable, nearestScannable } from './scan.js';
import { stepGame, SCREEN_PLAY } from './game.js';

const SAMPLE = STEP;

/** Steer at a point: turn, thrust, brake and boost like a pilot would.
 * Leads the target along its orbit so the skiff intercepts it instead of
 * chasing it, and brakes early when fast — the stopping distance grows
 * with speed, so the brake point does too. */
function flyToward(game, goal) {
  const { ship, system } = game;
  const t = system.time;
  const now = bodyPosition(goal, t);
  const distNow = Math.hypot(now.x - ship.x, now.y - ship.y);
  const lead = Math.min(3, distNow / 300);
  const p = bodyPosition(goal, t + lead);
  game.target = goal;
  const dist = Math.hypot(p.x - ship.x, p.y - ship.y);
  const rotate = turnToward(ship, p.x, p.y);
  const speed = Math.hypot(ship.vx, ship.vy);
  const facing = Math.abs(rotate) === 0;
  const brakeDist = 120 + speed * 0.9;
  const thrust = facing && (dist > brakeDist + 60 || speed < 180);
  const reverse = dist < brakeDist && speed > 120;
  return {
    flight: { rotate, thrust, reverse, boost: facing && dist > 1500 && speed < 350 },
    actions: { scanPressed: false, surveyPressed: false },
  };
}

/** Hold near-still while a channel runs: gentle counter-thrust only. */
function holdStill(game) {
  const speed = Math.hypot(game.ship.vx, game.ship.vy);
  return {
    flight: { rotate: 0, thrust: false, reverse: speed > 60, boost: false },
    actions: { scanPressed: false, surveyPressed: false },
  };
}

/**
 * Pick what the autopilot wants this step: fly, scan, survey or pit-stop.
 * The default pilot charts first: surveys only buy fuel when the tanks run
 * low, because the win is the chart, not the ledger. `surveyHappy` makes
 * the pilot survey whenever it can, for the survey screenshot scene.
 */
function autopilot(game, surveyHappy = false) {
  const { ship, system, survey } = game;
  const t = system.time;
  if (survey.mode) return holdStill(game);

  // Pit stop: low fuel or a battered hull and credits to spend — fly to
  // Depot Halcyon and dock. The dock buys fuel and repairs at once.
  const depot = system.stations.find((body) => body.id === 'depot');
  if ((ship.fuel < 30 || ship.hull < 45) && game.credits >= 5) {
    const dp = bodyPosition(depot, t);
    if (distanceTo(ship, dp.x, dp.y) - depot.radius < 300) {
      return {
        flight: { rotate: 0, thrust: false, reverse: false, boost: false },
        actions: { scanPressed: false, surveyPressed: true },
      };
    }
    return flyToward(game, depot);
  }

  const scan = nearestScannable(ship, system, t);
  if (scan) {
    return {
      flight: { rotate: 0, thrust: false, reverse: false, boost: false },
      actions: { scanPressed: true, surveyPressed: false },
    };
  }
  // A chain trigger already charted but never surveyed still owes a secret:
  // fly back to it and survey it once. The Vault and the Tidepool are
  // worth the detour — without them the chart can never reach 100%.
  for (const chain of DISCOVERY_CHAINS) {
    if (chain.act !== 'surveyed') continue;
    const trigger = system.chartables.find((b) => b.id === chain.trigger);
    const target = system.chartables.find((b) => b.id === chain.reveals);
    if (!trigger || !trigger.scanned || !target || !target.hidden) continue;
    const tp = bodyPosition(trigger, t);
    if (distanceTo(ship, tp.x, tp.y) - trigger.radius < 300) {
      return {
        flight: { rotate: 0, thrust: false, reverse: false, boost: false },
        actions: { scanPressed: false, surveyPressed: true },
      };
    }
    return flyToward(game, trigger);
  }
  const dock = nearestDockable(ship, system, t);
  if (dock && dock.scanned && dock.yieldLeft > 0) {
    // A chain trigger is worth one survey the moment the skiff is beside
    // it: surveying Kess marks the Vault, surveying Pell answers the
    // Tidepool. Otherwise a survey only buys fuel when the tanks run low.
    const chain = DISCOVERY_CHAINS.find((c) => c.trigger === dock.id && c.act === 'surveyed');
    const target = chain && system.chartables.find((b) => b.id === chain.reveals);
    if ((chain && target && target.hidden) || surveyHappy || ship.fuel < 30) {
      return {
        flight: { rotate: 0, thrust: false, reverse: false, boost: false },
        actions: { scanPressed: false, surveyPressed: true },
      };
    }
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
  return flyToward(game, goal);
}

/** Run the mission forward `seconds` under the autopilot. */
function simulate(game, seconds, surveyHappy = false) {
  const steps = Math.floor(seconds / SAMPLE);
  for (let i = 0; i < steps; i += 1) {
    const { flight, actions } = autopilot(game, surveyHappy);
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
    // Fly until a survey channel is running on a charted world: this scene
    // uses the survey-happy pilot, which stops to survey whenever it can.
    simulate(game, 70, true);
    if (game.survey.mode !== 'survey') simulate(game, 40, true);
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
  } else if (name === 'win') {
    // Fly the whole mission under the autopilot and report how it ends:
    // the frame the test harness reads is window.__win.
    for (let t = 0; t < MISSION_SECONDS; t += 5) {
      simulate(game, 5);
      if (game.screen !== SCREEN_PLAY) break;
    }
    window.__win = {
      screen: game.screen,
      chart: game.chartPercent,
      credits: game.credits,
      samples: game.samples,
      score: game.score,
      timeLeft: Math.round(game.timeLeft),
      reason: game.failReason,
      remaining: game.system.chartables.filter((b) => !b.scanned).map((b) => b.id + (b.hidden ? '(hidden)' : '')),
    };
    return { screen: game.screen };
  } else if (name === 'cover') {
    // A busy mid-game framed wide: the skiff and its wake, the worlds
    // around it and their orbit arcs in one frame, the log full, often a
    // channel running — the whole game at a glance.
    simulate(game, 100);
    game.renderer.camera.zoom = 0.5;
    game.renderer.camera.wantZoom = 0.5;
  } else {
    simulate(game, 95);
  }
  // Point the camera at the ship and settle it.
  game.renderer.camera.x = game.ship.x;
  game.renderer.camera.y = game.ship.y;
  return { screen: SCREEN_PLAY };
}
