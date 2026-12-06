// The painter: everything the pilot sees on the canvas.
//
// The world is drawn in world space through a camera that follows the skiff;
// the starfield parallaxes behind it and the nebulae wash the background.
// Planets are pre-rendered once to offscreen canvases (bands, craters, rings)
// so each frame is cheap. The HUD lives in the DOM; this file only paints
// the canvas, plus the small minimap in the corner.

import { COLORS, STAR_HEAT_RADIUS, VIEW } from './config.js';
import { bodyPosition } from './system.js';
import { createRandom, range } from './rng.js';
import { STAR } from './system.js';

/** Build the renderer for a canvas and a minimap canvas. */
export function createRenderer(canvas, minimap) {
  const ctx = canvas.getContext('2d');
  const mapCtx = minimap ? minimap.getContext('2d') : null;
  const random = createRandom(424242);
  const starLayers = [];
  for (let layer = 0; layer < 3; layer += 1) {
    const stars = [];
    const count = 90 + layer * 60;
    for (let i = 0; i < count; i += 1) {
      stars.push({
        x: range(random, 0, 2400),
        y: range(random, 0, 1600),
        size: range(random, 0.6, 1.6 + layer * 0.5),
        twinkle: range(random, 0, Math.PI * 2),
      });
    }
    starLayers.push({ factor: 0.12 + layer * 0.14, stars });
  }
  return {
    ctx,
    mapCtx,
    canvas,
    minimap,
    starLayers,
    planetArt: new Map(),
    asteroidArt: new Map(),
    particles: [],
    scanPings: [],
    shake: 0,
    time: 0,
    camera: { x: 0, y: 0, zoom: 1.15, wantZoom: 1.15 },
  };
}

