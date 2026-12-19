// Scene renderer: perspective projection, sky, island terrain mesh, runway,
// sky rings, villages, clouds and the chase-view aircraft.

import { PALETTES, RUNWAY, WORLD, clamp, lerp } from "./config.js";
import { VILLAGES, biomeColor, hash2, sceneryAt, terrainHeight } from "./terrain.js";
import { drawAircraft, drawParcel } from "./aircraft.js";
import {
  drawCompassTape, drawControlsHint, drawDebrief, drawInstruments,
  drawObjective, drawPause, drawTitle, drawToast, drawWarnings,
} from "./hud.js";

// Camera basis from heading / pitch / roll. Heading 0 faces +z (north),
// increasing heading turns toward +x (east).
export function cameraBasis(heading, pitch, roll) {
  const f = {
    x: Math.sin(heading) * Math.cos(pitch),
    y: Math.sin(pitch),
    z: Math.cos(heading) * Math.cos(pitch),
  };
  let r = { x: Math.cos(heading), y: 0, z: -Math.sin(heading) };
  // Up completes the frame: u = f x r (so r x u = f, right-handed).
  let u = {
    x: f.y * r.z - f.z * r.y,
    y: f.z * r.x - f.x * r.z,
    z: f.x * r.y - f.y * r.x,
  };
  // Roll the right/up pair around the forward axis.
  const cr = Math.cos(roll);
  const sr = Math.sin(roll);
  const r2 = {
    x: r.x * cr + u.x * sr,
    y: r.y * cr + u.y * sr,
    z: r.z * cr + u.z * sr,
  };
  const u2 = {
    x: u.x * cr - r.x * sr,
    y: u.y * cr - r.y * sr,
    z: u.z * cr - r.z * sr,
  };
  r = r2;
  u = u2;
  return { f, r, u };
}

export function makeProjector(W, H, cam, basis) {
  const focal = H * 0.92;
  return function project(p) {
    const dx = p.x - cam.x;
    const dy = p.y - cam.y;
    const dz = p.z - cam.z;
    const depth = dx * basis.f.x + dy * basis.f.y + dz * basis.f.z;
    if (depth < 6) return null;
    const side = dx * basis.r.x + dy * basis.r.y + dz * basis.r.z;
    const up = dx * basis.u.x + dy * basis.u.y + dz * basis.u.z;
    return {
      x: W / 2 + (side / depth) * focal,
      y: H * 0.52 - (up / depth) * focal,
      depth,
      scale: focal / depth,
    };
  };
}

function drawSky(ctx, W, H, state, palette, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, palette.skyTop);
  grad.addColorStop(0.52, palette.skyMid);
  grad.addColorStop(0.78, palette.skyLow);
  grad.addColorStop(1, palette.skyLow);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Sun placed by relative bearing; it slides across the sky as you turn.
  const sunBearing = 0.65;
  const rel = Math.atan2(Math.sin(sunBearing - state.plane.heading), Math.cos(sunBearing - state.plane.heading));
  if (Math.abs(rel) < 1.25) {
    const sx = W / 2 + Math.tan(rel) * H * 0.92;
    const sy = H * (state.palette === "dusk" ? 0.46 : 0.3) + state.plane.pitch * H * 0.5;
    const halo = ctx.createRadialGradient(sx, sy, 4, sx, sy, H * 0.34);
    halo.addColorStop(0, palette.sun);
    halo.addColorStop(0.16, "rgba(255,214,150,0.55)");
    halo.addColorStop(1, "rgba(255,214,150,0)");
    ctx.fillStyle = halo;
    ctx.fillRect(sx - H * 0.36, sy - H * 0.36, H * 0.72, H * 0.72);
    ctx.fillStyle = "#fff7e0";
    ctx.beginPath();
    ctx.arc(sx, sy, 30, 0, Math.PI * 2);
    ctx.fill();
  }

  // Early stars at dusk.
  if (state.palette === "dusk" || state.palette === "dawn") {
    ctx.fillStyle = "rgba(255,255,255,0.8)";
    for (let i = 0; i < 90; i++) {
      const x = hash2(i, 7) * W;
      const y = hash2(i, 13) * H * 0.34;
      const tw = 0.4 + 0.6 * Math.abs(Math.sin(time * 1.4 + i));
      ctx.globalAlpha = (state.palette === "dusk" ? 0.75 : 0.35) * tw;
      ctx.fillRect(x, y, 2, 2);
    }
    ctx.globalAlpha = 1;
  }
}

