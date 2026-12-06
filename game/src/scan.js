// Scanning, surveying and docking: how discoveries are made.
//
// A scan is a channel: hold still-ish inside range for SCAN_SECONDS and the
// body joins the chart. A survey is a longer channel on a charted body that
// sells its resource. Docking at the depot buys fuel and hull. Every
// discovery writes to the log and can change what comes next — the beacon
// reveals a world that was never on any chart.

import {
  CHART_POINTS_PER_BODY,
  DOCK_RANGE,
  FUEL_PRICE,
  REPAIR_PRICE,
  SCAN_RANGE,
  SCAN_SECONDS,
  SCOOP_PER_SECOND,
  SURVEY_SECONDS,
} from './config.js';
import { bodyPosition, chartDone, chartTotal } from './system.js';
import { fireDiscoveryChains } from './chains.js';
import { distanceTo } from './ship.js';

/** The survey state: what channel is running, on which body, how far along. */
export function createSurvey() {
  return { mode: null, body: null, progress: 0, seconds: 0 };
}

/** The nearest chartable body inside scan range, hidden ones excluded. */
export function nearestScannable(ship, system, t) {
  let best = null;
  let bestDist = Infinity;
  for (const body of system.chartables) {
    if (body.scanned || body.hidden) continue;
    const p = bodyPosition(body, t);
    const d = distanceTo(ship, p.x, p.y) - body.radius;
    if (d < SCAN_RANGE && d < bestDist) {
      best = body;
      bestDist = d;
    }
  }
  return best;
}

/** The nearest body the ship can dock with or survey, inside dock range. */
export function nearestDockable(ship, system, t) {
  let best = null;
  let bestDist = Infinity;
  for (const body of system.chartables) {
    if (body.hidden) continue;
    const p = bodyPosition(body, t);
    const d = distanceTo(ship, p.x, p.y) - body.radius;
    if (d < DOCK_RANGE && d < bestDist) {
      best = body;
      bestDist = d;
    }
  }
  return best;
}

/** Is the ship close enough to scoop fuel off the gas giant? */
export function nearGasGiant(ship, system, t) {
  const giant = system.planets.find((body) => body.id === 'norvane');
  if (!giant) return false;
  const p = bodyPosition(giant, t);
  return distanceTo(ship, p.x, p.y) < giant.radius + 170;
}

/** Is the ship close enough to the relay for its scan boost? */
export function nearRelay(ship, system, t) {
  const relay = system.stations.find((body) => body.id === 'relay');
  if (!relay) return false;
  const p = bodyPosition(relay, t);
  return distanceTo(ship, p.x, p.y) < relay.radius + 420;
}

/**
 * Advance the active channel one step. `events` collects what happened:
 * { type: 'scanned'|'surveyed'|'revealed'|'salvaged', body, credits }.
 * Returns nothing; the caller reads `survey.mode` to know what is running.
 */
export function stepSurvey(survey, ship, system, input, dt, events) {
  // A fresh request starts a channel, if the ship is in range of something.
  if (survey.mode === null) {
    if (input.scanPressed) {
      const body = nearestScannable(ship, system, system.time);
      if (body) {
        survey.mode = 'scan';
        survey.body = body;
        survey.progress = 0;
        survey.seconds = nearRelay(ship, system, system.time) ? SCAN_SECONDS * 0.6 : SCAN_SECONDS;
        events.push({ type: 'scanStart', body });
      }
    } else if (input.surveyPressed) {
      const body = nearestDockable(ship, system, system.time);
      if (body && body.kind === 'station' && body.id === 'depot') {
        survey.mode = 'dock';
        survey.body = body;
        survey.progress = 0;
        survey.seconds = 1.5;
        events.push({ type: 'dockStart', body });
      } else if (body && body.scanned && body.yieldLeft > 0) {
        survey.mode = 'survey';
        survey.body = body;
        survey.progress = 0;
        survey.seconds = SURVEY_SECONDS;
        events.push({ type: 'surveyStart', body });
      } else if (body && body.scanned && body.yieldLeft <= 0) {
        events.push({ type: 'depleted', body });
      }
    }
    return;
  }

  // A channel breaks if the ship drifts out of range or thrusts hard.
  const body = survey.body;
  const p = bodyPosition(body, system.time);
  const reach = survey.mode === 'scan' ? SCAN_RANGE + 60 : DOCK_RANGE + 60;
  if (distanceTo(ship, p.x, p.y) - body.radius > reach) {
    events.push({ type: 'broken', body, mode: survey.mode });
    survey.mode = null;
    survey.body = null;
    return;
  }

  survey.progress += dt / survey.seconds;
  if (survey.progress < 1) return;

  // The channel completes.
  if (survey.mode === 'scan') {
    body.scanned = true;
    events.push({ type: 'scanned', body, points: CHART_POINTS_PER_BODY });
    // A scan can spring a discovery chain: the beacon's song, and nothing
    // else a scan triggers, reveals a world that was never on any chart.
    for (const reveal of fireDiscoveryChains(system, body, 'scanned')) {
      events.push({ type: 'revealed', body: reveal.body, line: reveal.line });
    }
    if (body.id === 'marrow') {
      events.push({ type: 'salvaged', body, credits: body.resourceValue });
    }
  } else if (survey.mode === 'survey') {
    body.yieldLeft -= 1;
    events.push({ type: 'surveyed', body, credits: body.resourceValue });
    // A survey can spring a chain too: Kess's shards mark the Vault, and
    // Pell's bloom answers the Tidepool. The next move changes at once.
    for (const reveal of fireDiscoveryChains(system, body, 'surveyed')) {
      events.push({ type: 'revealed', body: reveal.body, line: reveal.line });
    }
  } else if (survey.mode === 'dock') {
    events.push({ type: 'docked', body });
  }
  survey.mode = null;
  survey.body = null;
  survey.progress = 0;
}

/** Scoop fuel while skimming the gas giant; returns fuel gained this step. */
export function stepScoop(ship, system, dt) {
  if (!nearGasGiant(ship, system, system.time)) return 0;
  const gain = Math.min(SCOOP_PER_SECOND * dt, 100 - ship.fuel);
  ship.fuel += gain;
  return gain;
}

/** Buy as much fuel as the credits allow; returns { fuel, spent }. */
export function buyFuel(ship, credits) {
  const wanted = 100 - ship.fuel;
  const affordable = Math.floor(credits / FUEL_PRICE);
  const fuel = Math.min(wanted, affordable);
  const spent = Math.round(fuel * FUEL_PRICE);
  ship.fuel += fuel;
  return { fuel, spent };
}

/** Repair as much hull as the credits allow; returns { hull, spent }. */
export function buyRepairs(ship, credits) {
  const wanted = Math.ceil(100 - ship.hull);
  const affordable = Math.floor(credits / REPAIR_PRICE);
  const hull = Math.min(wanted, affordable);
  const spent = Math.round(hull * REPAIR_PRICE);
  ship.hull += hull;
  return { hull, spent };
}

/** Chart progress as a percentage, counting hidden bodies once revealed. */
export function chartPercent(system) {
  const total = chartTotal(system);
  if (total === 0) return 0;
  return Math.round((chartDone(system) / total) * 100);
}

/** Score: chart points, credits and the time still on the clock. */
export function missionScore(system, credits, timeLeft) {
  return chartDone(system) * CHART_POINTS_PER_BODY + credits + Math.max(0, Math.floor(timeLeft));
}