/** Pre-render one body's face: bands for gas, craters for rock, rings, glow. */
function paintBodyFace(renderer, body) {
  const size = Math.ceil(body.radius * 2 + 24);
  const art = document.createElement('canvas');
  art.width = size;
  art.height = size;
  const g = art.getContext('2d');
  const cx = size / 2;
  const cy = size / 2;
  const r = body.radius;
  const random = createRandom(body.seed);

  // Atmosphere glow.
  const glow = g.createRadialGradient(cx, cy, r * 0.8, cx, cy, r * 1.35);
  glow.addColorStop(0, body.colors[0] + '55');
  glow.addColorStop(1, body.colors[0] + '00');
  g.fillStyle = glow;
  g.fillRect(0, 0, size, size);

  // The globe itself.
  const globe = g.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.1, cx, cy, r);
  globe.addColorStop(0, body.colors[2]);
  globe.addColorStop(0.55, body.colors[0]);
  globe.addColorStop(1, body.colors[1]);
  g.fillStyle = globe;
  g.beginPath();
  g.arc(cx, cy, r, 0, Math.PI * 2);
  g.fill();

  if (body.kind === 'gas') {
    // Horizontal bands and one storm eye.
    for (let i = 0; i < 9; i += 1) {
      const y = cy - r + (i * 2 * r) / 9;
      g.fillStyle = i % 2 === 0 ? body.colors[1] + '66' : body.colors[2] + '44';
      g.beginPath();
      g.ellipse(cx, y, r * 0.98, r * 0.11, 0, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = '#c96a3f' + 'aa';
    g.beginPath();
    g.ellipse(cx + r * 0.3, cy + r * 0.25, r * 0.3, r * 0.16, 0.2, 0, Math.PI * 2);
    g.fill();
  } else if (body.kind === 'rock' || body.kind === 'barren' || body.kind === 'hollow') {
    // Craters.
    for (let i = 0; i < 12; i += 1) {
      const a = range(random, 0, Math.PI * 2);
      const d = range(random, 0, r * 0.75);
      const cr = range(random, r * 0.05, r * 0.16);
      g.fillStyle = body.colors[1] + '88';
      g.beginPath();
      g.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, cr, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = body.colors[2] + '55';
      g.beginPath();
      g.arc(cx + Math.cos(a) * d - cr * 0.2, cy + Math.sin(a) * d - cr * 0.2, cr * 0.7, 0, Math.PI * 2);
      g.fill();
    }
  } else if (body.kind === 'ice') {
    // Crack lines across the ice.
    g.strokeStyle = body.colors[1] + 'aa';
    g.lineWidth = 1.5;
    for (let i = 0; i < 7; i += 1) {
      g.beginPath();
      let px = cx - r + range(random, 0, r * 0.6);
      let py = cy - r + range(random, 0, r * 2);
      g.moveTo(px, py);
      for (let j = 0; j < 4; j += 1) {
        px += range(random, r * 0.2, r * 0.5);
        py += range(random, -r * 0.3, r * 0.3);
        g.lineTo(px, py);
      }
      g.stroke();
    }
  } else if (body.kind === 'ocean') {
    // A few pale continents.
    g.fillStyle = body.colors[2] + '66';
    for (let i = 0; i < 5; i += 1) {
      const a = range(random, 0, Math.PI * 2);
      const d = range(random, 0, r * 0.6);
      g.beginPath();
      g.ellipse(cx + Math.cos(a) * d, cy + Math.sin(a) * d, r * 0.28, r * 0.16, range(random, 0, 3), 0, Math.PI * 2);
      g.fill();
    }
  } else if (body.kind === 'desert') {
    // Dune strokes.
    g.strokeStyle = body.colors[1] + '77';
    g.lineWidth = 2;
    for (let i = 0; i < 10; i += 1) {
      const y = cy - r + (i * 2 * r) / 10;
      g.beginPath();
      g.moveTo(cx - r * 0.9, y);
      g.bezierCurveTo(cx - r * 0.3, y - 6, cx + r * 0.3, y + 6, cx + r * 0.9, y);
      g.stroke();
    }
  } else if (body.kind === 'lava') {
    // Glowing cracks across cooling basalt.
    g.strokeStyle = '#ffb36a';
    g.lineWidth = 2;
    for (let i = 0; i < 8; i += 1) {
      g.globalAlpha = 0.9;
      g.beginPath();
      let px = cx - r + range(random, 0, r * 0.8);
      let py = cy - r + range(random, 0, r * 2);
      g.moveTo(px, py);
      for (let j = 0; j < 4; j += 1) {
        px += range(random, r * 0.15, r * 0.45);
        py += range(random, -r * 0.25, r * 0.25);
        g.lineTo(px, py);
      }
      g.stroke();
    }
    g.globalAlpha = 1;
    g.fillStyle = '#ff6a2a' + '66';
    for (let i = 0; i < 5; i += 1) {
      const a = range(random, 0, Math.PI * 2);
      const d = range(random, 0, r * 0.6);
      g.beginPath();
      g.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, r * 0.12, 0, Math.PI * 2);
      g.fill();
    }
  } else if (body.kind === 'tundra') {
    // Pale drifts and a green aurora wash.
    g.fillStyle = '#7dffb0' + '44';
    for (let i = 0; i < 4; i += 1) {
      const y = cy - r + (i * 2 * r) / 4;
      g.beginPath();
      g.ellipse(cx, y, r * 0.95, r * 0.1, 0, 0, Math.PI * 2);
      g.fill();
    }
    g.strokeStyle = body.colors[1] + '88';
    g.lineWidth = 1.5;
    for (let i = 0; i < 6; i += 1) {
      const a = range(random, 0, Math.PI * 2);
      const d = range(random, 0, r * 0.7);
      g.beginPath();
      g.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, r * 0.1, 0, Math.PI * 2);
      g.stroke();
    }
  } else if (body.kind === 'crystal') {
    // Faceted shards catching the starlight.
    for (let i = 0; i < 9; i += 1) {
      const a = range(random, 0, Math.PI * 2);
      const d = range(random, 0, r * 0.6);
      const s2 = range(random, r * 0.14, r * 0.3);
      const px = cx + Math.cos(a) * d;
      const py = cy + Math.sin(a) * d;
      g.fillStyle = i % 2 === 0 ? body.colors[2] + 'aa' : body.colors[0] + '88';
      g.beginPath();
      g.moveTo(px, py - s2);
      g.lineTo(px + s2 * 0.7, py + s2 * 0.6);
      g.lineTo(px - s2 * 0.7, py + s2 * 0.6);
      g.closePath();
      g.fill();
    }
  }

  // Rings for the gas giant and the hollow world.
  if (body.kind === 'gas' || body.kind === 'hollow') {
    g.save();
    g.translate(cx, cy);
    g.rotate(-0.35);
    g.strokeStyle = body.colors[2] + '99';
    g.lineWidth = r * 0.1;
    g.beginPath();
    g.ellipse(0, 0, r * 1.7, r * 0.42, 0, 0, Math.PI * 2);
    g.stroke();
    g.strokeStyle = body.colors[0] + '66';
    g.lineWidth = r * 0.05;
    g.beginPath();
    g.ellipse(0, 0, r * 1.95, r * 0.5, 0, 0, Math.PI * 2);
    g.stroke();
    g.restore();
  }

  // Stations and anomalies get their own drawn shapes at paint time instead.
  renderer.planetArt.set(body.id, art);
}

