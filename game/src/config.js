// Vela Survey — every tuning number in one place.
//
// The world is a star system measured in kilometres-ish "units" around a
// central star. The camera follows the survey skiff; the renderer scales the
// 1280x720 view to the window, so no rule here depends on screen size.

export const VIEW = { width: 1280, height: 720 };

/** Fixed simulation step, in seconds: 60 updates a second whatever the display rate. */
export const STEP = 1 / 60;

/** The mission clock, in seconds: chart the whole Reach before it runs out. */
export const MISSION_SECONDS = 480;

/** How far a scan reaches from the ship, in world units. */
export const SCAN_RANGE = 340;
/** How close the ship must be to survey a body or dock at a station. */
export const DOCK_RANGE = 300;
/** Seconds a scan channel takes, and a survey channel takes. */
export const SCAN_SECONDS = 2.5;
export const SURVEY_SECONDS = 4;

/** The skiff's handling: acceleration, top speed, turn rate, drag. */
export const SHIP = {
  radius: 14,
  accel: 360,
  reverseAccel: 200,
  boostAccel: 700,
  maxSpeed: 600,
  turnRate: 3.4,
  drag: 0.35,
  hull: 100,
  fuel: 100,
  fuelBurnThrust: 1.5,
  fuelBurnBoost: 3.8,
  fuelBurnScan: 2,
};

/** Hull lost on an asteroid hit, and how long the ship is safe after one. */
export const ASTEROID_HIT = 6;
export const HIT_GRACE_SECONDS = 1.2;
/** Hull lost per second while flying too close to the star. */
export const STAR_HEAT_PER_SECOND = 6;
export const STAR_HEAT_RADIUS = 560;

/** Fuel the skiff scoops per second while skimming the gas giant. */
export const SCOOP_PER_SECOND = 7;
/** Credits a unit of fuel costs at the depot, and a hull point costs to repair. */
export const FUEL_PRICE = 0.5;
export const REPAIR_PRICE = 0.8;

/** How many credits the skiff starts with, and how much charting is worth. */
export const START_CREDITS = 40;
export const CHART_POINTS_PER_BODY = 100;

/** The palette of the fiction: deep-space ink, starlight amber, signal cyan. */
export const COLORS = {
  ink: '#070b16',
  panel: 'rgba(8, 14, 28, 0.82)',
  panelEdge: 'rgba(120, 180, 255, 0.28)',
  text: '#dfe9ff',
  dim: '#8fa3c8',
  amber: '#ffb454',
  cyan: '#6ee7ff',
  green: '#7dffb0',
  red: '#ff6b6b',
  fuel: '#ffb454',
  hull: '#7dffb0',
};

/** The keys the game listens to. */
export const KEYS = {
  thrust: ['KeyW', 'ArrowUp'],
  reverse: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  boost: ['ShiftLeft', 'ShiftRight'],
  scan: ['KeyE'],
  survey: ['Space'],
  pause: ['KeyP', 'Escape'],
  mute: ['KeyM'],
  restart: ['KeyR'],
  zoomIn: ['KeyZ'],
  zoomOut: ['KeyX'],
};