function drawDistantPeaks(ctx, W, H, state, palette) {
  // Parallax mountain silhouette behind the real terrain mesh.
  const horizon = H * 0.56 + state.plane.pitch * H * 0.42 + (state.plane.y - 320) * 0.045;
  ctx.save();
  ctx.translate(W / 2, horizon);
  ctx.rotate(-state.plane.roll * 0.4);
  ctx.translate(-W / 2, -horizon);
  for (const [amp, alpha, seed] of [[92, 0.22, 3], [58, 0.34, 11]]) {
    ctx.fillStyle = state.palette === "dusk" ? `rgba(64,44,86,${alpha})` : `rgba(70,104,138,${alpha})`;
    ctx.beginPath();
    ctx.moveTo(-80, horizon + 90);
    for (let x = -80; x <= W + 80; x += 46) {
      const world = x / W * 9 + state.plane.heading * 7 + seed;
      const peak = Math.abs(Math.sin(world * 1.7) * 0.62 + Math.sin(world * 4.3 + seed) * 0.38);
      ctx.lineTo(x, horizon + 26 - peak * amp);
    }
    ctx.lineTo(W + 80, horizon + 90);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  void palette;
}

function terrainMesh(ctx, W, H, state, project, palette) {
  const p = state.plane;
  const fwd = { x: Math.sin(p.heading), z: Math.cos(p.heading) };
  const right = { x: Math.cos(p.heading), z: -Math.sin(p.heading) };
  // Near rows start behind the plane so the ground fills the bottom of
  // the frame even on the runway; far rows stretch to the horizon.
  const rows = [-48, -24, -4, 16, 42, 78];
  const rowCount = 34;
  for (let i = rows.length; i < rowCount; i++) {
    const t = (i - 5) / (rowCount - 6);
    rows.push(110 + Math.pow(t, 1.8) * 4300);
  }
  const cols = 27;
  const grid = rows.map((dist) => {
    const halfWidth = dist * 1.28 + 90;
    const row = [];
    for (let j = 0; j < cols; j++) {
      const lat = -halfWidth + (j / (cols - 1)) * halfWidth * 2;
      const x = p.x + fwd.x * dist + right.x * lat;
      const z = p.z + fwd.z * dist + right.z * lat;
      const h = Math.max(terrainHeight(x, z), WORLD.waterLevel - 2);
      row.push({ x, y: h, z, h, screen: project({ x, y: h, z }) });
    }
    return row;
  });

  // Far rows first so nearer ground paints over them.
  for (let i = rowCount - 2; i >= 0; i--) {
    for (let j = 0; j < cols - 1; j++) {
      const a = grid[i][j];
      const b = grid[i][j + 1];
      const c = grid[i + 1][j + 1];
      const d = grid[i + 1][j];
      if (!a.screen || !b.screen || !c.screen || !d.screen) continue;
      const avgH = (a.h + b.h + c.h + d.h) / 4;
      const slope = clamp(Math.abs(c.h - a.h) / Math.max(30, rows[i + 1] - rows[i]) + Math.abs(b.h - a.h) / 90, 0, 1.4);
      ctx.fillStyle = biomeColor(avgH, slope, (a.x + c.x) / 2, (a.z + c.z) / 2, palette.light);
      ctx.beginPath();
      ctx.moveTo(a.screen.x, a.screen.y);
      ctx.lineTo(b.screen.x, b.screen.y);
      ctx.lineTo(c.screen.x, c.screen.y);
      ctx.lineTo(d.screen.x, d.screen.y);
      ctx.closePath();
      ctx.fill();
      // A whisper of haze on the far field.
      if (i > rowCount - 9) {
        ctx.fillStyle = palette.haze;
        ctx.fill();
      }
    }
  }
}

function groundPolygon(ctx, project, points, fill, stroke, lineWidth = 2) {
  const pts = points.map((pt) => project(pt));
  if (pts.some((pt) => !pt)) return null;
  ctx.beginPath();
  pts.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
  return pts;
}

function drawRunway(ctx, project, state, time) {
  const { x, z, length, width, elevation } = RUNWAY;
  const y = elevation + 1.2;
  const hw = width / 2;
  const hl = length / 2;
  // Apron shoulder, then asphalt.
  groundPolygon(ctx, project, [
    { x: x - hw - 26, y: y - 0.4, z: z - hl - 40 },
    { x: x + hw + 26, y: y - 0.4, z: z - hl - 40 },
    { x: x + hw + 26, y: y - 0.4, z: z + hl + 40 },
    { x: x - hw - 26, y: y - 0.4, z: z + hl + 40 },
  ], "#7d8a72");
  groundPolygon(ctx, project, [
    { x: x - hw, y, z: z - hl },
    { x: x + hw, y, z: z - hl },
    { x: x + hw, y, z: z + hl },
    { x: x - hw, y, z: z + hl },
  ], "#39424e", "rgba(247,243,232,0.75)", 2);

  // Threshold piano keys at the approach end.
  for (let i = -2; i <= 2; i++) {
    groundPolygon(ctx, project, [
      { x: x + i * 13 - 4, y: y + 0.3, z: z - hl + 18 },
      { x: x + i * 13 + 4, y: y + 0.3, z: z - hl + 18 },
      { x: x + i * 13 + 4, y: y + 0.3, z: z - hl + 86 },
      { x: x + i * 13 - 4, y: y + 0.3, z: z - hl + 86 },
    ], "#f2efe4");
  }
  // Centreline dashes.
  for (let dz = -hl + 150; dz < hl - 70; dz += 110) {
    groundPolygon(ctx, project, [
      { x: x - 2.6, y: y + 0.3, z: z + dz },
      { x: x + 2.6, y: y + 0.3, z: z + dz },
      { x: x + 2.6, y: y + 0.3, z: z + dz + 56 },
      { x: x - 2.6, y: y + 0.3, z: z + dz + 56 },
    ], "#f7e9b8");
  }
  // Edge lights, gently pulsing; approach strobes chase toward the threshold.
  for (let dz = -hl; dz <= hl; dz += 92) {
    for (const side of [-1, 1]) {
      const pt = project({ x: x + side * (hw + 7), y: y + 3, z: z + dz });
      if (!pt) continue;
      const r = clamp(pt.scale * 2.6, 1.2, 6);
      ctx.fillStyle = "#ffd98a";
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  for (let i = 0; i < 6; i++) {
    const phase = (time * 1.6 + i / 6) % 1;
    if (phase > 0.24) continue;
    const pt = project({ x, y: y + 2, z: z - hl - 60 - i * 85 });
    if (!pt) continue;
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, clamp(pt.scale * 4, 1.5, 8), 0, Math.PI * 2);
    ctx.fill();
  }
  // Windswept hangar and tower beside the strip.
  drawBuilding(ctx, project, x + 150, z + 120, 92, 34, "#a8542f", "#6e3a22");
  drawBuilding(ctx, project, x - 155, z - 60, 54, 58, "#e8dcc0", "#8a4a2c");
  void state;
}

function drawBuilding(ctx, project, x, z, size, height, wall, roof) {
  const base = terrainHeight(x, z);
  const corners = [
    { x: x - size / 2, z: z - size / 2 }, { x: x + size / 2, z: z - size / 2 },
    { x: x + size / 2, z: z + size / 2 }, { x: x - size / 2, z: z + size / 2 },
  ];
  const top = corners.map((c) => project({ x: c.x, y: base + height, z: c.z }));
  const bot = corners.map((c) => project({ x: c.x, y: base, z: c.z }));
  if (top.some((p) => !p) || bot.some((p) => !p)) return;
  if (top[0].depth > 1700) return;
  ctx.fillStyle = wall;
  ctx.beginPath();
  ctx.moveTo(bot[0].x, bot[0].y);
  ctx.lineTo(bot[1].x, bot[1].y);
  ctx.lineTo(top[1].x, top[1].y);
  ctx.lineTo(top[0].x, top[0].y);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = roof;
  ctx.beginPath();
  top.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.closePath();
  ctx.fill();
  // Lit windows.
  ctx.fillStyle = "#ffd98a";
  for (let i = 0; i < 3; i++) {
    const wx = lerp(bot[0].x, bot[1].x, 0.25 + i * 0.25);
    const wy = lerp(bot[0].y, top[0].y, 0.55);
    const s = clamp(top[0].scale * 4, 1, 7);
    ctx.fillRect(wx - s / 2, wy - s / 2, s, s);
  }
}

function drawVillagesAndTrees(ctx, state, project) {
  const p = state.plane;
  // Pine trees scattered by deterministic cells near the flight path.
  const cell = 110;
  const cx = Math.floor(p.x / cell);
  const cz = Math.floor(p.z / cell);
  const trees = [];
  for (let i = cx - 13; i <= cx + 13; i++) {
    for (let j = cz - 2; j <= cz + 16; j++) {
      const s = sceneryAt(i, j);
      if (s.r > 0.46) continue;
      const h = terrainHeight(s.x, s.z);
      if (h < 14 || h > 210) continue;
      const pt = project({ x: s.x, y: h, z: s.z });
      if (!pt || pt.depth > 1900) continue;
      trees.push({ pt, h, seed: s.r });
    }
  }
  trees.sort((a, b) => b.pt.depth - a.pt.depth);
  for (const tree of trees.slice(0, 260)) {
    const size = clamp(tree.pt.scale * (26 + tree.seed * 22), 2, 54);
    const { x, y } = tree.pt;
    ctx.fillStyle = "#5d4028";
    ctx.fillRect(x - size * 0.05, y - size * 0.24, size * 0.1, size * 0.24);
    ctx.fillStyle = tree.seed > 0.3 ? "#2e6b46" : "#3a7d4e";
    for (let tier = 0; tier < 3; tier++) {
      const wTier = size * (0.62 - tier * 0.16);
      const yBase = y - size * (0.18 + tier * 0.3);
      ctx.beginPath();
      ctx.moveTo(x - wTier / 2, yBase);
      ctx.lineTo(x + wTier / 2, yBase);
      ctx.lineTo(x, yBase - size * 0.52);
      ctx.closePath();
      ctx.fill();
    }
  }
  // Village houses around each named settlement.
  for (const village of VILLAGES) {
    const dist = Math.hypot(village.x - p.x, village.z - p.z);
    if (dist > 2600) continue;
    for (let i = 0; i < 9; i++) {
      const a = hash2(i, village.x) * Math.PI * 2;
      const rad = 60 + hash2(i, village.z) * 130;
      const hx = village.x + Math.cos(a) * rad;
      const hz = village.z + Math.sin(a) * rad;
      if (terrainHeight(hx, hz) < 8) continue;
      drawBuilding(ctx, project, hx, hz, 21 + hash2(i, 9) * 12, 12 + hash2(i, 4) * 7,
        i % 3 ? "#efe3c8" : "#d9b48c", i % 2 ? "#a8542f" : "#7c4a30");
    }
  }
}

function drawTargetZones(ctx, state, project, time) {
  state.targets.forEach((target, idx) => {
    if (target.done) return;
    const y = Math.max(terrainHeight(target.x, target.z), 4) + 2;
    const pts = [];
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      pts.push({ x: target.x + Math.cos(a) * target.radius, y, z: target.z + Math.sin(a) * target.radius });
    }
    const active = idx === state.nextTarget;
    groundPolygon(ctx, project, pts, active ? "rgba(255,179,92,0.20)" : "rgba(127,227,212,0.10)",
      active ? "#ffb35c" : "rgba(127,227,212,0.7)", active ? 4 : 2);
    // Inner bullseye rings.
    for (const frac of [0.55, 0.24]) {
      const inner = [];
      for (let i = 0; i < 28; i++) {
        const a = (i / 28) * Math.PI * 2;
        inner.push({ x: target.x + Math.cos(a) * target.radius * frac, y: y + 0.6, z: target.z + Math.sin(a) * target.radius * frac });
      }
      groundPolygon(ctx, project, inner, null, active ? "rgba(255,217,160,0.9)" : "rgba(127,227,212,0.5)", 2);
    }
    // Beacon of light over the active village so it reads from altitude.
    if (active) {
      const base = project({ x: target.x, y, z: target.z });
      const top = project({ x: target.x, y: y + 340 + Math.sin(time * 2.4) * 18, z: target.z });
      if (base && top) {
        const grad = ctx.createLinearGradient(base.x, base.y, top.x, top.y);
        grad.addColorStop(0, "rgba(255,179,92,0.5)");
        grad.addColorStop(1, "rgba(255,179,92,0)");
        ctx.fillStyle = grad;
        const wBeam = clamp(base.scale * 26, 4, 42);
        ctx.beginPath();
        ctx.moveTo(base.x - wBeam, base.y);
        ctx.lineTo(base.x + wBeam, base.y);
        ctx.lineTo(top.x + wBeam * 0.3, top.y);
        ctx.lineTo(top.x - wBeam * 0.3, top.y);
        ctx.closePath();
        ctx.fill();
      }
    }
  });
}

function drawRings(ctx, state, project, time) {
  // Far rings first.
  const order = state.rings
    .map((ring, idx) => ({ ring, idx, d: Math.hypot(ring.x - state.plane.x, ring.z - state.plane.z) }))
    .sort((a, b) => b.d - a.d);
  for (const { ring, idx } of order) {
    if (ring.done || idx > state.nextRing + 2) continue;
    const active = idx === state.nextRing;
    const pulse = active ? 1 + Math.sin(time * 4.2) * 0.035 : 1;
    const radius = WORLD.ringRadius * pulse;
    const heading = ring.heading ?? 0;
    const right = { x: Math.cos(heading), z: -Math.sin(heading) };
    const pts = [];
    for (let i = 0; i <= 44; i++) {
      const a = (i / 44) * Math.PI * 2;
      pts.push(project({
        x: ring.x + right.x * Math.cos(a) * radius,
        y: ring.y + Math.sin(a) * radius,
        z: ring.z + right.z * Math.cos(a) * radius,
      }));
    }
    if (pts.some((pt) => !pt)) continue;
    const depth = pts[0].depth;
    const tube = clamp(900 / depth, 2.2, 15);
    // Glow pass, then the bright core, then ember studs around the rim.
    ctx.lineCap = "round";
    ctx.strokeStyle = active ? "rgba(255,140,60,0.35)" : "rgba(127,227,212,0.22)";
    ctx.lineWidth = tube * 2.6;
    ctx.beginPath();
    pts.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
    ctx.stroke();
    ctx.strokeStyle = active ? "#ffb35c" : "rgba(160,230,220,0.85)";
    ctx.lineWidth = tube;
    ctx.beginPath();
    pts.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
    ctx.stroke();
    if (depth < 1500) {
      ctx.fillStyle = active ? "#ffe2b0" : "#c9f2ec";
      for (let i = 0; i < 12; i++) {
        const pt = pts[Math.floor((i / 12) * 44)];
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, clamp(tube * 0.42, 1.4, 5), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Number pennant at the top of the active ring.
    if (active && depth < 2200) {
      const top = pts[11];
      ctx.fillStyle = "#c8501f";
      ctx.beginPath();
      ctx.moveTo(top.x, top.y - tube);
      ctx.lineTo(top.x + 44, top.y - tube - 10);
      ctx.lineTo(top.x, top.y - tube - 22);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#fff7e8";
      ctx.font = `800 ${clamp(9000 / depth, 11, 20)}px "Segoe UI", system-ui, sans-serif`;
      ctx.textAlign = "center";
      ctx.fillText(String(idx + 1), top.x + 15, top.y - tube - 8);
    }
  }
}

function drawClouds(ctx, state, project, time) {
  const clouds = [];
  for (let i = 0; i < 32; i++) {
    const x = (hash2(i, 21) - 0.5) * 5600 + Math.sin(i) * 300;
    const z = hash2(i, 33) * 6400 - 1200 + ((time * 7 + i * 137) % 500);
    const y = 640 + hash2(i, 47) * 320;
    const pt = project({ x, y, z });
    if (!pt || pt.depth > 4200) continue;
    clouds.push({ pt, seed: i });
  }
  clouds.sort((a, b) => b.pt.depth - a.pt.depth);
  for (const { pt, seed } of clouds) {
    const size = clamp(pt.scale * 150, 8, 190);
    const alpha = clamp(1.15 - pt.depth / 4200, 0.18, 0.82);
    ctx.fillStyle = state.palette === "dusk" ? `rgba(255,196,168,${alpha})` : `rgba(255,255,255,${alpha})`;
    for (let puff = 0; puff < 5; puff++) {
      const off = (puff - 2) * size * 0.42;
      const r = size * (0.34 - Math.abs(puff - 2) * 0.055) * (0.85 + hash2(seed, puff) * 0.3);
      ctx.beginPath();
      ctx.ellipse(pt.x + off, pt.y + Math.sin(seed + puff) * size * 0.05, r * 1.35, r * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = state.palette === "dusk" ? `rgba(150,90,120,${alpha * 0.35})` : `rgba(170,200,225,${alpha * 0.4})`;
    ctx.beginPath();
    ctx.ellipse(pt.x, pt.y + size * 0.16, size * 0.95, size * 0.2, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawBirds(ctx, W, H, state, time) {
  ctx.strokeStyle = "rgba(30,44,60,0.75)";
  ctx.lineWidth = 2.2;
  ctx.lineCap = "round";
  for (let flock = 0; flock < 2; flock++) {
    const baseX = ((time * (26 + flock * 9) + flock * 520) % (W + 300)) - 150;
    const baseY = H * (0.2 + flock * 0.13) + Math.sin(time * 0.8 + flock) * 14 + state.plane.pitch * 60;
    for (let i = 0; i < 6; i++) {
      const x = baseX + (i % 3) * 34 - Math.floor(i / 3) * 18;
      const y = baseY + Math.floor(i / 3) * 20 + (i % 3) * 7;
      const flap = Math.sin(time * 9 + i * 1.3) * 5;
      ctx.beginPath();
      ctx.moveTo(x - 11, y + flap);
      ctx.quadraticCurveTo(x - 4, y - 4, x, y);
      ctx.quadraticCurveTo(x + 4, y - 4, x + 11, y + flap);
      ctx.stroke();
    }
  }
}

function drawObjectiveMarker(ctx, W, H, state, project) {
  if (state.mode !== "flying" || !state.objectivePoint) return;
  const target = state.objectivePoint;
  const pt = project(target);
  const dist = Math.round(Math.hypot(target.x - state.plane.x, target.z - state.plane.z));
  let x;
  let y;
  let offscreen = false;
  if (pt && pt.x > 70 && pt.x < W - 70 && pt.y > 120 && pt.y < H - 190) {
    x = pt.x;
    y = pt.y;
  } else {
    // Edge arrow pointing toward the objective.
    offscreen = true;
    const rel = Math.atan2(
      Math.sin(Math.atan2(target.x - state.plane.x, target.z - state.plane.z) - state.plane.heading),
      Math.cos(Math.atan2(target.x - state.plane.x, target.z - state.plane.z) - state.plane.heading),
    );
    x = clamp(W / 2 + Math.tan(clamp(rel, -1.2, 1.2)) * W * 0.42, 76, W - 76);
    y = clamp(H * 0.4 - (target.y - state.plane.y) * 0.22, 150, H - 230);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(clamp(rel, -1.4, 1.4));
    ctx.fillStyle = "#ffb35c";
    ctx.beginPath();
    ctx.moveTo(0, -26);
    ctx.lineTo(15, 8);
    ctx.lineTo(-15, 8);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    y += 30;
  }
  if (!offscreen) {
    ctx.strokeStyle = "#ffb35c";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(x, y - 20);
    ctx.lineTo(x + 15, y);
    ctx.lineTo(x, y + 20);
    ctx.lineTo(x - 15, y);
    ctx.closePath();
    ctx.stroke();
    ctx.fillStyle = "#ffe2b0";
    ctx.beginPath();
    ctx.arc(x, y, 3.6, 0, Math.PI * 2);
    ctx.fill();
    y += 38;
  }
  ctx.font = `700 14px "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = "center";
  const text = `${state.objectiveLabel} · ${dist} m`;
  const w = ctx.measureText(text).width + 24;
  ctx.fillStyle = "rgba(10,24,38,0.68)";
  ctx.beginPath();
  ctx.roundRect(x - w / 2, y - 14, w, 28, 9);
  ctx.fill();
  ctx.fillStyle = "#ffe9d2";
  ctx.textBaseline = "middle";
  ctx.fillText(text, x, y + 1);
}

function drawParticles(ctx, state, project) {
  for (const particle of state.particles) {
    const pt = project(particle);
    if (!pt) continue;
    const r = clamp(pt.scale * particle.size, 1, 9);
    ctx.globalAlpha = clamp(particle.life, 0, 1);
    ctx.fillStyle = particle.color;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

export function renderScene(ctx, W, H, state, time) {
  const palette = PALETTES[state.palette];
  const p = state.plane;
  const camBack = state.cameraMode === 1 ? 26 : 58;
  const camUp = state.cameraMode === 1 ? 10 : 20;
  const cam = {
    x: p.x - Math.sin(p.heading) * camBack,
    y: p.y + camUp,
    z: p.z - Math.cos(p.heading) * camBack,
  };
  const basis = cameraBasis(p.heading, p.pitch * 0.62 - 0.085, p.roll * 0.46);
  const project = makeProjector(W, H, cam, basis);

  drawSky(ctx, W, H, state, palette, time);
  drawDistantPeaks(ctx, W, H, state, palette);
  terrainMesh(ctx, W, H, state, project, palette);
  drawRunway(ctx, project, state, time);
  drawTargetZones(ctx, state, project, time);
  drawVillagesAndTrees(ctx, state, project);
  drawRings(ctx, state, project, time);
  drawClouds(ctx, state, project, time);
  drawBirds(ctx, W, H, state, time);
  drawParticles(ctx, state, project);

  // Falling parcels.
  for (const parcel of state.parcels) {
    const pt = project(parcel);
    if (pt) drawParcel(ctx, pt.x, pt.y, clamp(pt.scale * 17, 5, 44), Math.sin(time * 2.2 + parcel.seed) * 0.16);
  }

  // Aircraft shadow on the ground below.
  const groundY = Math.max(terrainHeight(p.x, p.z), 1);
  const shadow = project({ x: p.x + 24, y: groundY + 1.5, z: p.z + 10 });
  if (shadow && p.agl < 520) {
    ctx.fillStyle = `rgba(10,26,34,${clamp(0.34 - p.agl / 1600, 0.05, 0.3)})`;
    ctx.beginPath();
    ctx.ellipse(shadow.x, shadow.y, clamp(shadow.scale * 66, 8, 120), clamp(shadow.scale * 17, 3, 30), -p.roll * 0.4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Speed streaks at high throttle.
  if (state.mode === "flying" && p.speed > 150) {
    ctx.strokeStyle = "rgba(255,255,255,0.34)";
    ctx.lineWidth = 2;
    for (let i = 0; i < 14; i++) {
      const a = hash2(i, Math.floor(time * 9)) * Math.PI * 2;
      const r0 = H * (0.34 + hash2(i, 5) * 0.24);
      const x = W / 2 + Math.cos(a) * r0 * 1.5;
      const y = H / 2 + Math.sin(a) * r0;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(a) * 44, y + Math.sin(a) * 30);
      ctx.stroke();
    }
  }

  // The plane itself, large in frame; cockpit camera shrinks it to the nose.
  const planeScale = (state.cameraMode === 1 ? 0.62 : 1.02) * clamp(H / 720, 0.72, 1.25);
  const planeY = state.mode === "title" ? H * 0.52 : state.cameraMode === 1 ? H * 0.82 : H * 0.66;
  drawAircraft(ctx, W / 2, planeY, planeScale, state, time);

  // Vignette and damage flash.
  const vignette = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.95);
  vignette.addColorStop(0, "rgba(0,0,0,0)");
  vignette.addColorStop(1, "rgba(4,12,22,0.34)");
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, W, H);
  if (state.damageFlash > 0) {
    ctx.fillStyle = `rgba(200,40,24,${state.damageFlash * 0.28})`;
    ctx.fillRect(0, 0, W, H);
  }

  // HUD layers.
  if (state.mode !== "title") {
    drawCompassTape(ctx, W, p.heading);
    drawObjective(ctx, W, state);
    drawInstruments(ctx, W, H, state);
    drawObjectiveMarker(ctx, W, H, state, project);
    drawWarnings(ctx, W, H, state, time);
    drawToast(ctx, W, H, state);
    if (state.mode === "flying") drawControlsHint(ctx, W, H);
  } else {
    // Title keeps a slim instrument strip so the cover shows a flown cockpit.
    drawCompassTape(ctx, W, p.heading);
    drawInstruments(ctx, W, H, state);
    drawTitle(ctx, W, H, state, time);
  }
  if (state.mode === "paused") drawPause(ctx, W, H);
  if (state.mode === "won" || state.mode === "lost") drawDebrief(ctx, W, H, state);
}