/** Pre-render one asteroid's jagged face. */
function paintAsteroidFace(renderer, rock) {
  const size = Math.ceil(rock.size * 2 + 8);
  const art = document.createElement('canvas');
  art.width = size;
  art.height = size;
  const g = art.getContext('2d');
  const random = createRandom(rock.seed);
  const cx = size / 2;
  const cy = size / 2;
  g.fillStyle = '#8a7f6e';
  g.beginPath();
  const points = 8;
  for (let i = 0; i < points; i += 1) {
    const a = (i / points) * Math.PI * 2;
    const rr = rock.size * range(random, 0.7, 1.05);
    const x = cx + Math.cos(a) * rr;
    const y = cy + Math.sin(a) * rr;
    if (i === 0) g.moveTo(x, y);
    else g.lineTo(x, y);
  }
  g.closePath();
  g.fill();
  g.fillStyle = '#5a5148';
  g.beginPath();
  g.arc(cx - rock.size * 0.2, cy - rock.size * 0.15, rock.size * 0.3, 0, Math.PI * 2);
  g.fill();
  renderer.asteroidArt.set(rock.seed, art);
}

/** Make sure every body's face exists before the first frame. */
export function prepareArt(renderer, system) {
  for (const body of system.chartables) {
    if (body.kind === 'station' || body.kind === 'anomaly' || body.kind === 'comet') continue;
    paintBodyFace(renderer, body);
  }
  for (const rock of system.asteroids) paintAsteroidFace(renderer, rock);
}

/** World point -> screen point through the camera. */
function toScreen(renderer, x, y) {
  const cam = renderer.camera;
  return {
    x: (x - cam.x) * cam.zoom + VIEW.width / 2,
    y: (y - cam.y) * cam.zoom + VIEW.height / 2,
  };
}

/** Screen point -> world point (for click targeting). */
export function toWorld(renderer, sx, sy) {
  const cam = renderer.camera;
  return {
    x: (sx - VIEW.width / 2) / cam.zoom + cam.x,
    y: (sy - VIEW.height / 2) / cam.zoom + cam.y,
  };
}

/** Ease the camera toward the ship and the wanted zoom. */
export function updateCamera(renderer, ship, dt) {
  const cam = renderer.camera;
  cam.x += (ship.x - cam.x) * Math.min(1, dt * 4);
  cam.y += (ship.y - cam.y) * Math.min(1, dt * 4);
  cam.zoom += (cam.wantZoom - cam.zoom) * Math.min(1, dt * 3);
  renderer.shake = Math.max(0, renderer.shake - dt * 26);
}

/** A burst of engine sparks, in world space. */
export function spawnThrust(renderer, ship, count) {
  for (let i = 0; i < count; i += 1) {
    const back = ship.heading + Math.PI;
    renderer.particles.push({
      x: ship.x + Math.cos(back) * 16 + (Math.random() - 0.5) * 6,
      y: ship.y + Math.sin(back) * 16 + (Math.random() - 0.5) * 6,
      vx: Math.cos(back + (Math.random() - 0.5) * 0.9) * 160 - ship.vx * 0.3,
      vy: Math.sin(back + (Math.random() - 0.5) * 0.9) * 160 - ship.vy * 0.3,
      life: 0.45,
      max: 0.45,
      size: 2 + Math.random() * 2.5,
      color: Math.random() < 0.5 ? COLORS.amber : '#ffe9b0',
    });
  }
}

