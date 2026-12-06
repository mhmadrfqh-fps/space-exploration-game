// The Halcyon Reach: one star, its planets, stations, anomalies and belts.
//
// Everything in the system is built from the seeded random stream, so a
// seed always grows the same Reach. Bodies orbit the star; their position at
// mission time `t` comes from `bodyPosition`. Nothing here draws or moves the
// ship — this file only describes the place.

import { angle, pick, range, rangeInt } from './rng.js';

/** The star everything orbits. */
export const STAR = { name: 'Aurel', radius: 260 };

/** Orbit radii of the two asteroid belts. */
export const BELTS = [
  { inner: 1680, outer: 1860, count: 80 },
  { inner: 3980, outer: 4200, count: 90 },
];

/**
 * A body worth reaching: a planet, a station or an anomaly. `kind` decides
 * how it is drawn and what a survey takes from it; `resource` is what a
 * survey sells; `yieldLeft` is how many surveys it still has in it.
 */
function makeBody(random, spec) {
  return {
    id: spec.id,
    name: spec.name,
    kind: spec.kind,
    orbitRadius: spec.orbitRadius,
    orbitAngle: spec.orbitAngle,
    orbitSpeed: spec.orbitSpeed,
    radius: spec.radius,
    colors: spec.colors,
    resource: spec.resource,
    resourceValue: spec.resourceValue,
    yieldLeft: spec.yieldLeft,
    yieldMax: spec.yieldLeft,
    scanned: false,
    hidden: spec.hidden === true,
    discoveredBy: spec.discoveredBy ?? null,
    note: spec.note,
    hint: spec.hint,
    seed: Math.floor(random() * 100000),
  };
}

/** Where a body is at mission time `t` (seconds since launch). */
export function bodyPosition(body, t) {
  const a = body.orbitAngle + body.orbitSpeed * t;
  return { x: Math.cos(a) * body.orbitRadius, y: Math.sin(a) * body.orbitRadius };
}

