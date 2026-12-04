// The survey skiff Kestrel: thrust, drift, fuel and hull.
//
// The ship flies with real inertia — thrust adds velocity, nothing stops it
// but drag — so every burn is a decision about fuel and stopping distance.
// Gravity from the star (and a little from the gas giant) bends long coasts.

import { SHIP, STAR_HEAT_PER_SECOND, STAR_HEAT_RADIUS, STEP } from './config.js';
import { bodyPosition } from './system.js';

/** A fresh skiff, parked beside the depot at the edge of the Reach. */
export function createShip(startX, startY) {
  return {
    x: startX,
    y: startY,
    vx: 0,
    vy: 0,
    heading: -Math.PI / 2,
    fuel: SHIP.fuel,
    hull: SHIP.hull,
    thrusting: false,
    boosting: false,
    grace: 0,
    heatWarning: false,
  };
}

/** Clamp a value into [min, max]. */
function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

/**
 * One fixed step of flight. `input` carries the pilot's hands: rotate -1/0/1,
 * thrust, reverse, boost. Returns a small report of what happened this step
 * (fuel spent, heat taken) for the log and the sound.
 */
export function stepShip(ship, input, system, dt) {
  const report = { fuelSpent: 0, heat: 0, scooping: false };

  ship.heading += input.rotate * SHIP.turnRate * dt;
  ship.grace = Math.max(0, ship.grace - dt);

  const forwardX = Math.cos(ship.heading);
  const forwardY = Math.sin(ship.heading);
  let accel = 0;
  ship.thrusting = false;
  ship.boosting = false;
  if (input.thrust && ship.fuel > 0) {
    accel = input.boost ? SHIP.boostAccel : SHIP.accel;
    ship.thrusting = true;
    ship.boosting = input.boost;
    const burn = (input.boost ? SHIP.fuelBurnBoost : SHIP.fuelBurnThrust) * dt;
    report.fuelSpent = burn;
    ship.fuel = Math.max(0, ship.fuel - burn);
  } else if (input.reverse && ship.fuel > 0) {
    accel = -SHIP.reverseAccel;
    ship.thrusting = true;
    report.fuelSpent = SHIP.fuelBurnThrust * 0.6 * dt;
    ship.fuel = Math.max(0, ship.fuel - report.fuelSpent);
  }
  ship.vx += forwardX * accel * dt;
  ship.vy += forwardY * accel * dt;

  // The star pulls; the gas giant pulls a little too. Long coasts bend.
  const starPull = 26000;
  const distStar = Math.hypot(ship.x, ship.y) || 1;
  ship.vx += (-ship.x / distStar) * (starPull / (distStar * distStar)) * dt * 60;
  ship.vy += (-ship.y / distStar) * (starPull / (distStar * distStar)) * dt * 60;
  const giant = system.planets.find((body) => body.id === 'norvane');
  if (giant) {
    const gp = bodyPosition(giant, system.time);
    const dx = gp.x - ship.x;
    const dy = gp.y - ship.y;
    const dist = Math.hypot(dx, dy) || 1;
    if (dist > giant.radius + 40) {
      const pull = 9000 / (dist * dist);
      ship.vx += (dx / dist) * pull * dt * 60;
      ship.vy += (dy / dist) * pull * dt * 60;
    }
  }

  // Drag keeps the top speed honest; then move.
  const dragFactor = Math.exp(-SHIP.drag * dt);
  ship.vx *= dragFactor;
  ship.vy *= dragFactor;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > SHIP.maxSpeed) {
    ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
    ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
  }
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;

  // Too close to Aurel and the hull cooks.
  ship.heatWarning = distStar < STAR_HEAT_RADIUS;
  if (ship.heatWarning) {
    const heat = STAR_HEAT_PER_SECOND * dt;
    ship.hull = Math.max(0, ship.hull - heat);
    report.heat = heat;
  }
  return report;
}

/** The ship's speed in world units per second. */
export function shipSpeed(ship) {
  return Math.hypot(ship.vx, ship.vy);
}

/** Steer helper for the autopilot: which way to turn to face a point. */
export function turnToward(ship, targetX, targetY) {
  const wanted = Math.atan2(targetY - ship.y, targetX - ship.x);
  let diff = wanted - ship.heading;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  if (diff > 0.12) return 1;
  if (diff < -0.12) return -1;
  return 0;
}

/** Distance from the ship to a point. */
export function distanceTo(ship, x, y) {
  return Math.hypot(x - ship.x, y - ship.y);
}

export { clamp, STEP };