/** A golden burst where a discovery lands. */
export function spawnDiscoveryBurst(renderer, x, y) {
  for (let i = 0; i < 40; i += 1) {
    const a = (i / 40) * Math.PI * 2;
    renderer.particles.push({
      x, y,
      vx: Math.cos(a) * (60 + Math.random() * 140),
      vy: Math.sin(a) * (60 + Math.random() * 140),
      life: 1.1, max: 1.1,
      size: 2 + Math.random() * 3.5,
      color: i % 3 === 0 ? COLORS.cyan : COLORS.amber,
    });
  }
  // One wide shockwave ring so the discovery reads across the whole frame.
  renderer.scanPings.push({ x, y, born: renderer.time, max: 0.9, color: COLORS.amber, width: 5 });
}

/** Expanding rings from the ship when a scan starts: the ping going out. */
export function spawnScanPing(renderer, x, y) {
  renderer.scanPings.push({ x, y, born: renderer.time, max: 0.8, color: COLORS.cyan, width: 3 });
  renderer.scanPings.push({ x, y, born: renderer.time - 0.15, max: 1.0, color: COLORS.cyan, width: 2 });
}

/** Draw the expanding scan and discovery rings; old rings drop off. */
function drawScanPings(renderer) {
  const { ctx } = renderer;
  const alive = [];
  for (const ping of renderer.scanPings) {
    const age = renderer.time - ping.born;
    if (age < 0 || age > ping.max) continue;
    alive.push(ping);
    const s = toScreen(renderer, ping.x, ping.y);
    const radius = (16 + age * 320) * renderer.camera.zoom;
    ctx.globalAlpha = (1 - age / ping.max) * 0.85;
    ctx.strokeStyle = ping.color;
    ctx.lineWidth = ping.width;
    ctx.beginPath();
    ctx.arc(s.x, s.y, radius, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  renderer.scanPings = alive;
}

/** Draw one frame of the world. */
export function drawWorld(renderer, game) {
  const { ctx } = renderer;
  const { system, ship, survey, target } = game;
  const t = system.time;
  renderer.time += 1 / 60;
  const cam = renderer.camera;
  const shakeX = renderer.shake > 0 ? (Math.random() - 0.5) * renderer.shake : 0;
  const shakeY = renderer.shake > 0 ? (Math.random() - 0.5) * renderer.shake : 0;

  ctx.save();
  ctx.fillStyle = COLORS.ink;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.translate(shakeX, shakeY);

  drawStarfield(renderer);
  drawNebulae(renderer, system);

  // Orbit paths, faint, so the map reads as a system.
  ctx.strokeStyle = 'rgba(140, 180, 255, 0.10)';
  ctx.lineWidth = 1;
  for (const body of system.chartables) {
    if (body.hidden) continue;
    const c = toScreen(renderer, 0, 0);
    ctx.beginPath();
    ctx.arc(c.x, c.y, body.orbitRadius * cam.zoom, 0, Math.PI * 2);
    ctx.stroke();
  }

  drawStar(renderer);
  drawAsteroids(renderer, system, t);
  drawBodies(renderer, system, t);
  drawShip(renderer, ship);
  drawParticles(renderer);
  drawScanPings(renderer);
  drawScanEffects(renderer, game);
  drawTargetMarker(renderer, game);

  // Heat shimmer warning at the screen edge when the star cooks the hull.
  if (ship.heatWarning) {
    ctx.strokeStyle = `rgba(255, 107, 107, ${0.25 + 0.2 * Math.sin(renderer.time * 6)})`;
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, VIEW.width - 6, VIEW.height - 6);
  }
  ctx.restore();

  drawMinimap(renderer, game);
}

/** The parallax starfield, wrapped so it never runs out. */
function drawStarfield(renderer) {
  const { ctx } = renderer;
  const cam = renderer.camera;
  for (const layer of renderer.starLayers) {
    const ox = -cam.x * layer.factor;
    const oy = -cam.y * layer.factor;
    for (const star of layer.stars) {
      let x = (star.x + ox) % 2400;
      let y = (star.y + oy) % 1600;
      if (x < 0) x += 2400;
      if (y < 0) y += 1600;
      const sx = (x / 2400) * VIEW.width;
      const sy = (y / 1600) * VIEW.height;
      const twinkle = 0.55 + 0.45 * Math.sin(renderer.time * 2 + star.twinkle);
      ctx.globalAlpha = twinkle;
      ctx.fillStyle = '#dfe9ff';
      ctx.fillRect(sx, sy, star.size, star.size);
    }
  }
  ctx.globalAlpha = 1;
}

function drawNebulae(renderer, system) {
  const { ctx } = renderer;
  for (const nebula of system.nebulae) {
    const s = toScreen(renderer, nebula.x, nebula.y);
    const radius = nebula.radius * renderer.camera.zoom;
    const grad = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, radius);
    grad.addColorStop(0, nebula.color + '2e');
    grad.addColorStop(1, nebula.color + '00');
    ctx.globalAlpha = nebula.alpha * 6;
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(s.x, s.y, radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawStar(renderer) {
  const { ctx } = renderer;
  const s = toScreen(renderer, 0, 0);
  const r = STAR.radius * renderer.camera.zoom;
  const glow = ctx.createRadialGradient(s.x, s.y, r * 0.4, s.x, s.y, r * 3.2);
  glow.addColorStop(0, 'rgba(255, 214, 130, 0.55)');
  glow.addColorStop(0.4, 'rgba(255, 160, 60, 0.18)');
  glow.addColorStop(1, 'rgba(255, 160, 60, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(s.x, s.y, r * 3.2, 0, Math.PI * 2);
  ctx.fill();
  const face = ctx.createRadialGradient(s.x - r * 0.3, s.y - r * 0.3, r * 0.1, s.x, s.y, r);
  face.addColorStop(0, '#fff6d8');
  face.addColorStop(0.6, '#ffd67a');
  face.addColorStop(1, '#ff9a3c');
  ctx.fillStyle = face;
  ctx.beginPath();
  ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
  ctx.fill();
  // Danger ring: the heat radius.
  ctx.strokeStyle = 'rgba(255, 107, 107, 0.35)';
  ctx.setLineDash([8, 10]);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(s.x, s.y, STAR_HEAT_RADIUS * renderer.camera.zoom, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawAsteroids(renderer, system, t) {
  const { ctx } = renderer;
  for (const rock of system.asteroids) {
    const a = rock.orbitAngle + rock.orbitSpeed * t;
    const x = Math.cos(a) * rock.orbitRadius;
    const y = Math.sin(a) * rock.orbitRadius;
    const s = toScreen(renderer, x, y);
    if (s.x < -60 || s.x > VIEW.width + 60 || s.y < -60 || s.y > VIEW.height + 60) continue;
    const art = renderer.asteroidArt.get(rock.seed);
    if (!art) continue;
    const size = rock.size * 2 * renderer.camera.zoom;
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(rock.spin * t);
    ctx.drawImage(art, -size / 2 - 4 * renderer.camera.zoom, -size / 2 - 4 * renderer.camera.zoom, size + 8 * renderer.camera.zoom, size + 8 * renderer.camera.zoom);
    ctx.restore();
  }
}

/** Planets, stations, anomalies and the comet, with their labels. */
function drawBodies(renderer, system, t) {
  const { ctx } = renderer;
  const cam = renderer.camera;
  for (const body of system.chartables) {
    if (body.hidden) continue;
    const p = bodyPosition(body, t);
    const s = toScreen(renderer, p.x, p.y);
    if (s.x < -220 || s.x > VIEW.width + 220 || s.y < -220 || s.y > VIEW.height + 220) continue;
    const r = body.radius * cam.zoom;

    if (body.kind === 'station') {
      drawStation(ctx, s, r, body, t);
    } else if (body.kind === 'anomaly') {
      drawAnomaly(ctx, s, r, body, t);
    } else if (body.kind === 'comet') {
      drawComet(ctx, s, r, body, t);
    } else if (body.kind === 'rift') {
      drawRift(ctx, s, r, body, t);
    } else {
      const art = renderer.planetArt.get(body.id);
      if (art) {
        const size = (body.radius * 2 + 24) * cam.zoom;
        ctx.drawImage(art, s.x - size / 2, s.y - size / 2, size, size);
      }
    }

    // Scan ring for uncharted bodies; a tick for charted ones.
    if (!body.scanned) {
      ctx.strokeStyle = 'rgba(110, 231, 255, 0.5)';
      ctx.setLineDash([4, 7]);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(s.x, s.y, (r + 14) * 1, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    } else {
      ctx.fillStyle = COLORS.green;
      ctx.font = `bold ${Math.max(11, 13 * cam.zoom)}px sans-serif`;
      ctx.textAlign = 'left';
      ctx.fillText('✓', s.x + r + 4, s.y - r - 4);
    }

    // Name label under the body.
    ctx.font = `${Math.max(11, 13 * cam.zoom)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillStyle = body.scanned ? COLORS.text : COLORS.dim;
    ctx.fillText(body.name, s.x, s.y + r + 18);
    if (!body.scanned) {
      ctx.fillStyle = COLORS.cyan;
      ctx.font = `${Math.max(9, 10 * cam.zoom)}px sans-serif`;
      ctx.fillText('UNCHARTED', s.x, s.y + r + 32);
    }
  }
}

function drawStation(ctx, s, r, body, t) {
  // A ring station: a hub, spokes and a turning docking ring.
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(t * 0.15);
  ctx.strokeStyle = body.colors[0];
  ctx.lineWidth = Math.max(2, r * 0.12);
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.85, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = body.colors[2];
  ctx.lineWidth = Math.max(1.5, r * 0.08);
  for (let i = 0; i < 4; i += 1) {
    const a = (i / 4) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r * 0.2, Math.sin(a) * r * 0.2);
    ctx.lineTo(Math.cos(a) * r * 0.85, Math.sin(a) * r * 0.85);
    ctx.stroke();
  }
  ctx.restore();
  ctx.fillStyle = body.colors[2];
  ctx.beginPath();
  ctx.arc(s.x, s.y, r * 0.28, 0, Math.PI * 2);
  ctx.fill();
}

function drawAnomaly(ctx, s, r, body, t) {
  // The beacon: a pulsing diamond that sings in the dark.
  const pulse = 0.6 + 0.4 * Math.sin(t * 2.4);
  const glow = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, r * 2.6 * pulse);
  glow.addColorStop(0, body.colors[0] + '66');
  glow.addColorStop(1, body.colors[0] + '00');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(s.x, s.y, r * 2.6 * pulse, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(t * 0.6);
  ctx.fillStyle = body.colors[2];
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.lineTo(r * 0.7, 0);
  ctx.lineTo(0, r);
  ctx.lineTo(-r * 0.7, 0);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawComet(ctx, s, r, body, t) {
  // A bright head with a long tail that lags behind its orbit.
  const dir = Math.atan2(-Math.sin(body.orbitAngle + body.orbitSpeed * t), -Math.cos(body.orbitAngle + body.orbitSpeed * t));
  const tail = ctx.createLinearGradient(s.x, s.y, s.x + Math.cos(dir) * r * 6, s.y + Math.sin(dir) * r * 6);
  tail.addColorStop(0, 'rgba(174, 233, 255, 0.8)');
  tail.addColorStop(1, 'rgba(174, 233, 255, 0)');
  ctx.strokeStyle = tail;
  ctx.lineWidth = r * 0.7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(s.x, s.y);
  ctx.lineTo(s.x + Math.cos(dir) * r * 6, s.y + Math.sin(dir) * r * 6);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(s.x, s.y, r * 0.7, 0, Math.PI * 2);
  ctx.fill();
}

function drawRift(ctx, s, r, body, t) {
  // A tear in the dark: a spinning violet vortex that drinks the starlight.
  const swirl = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, r * 2.2);
  swirl.addColorStop(0, 'rgba(20, 13, 42, 0.95)');
  swirl.addColorStop(0.55, 'rgba(138, 118, 255, 0.35)');
  swirl.addColorStop(1, 'rgba(138, 118, 255, 0)');
  ctx.fillStyle = swirl;
  ctx.beginPath();
  ctx.arc(s.x, s.y, r * 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(s.x, s.y);
  for (let i = 0; i < 3; i += 1) {
    ctx.rotate(t * 0.9 + (i * Math.PI * 2) / 3);
    ctx.strokeStyle = `rgba(180, 160, 255, ${0.85 - i * 0.22})`;
    ctx.lineWidth = Math.max(1.5, r * 0.09);
    ctx.beginPath();
    ctx.arc(0, 0, r * (0.9 - i * 0.22), 0, Math.PI * 1.4);
    ctx.stroke();
  }
  ctx.restore();
  ctx.fillStyle = '#0a0618';
  ctx.beginPath();
  ctx.arc(s.x, s.y, r * 0.32, 0, Math.PI * 2);
  ctx.fill();
}

/** The skiff: a dart with swept wings, a lit cockpit and an engine glow. */
function drawShip(renderer, ship) {
  const { ctx } = renderer;
  const s = toScreen(renderer, ship.x, ship.y);
  const scale = renderer.camera.zoom;
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(ship.heading);

  // Engine glow and flame.
  if (ship.thrusting) {
    const flicker = 0.8 + Math.random() * 0.5;
    const flame = ctx.createLinearGradient(-14 * scale, 0, (-30 - 14 * flicker) * scale, 0);
    flame.addColorStop(0, 'rgba(255, 214, 120, 0.95)');
    flame.addColorStop(0.5, 'rgba(255, 140, 60, 0.7)');
    flame.addColorStop(1, 'rgba(255, 140, 60, 0)');
    ctx.fillStyle = flame;
    ctx.beginPath();
    ctx.moveTo(-13 * scale, -4 * scale);
    ctx.lineTo((-30 - 14 * flicker) * scale, 0);
    ctx.lineTo(-13 * scale, 4 * scale);
    ctx.closePath();
    ctx.fill();
  }

  // Hull: swept wings and a long nose.
  ctx.fillStyle = '#e8eefc';
  ctx.strokeStyle = '#5a6c8c';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(20 * scale, 0);
  ctx.lineTo(-6 * scale, -7 * scale);
  ctx.lineTo(-14 * scale, -16 * scale);
  ctx.lineTo(-10 * scale, -4 * scale);
  ctx.lineTo(-14 * scale, 0);
  ctx.lineTo(-10 * scale, 4 * scale);
  ctx.lineTo(-14 * scale, 16 * scale);
  ctx.lineTo(-6 * scale, 7 * scale);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Cockpit glass and survey dish.
  ctx.fillStyle = COLORS.cyan;
  ctx.beginPath();
  ctx.arc(8 * scale, 0, 3.4 * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffd67a';
  ctx.beginPath();
  ctx.arc(-4 * scale, 0, 2.2 * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Velocity ribbon: a short trail showing the drift.
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > 40) {
    const tx = s.x - (ship.vx / speed) * 26 * scale;
    const ty = s.y - (ship.vy / speed) * 26 * scale;
    ctx.strokeStyle = 'rgba(110, 231, 255, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(s.x, s.y);
    ctx.lineTo(tx, ty);
    ctx.stroke();
  }
}

function drawParticles(renderer) {
  const { ctx } = renderer;
  for (const p of renderer.particles) {
    const s = toScreen(renderer, p.x, p.y);
    ctx.globalAlpha = Math.max(0, p.life / p.max);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(s.x, s.y, p.size * renderer.camera.zoom, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/** Scan rings, survey beams and the channel progress arc. */
function drawScanEffects(renderer, game) {
  const { ctx } = renderer;
  const { system, ship, survey } = game;
  if (!survey.mode || !survey.body) return;
  const p = bodyPosition(survey.body, system.time);
  const s = toScreen(renderer, p.x, p.y);
  const shipScreen = toScreen(renderer, ship.x, ship.y);
  const r = survey.body.radius * renderer.camera.zoom;

  if (survey.mode === 'scan') {
    const ringR = r + 20 + (1 - survey.progress) * 90 * renderer.camera.zoom;
    ctx.strokeStyle = `rgba(110, 231, 255, ${0.9 - survey.progress * 0.5})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(s.x, s.y, ringR, 0, Math.PI * 2);
    ctx.stroke();
  } else if (survey.mode === 'survey') {
    ctx.strokeStyle = 'rgba(255, 180, 84, 0.8)';
    ctx.lineWidth = 3;
    ctx.setLineDash([10, 8]);
    ctx.beginPath();
    ctx.moveTo(shipScreen.x, shipScreen.y);
    ctx.lineTo(s.x, s.y);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Progress arc around the ship.
  ctx.strokeStyle = survey.mode === 'dock' ? COLORS.green : COLORS.cyan;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(shipScreen.x, shipScreen.y, 26 * renderer.camera.zoom, -Math.PI / 2, -Math.PI / 2 + survey.progress * Math.PI * 2);
  ctx.stroke();
}

/** A bracket on the target body and an edge arrow when it is off-screen. */
function drawTargetMarker(renderer, game) {
  const { ctx } = renderer;
  const { system, target } = game;
  if (!target) return;
  const p = bodyPosition(target, system.time);
  const s = toScreen(renderer, p.x, p.y);
  const onScreen = s.x > 30 && s.x < VIEW.width - 30 && s.y > 30 && s.y < VIEW.height - 30;
  const r = (target.radius + 22) * renderer.camera.zoom;
  if (onScreen) {
    ctx.strokeStyle = COLORS.amber;
    ctx.lineWidth = 2;
    for (let i = 0; i < 4; i += 1) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      ctx.beginPath();
      ctx.arc(s.x, s.y, r, a, a + 0.5);
      ctx.stroke();
    }
  } else {
    const cx = Math.max(40, Math.min(VIEW.width - 40, s.x));
    const cy = Math.max(40, Math.min(VIEW.height - 40, s.y));
    const a = Math.atan2(s.y - cy, s.x - cx);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(a);
    ctx.fillStyle = COLORS.amber;
    ctx.beginPath();
    ctx.moveTo(14, 0);
    ctx.lineTo(-8, -9);
    ctx.lineTo(-8, 9);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = COLORS.amber;
    ctx.font = '12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(target.name, cx, cy + 26);
  }
}

/** The corner minimap: the whole Reach at a glance. */
function drawMinimap(renderer, game) {
  const { mapCtx, minimap } = renderer;
  if (!mapCtx || !minimap) return;
  const { system, ship } = game;
  const w = minimap.width;
  const h = minimap.height;
  const scale = Math.min(w, h) / 2 / 4800;
  const cx = w / 2;
  const cy = h / 2;
  mapCtx.clearRect(0, 0, w, h);
  mapCtx.fillStyle = 'rgba(8, 14, 28, 0.7)';
  mapCtx.fillRect(0, 0, w, h);
  mapCtx.fillStyle = '#ffd67a';
  mapCtx.beginPath();
  mapCtx.arc(cx, cy, 5, 0, Math.PI * 2);
  mapCtx.fill();
  for (const body of system.chartables) {
    if (body.hidden) continue;
    const p = bodyPosition(body, system.time);
    mapCtx.fillStyle = body.scanned ? '#7dffb0' : '#6ee7ff';
    mapCtx.beginPath();
    mapCtx.arc(cx + p.x * scale, cy + p.y * scale, body.kind === 'station' ? 3.5 : 2.5, 0, Math.PI * 2);
    mapCtx.fill();
  }
  mapCtx.fillStyle = '#ffffff';
  mapCtx.beginPath();
  mapCtx.arc(cx + ship.x * scale, cy + ship.y * scale, 3, 0, Math.PI * 2);
  mapCtx.fill();
  mapCtx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
  mapCtx.lineWidth = 1;
  mapCtx.strokeRect(0.5, 0.5, w - 1, h - 1);
}