/** Build the whole system from the random stream. */
export function buildSystem(random) {
  const planets = [
    makeBody(random, {
      id: 'thale', name: 'Thale', kind: 'rock', orbitRadius: 980, orbitAngle: angle(random),
      orbitSpeed: 0.011, radius: 46, colors: ['#b0723f', '#7d4f2c', '#d9a06a'],
      resource: 'ferrous ore', resourceValue: 18, yieldLeft: 3,
      note: 'Rust-red highlands, rich in ferrous ore.',
      hint: 'The surveyor notes Thale’s ore veins run deep — worth a second pass.',
    }),
    makeBody(random, {
      id: 'ember', name: 'Ember', kind: 'lava', orbitRadius: 1080, orbitAngle: angle(random),
      orbitSpeed: 0.0102, radius: 42, colors: ['#d94f2a', '#7d1f0e', '#ffb36a'],
      resource: 'magma crystals', resourceValue: 34, yieldLeft: 2,
      note: 'A young world, still cooling. Rivers of lava light the dark side.',
      hint: 'Ember’s crystals grow in the cooling flows — hot, heavy, valuable.',
    }),
    makeBody(random, {
      id: 'ibris', name: 'Ibris', kind: 'ice', orbitRadius: 1480, orbitAngle: angle(random),
      orbitSpeed: 0.0085, radius: 40, colors: ['#cfe9ff', '#8fb8d9', '#ffffff'],
      resource: 'water ice', resourceValue: 14, yieldLeft: 3,
      note: 'A bright iceball, cracked like old porcelain.',
      hint: 'Ibris’s ice is clean enough to drink — and to sell.',
    }),
    makeBody(random, {
      id: 'kess', name: 'Kess', kind: 'desert', orbitRadius: 1980, orbitAngle: angle(random),
      orbitSpeed: 0.0068, radius: 52, colors: ['#d9b36a', '#a67c3d', '#f2d492'],
      resource: 'relic shards', resourceValue: 26, yieldLeft: 2,
      note: 'Dune seas hide the shards of something older than the Reach.',
      hint: 'A shard pattern on Kess points outward, toward Ostara’s orbit.',
    }),
    makeBody(random, {
      id: 'norvane', name: 'Norvane', kind: 'gas', orbitRadius: 2560, orbitAngle: angle(random),
      orbitSpeed: 0.0052, radius: 96, colors: ['#e8c98a', '#c98f4e', '#f4e3b2'],
      resource: 'helium-3', resourceValue: 22, yieldLeft: 3,
      note: 'A banded giant. Skim its upper clouds to scoop free fuel.',
      hint: 'Norvane’s clouds are thick with fuel — fly close and scoop.',
    }),
    makeBody(random, {
      id: 'vey', name: 'Vey', kind: 'tundra', orbitRadius: 2710, orbitAngle: angle(random),
      orbitSpeed: 0.0049, radius: 48, colors: ['#9fd8c8', '#4a8a7a', '#e8fff4'],
      resource: 'cryo spores', resourceValue: 24, yieldLeft: 2,
      note: 'Frozen plains under a green aurora. Spores drift in the thin air.',
      hint: 'Vey’s spores glow when the aurora flares — easy to spot, hard to catch.',
    }),
    makeBody(random, {
      id: 'pell', name: 'Pell', kind: 'ocean', orbitRadius: 3160, orbitAngle: angle(random),
      orbitSpeed: 0.0042, radius: 58, colors: ['#3f7fb8', '#2c5a86', '#7fb8d9'],
      resource: 'xenobloom', resourceValue: 30, yieldLeft: 2,
      note: 'One endless ocean. Something glows beneath the waves.',
      hint: 'Pell’s bloom pulses in a rhythm — the same rhythm the beacon sings.',
    }),
    makeBody(random, {
      id: 'ostara', name: 'Ostara', kind: 'barren', orbitRadius: 3760, orbitAngle: angle(random),
      orbitSpeed: 0.0034, radius: 44, colors: ['#9a9a92', '#6e6e66', '#c4c4b8'],
      resource: 'rare earths', resourceValue: 16, yieldLeft: 3,
      note: 'Grey and cratered. A dead world with a live secret.',
      hint: 'Ostara’s craters are too regular — something was built here once.',
    }),
    makeBody(random, {
      id: 'hollow', name: 'The Hollow', kind: 'hollow', orbitRadius: 4380, orbitAngle: angle(random),
      orbitSpeed: 0.0028, radius: 36, colors: ['#5a4a7d', '#3d3258', '#8a76b8'],
      resource: 'void crystal', resourceValue: 60, yieldLeft: 1,
      note: 'A world that was never on any chart — until the beacon sang.',
      hint: 'Void crystal, one load only. The Reach keeps one secret at a time.',
      hidden: true, discoveredBy: 'beacon',
    }),
    makeBody(random, {
      id: 'astraeus', name: 'Astraeus', kind: 'crystal', orbitRadius: 4680, orbitAngle: angle(random),
      orbitSpeed: 0.0025, radius: 40, colors: ['#b78aff', '#6a3fb8', '#ead9ff'],
      resource: 'star shards', resourceValue: 40, yieldLeft: 1,
      note: 'A world of grown crystal, singing faintly in the dark.',
      hint: 'Astraeus sings at the same pitch as the beacon — the Reach hums as one.',
    }),
  ];

  const stations = [
    makeBody(random, {
      id: 'depot', name: 'Depot Halcyon', kind: 'station', orbitRadius: 1240, orbitAngle: angle(random),
      orbitSpeed: 0.009, radius: 34, colors: ['#ffb454', '#8a5a1d', '#ffe0a8'],
      resource: 'fuel & repairs', resourceValue: 0, yieldLeft: 0,
      note: 'The only fuel dock in the Reach. Fuel and hull repairs, for credits.',
      hint: 'Dock at the depot when the tanks run low — credits buy fuel.',
    }),
    makeBody(random, {
      id: 'relay', name: 'Relay Vela', kind: 'station', orbitRadius: 2920, orbitAngle: angle(random),
      orbitSpeed: 0.0048, radius: 26, colors: ['#6ee7ff', '#2c7a8a', '#c8f4ff'],
      resource: 'chart data', resourceValue: 0, yieldLeft: 0,
      note: 'An old listening post. It steadies the skiff’s scanners.',
      hint: 'Near the relay, scans finish faster and reach further.',
    }),
  ];

  const anomalies = [
    makeBody(random, {
      id: 'beacon', name: 'Whisper Beacon', kind: 'anomaly', orbitRadius: 3560, orbitAngle: angle(random),
      orbitSpeed: 0.0038, radius: 22, colors: ['#c98aff', '#7d3fb8', '#ead9ff'],
      resource: 'signal', resourceValue: 0, yieldLeft: 0,
      note: 'A signal with no sender, repeating a set of coordinates.',
      hint: 'The beacon repeats coordinates — something is out there, uncharted.',
    }),
    makeBody(random, {
      id: 'marrow', name: 'Derelict Marrow', kind: 'anomaly', orbitRadius: 2240, orbitAngle: angle(random),
      orbitSpeed: 0.006, radius: 30, colors: ['#b8b0a0', '#6e675a', '#e8e0cc'],
      resource: 'salvage', resourceValue: 45, yieldLeft: 1,
      note: 'A dead hauler, holds still holding. Its manifest is worth credits.',
      hint: 'The Marrow’s hold is intact — one good salvage run in it.',
    }),
    makeBody(random, {
      id: 'sable', name: 'Comet Sable', kind: 'comet', orbitRadius: 3380, orbitAngle: angle(random),
      orbitSpeed: 0.016, radius: 18, colors: ['#aee9ff', '#5a8ab8', '#ffffff'],
      resource: 'comet ice', resourceValue: 20, yieldLeft: 2,
      note: 'A fast comet, bright as a cut gem. Catch it while it passes.',
      hint: 'Sable will not wait — it crosses the Reach and is gone.',
    }),
    makeBody(random, {
      id: 'rift', name: 'The Rift', kind: 'rift', orbitRadius: 3050, orbitAngle: angle(random),
      orbitSpeed: 0.0044, radius: 26, colors: ['#3a2a5e', '#140d2a', '#8a76ff'],
      resource: 'rift data', resourceValue: 0, yieldLeft: 0,
      note: 'A tear in the dark that drinks starlight. The chart wants it mapped.',
      hint: 'The Rift bends every scan near it — chart it, then move on.',
    }),
    makeBody(random, {
      id: 'vault', name: 'Vault of Kess', kind: 'anomaly', orbitRadius: 2120, orbitAngle: angle(random),
      orbitSpeed: 0.0062, radius: 24, colors: ['#ffd67a', '#8a5a1d', '#fff3cf'],
      resource: 'vault cache', resourceValue: 80, yieldLeft: 1,
      note: 'A buried cache the shard pattern pointed at — one haul, then empty.',
      hint: 'The shards on Kess were a map. The Vault is what they marked.',
      hidden: true, discoveredBy: 'kess',
    }),
    makeBody(random, {
      id: 'tidepool', name: 'Tidepool', kind: 'anomaly', orbitRadius: 3300, orbitAngle: angle(random),
      orbitSpeed: 0.0039, radius: 22, colors: ['#4fd8c8', '#1d6a5e', '#d8fff4'],
      resource: 'abyssal pearl', resourceValue: 50, yieldLeft: 1,
      note: 'A still pool in the dark that glows with the bloom’s rhythm.',
      hint: 'Pell’s bloom pulses — and something far out pulses back.',
      hidden: true, discoveredBy: 'pell',
    }),
  ];

  // Asteroids: fixed stones on the two belts, each drifting slowly around.
  const asteroids = [];
  for (const belt of BELTS) {
    for (let i = 0; i < belt.count; i += 1) {
      const radius = range(random, belt.inner, belt.outer);
      asteroids.push({
        orbitRadius: radius,
        orbitAngle: angle(random),
        orbitSpeed: range(random, 0.0016, 0.0032) * (random() < 0.5 ? 1 : -1),
        size: range(random, 7, 22),
        spin: range(random, -0.4, 0.4),
        seed: Math.floor(random() * 100000),
      });
    }
  }

  // Nebula clouds: soft colour washes that hang behind the map.
  const nebulae = [];
  for (let i = 0; i < 4; i += 1) {
    nebulae.push({
      x: range(random, -4200, 4200),
      y: range(random, -4200, 4200),
      radius: range(random, 900, 1600),
      color: pick(random, ['#274b7a', '#4a2a6e', '#1d5a4a', '#6e3a2a']),
      alpha: range(random, 0.10, 0.16),
    });
  }

  const chartables = [...planets, ...stations, ...anomalies];
  return { planets, stations, anomalies, chartables, asteroids, nebulae };
}

/** Bodies the chart still owes: every chartable that is not hidden or scanned. */
export function chartTotal(system) {
  return system.chartables.length;
}

export function chartDone(system) {
  return system.chartables.filter((body) => body.scanned).length;
}

/** Every hidden body a discovery can reveal, if any. */
export function hiddenBodies(system) {
  return system.chartables.filter((body) => body.hidden);
}

/** The one hidden body a discovery can reveal, if any. */
export function hiddenBody(system) {
  return system.chartables.find((body) => body.hidden) ?? null;
}
