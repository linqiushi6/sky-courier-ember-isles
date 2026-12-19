// Procedural Ember Isles terrain: island bumps, ridges, a flattened runway
// plateau, and biome colours. Fully deterministic — no assets, no network.

import { RUNWAY, clamp, lerp } from "./config.js";

// Island peaks: [x, z, radius, height]
const ISLANDS = [
  [-700, -500, 900, 210], [650, -350, 820, 180], [-150, 500, 760, 150],
  [900, 700, 900, 260], [-1050, 1100, 850, 300], [250, 1400, 700, 140],
  [-650, 2050, 800, 240], [1050, 2200, 880, 320], [-250, 2850, 760, 130],
  [800, 3200, 900, 280], [-950, 3600, 860, 330], [150, 4200, 900, 220],
  [-1600, 300, 1100, 420], [1700, 1500, 1150, 460], [-1700, 2600, 1100, 440],
  [1650, 3700, 1150, 480], [0, 5200, 1300, 380], [-900, -1500, 1000, 300],
  [950, -1400, 1000, 320],
];

export function hash2(i, j) {
  let n = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

function ridgeNoise(x, z) {
  const a = Math.sin(x * 0.0016 + Math.sin(z * 0.0011) * 2.1);
  const b = Math.cos(z * 0.0013 - Math.sin(x * 0.0009) * 1.7);
  const c = Math.sin((x + z) * 0.0035) * 0.35;
  return (a * b + c) * 34;
}

export function rawHeight(x, z) {
  let h = -48 + ridgeNoise(x, z) * 0.32;
  for (const [ix, iz, r, peak] of ISLANDS) {
    const dx = x - ix;
    const dz = z - iz;
    const d2 = (dx * dx + dz * dz) / (r * r);
    if (d2 < 4) h += peak * 0.54 * Math.exp(-d2 * 1.55);
  }
  h += Math.max(0, ridgeNoise(x, z)) * clamp((h - 30) / 180, 0, 1) * 0.7;
  return h;
}

// The runway sits on a level plateau; blend the hills down around it.
export function terrainHeight(x, z) {
  let h = rawHeight(x, z);
  const dx = Math.abs(x - RUNWAY.x);
  const dz = Math.abs(z - RUNWAY.z);
  const flatX = RUNWAY.width * 2.6;
  const flatZ = RUNWAY.length * 0.72;
  if (dx < flatX && dz < flatZ) {
    const tx = clamp((flatX - dx) / (flatX * 0.55), 0, 1);
    const tz = clamp((flatZ - dz) / (flatZ * 0.4), 0, 1);
    const t = Math.min(tx, tz);
    const smooth = t * t * (3 - 2 * t);
    h = lerp(h, RUNWAY.elevation, smooth);
  }
  return h;
}

export function isOverRunway(x, z, margin = 0) {
  return (
    Math.abs(x - RUNWAY.x) <= RUNWAY.width / 2 + margin &&
    Math.abs(z - RUNWAY.z) <= RUNWAY.length / 2 + margin
  );
}

function mix(c1, c2, t) {
  return [
    Math.round(lerp(c1[0], c2[0], t)),
    Math.round(lerp(c1[1], c2[1], t)),
    Math.round(lerp(c1[2], c2[2], t)),
  ];
}

const BIOMES = [
  { upTo: -6, color: [18, 84, 122] },     // deep water
  { upTo: 2, color: [32, 128, 160] },     // shallows
  { upTo: 14, color: [232, 205, 150] },   // sand
  { upTo: 70, color: [96, 168, 92] },     // meadow
  { upTo: 150, color: [58, 132, 78] },    // forest green
  { upTo: 240, color: [104, 116, 96] },   // high pasture / scrub
  { upTo: 340, color: [128, 118, 112] },  // rock
  { upTo: 1e9, color: [240, 244, 248] },  // snow cap
];

// Colour for one terrain quad, shaded by height band, slope and a checker
// of fields on the lowlands so the ground reads as farmed islands.
export function biomeColor(height, slope, x, z, light) {
  let idx = BIOMES.findIndex((b) => height <= b.upTo);
  if (idx < 0) idx = BIOMES.length - 1;
  let color = BIOMES[idx].color;
  if (idx > 0 && height > -6) {
    const prev = BIOMES[idx - 1];
    const span = Math.min(46, BIOMES[idx].upTo - prev.upTo);
    const t = clamp((height - (BIOMES[idx].upTo - span)) / span, 0, 1);
    color = mix(prev.color, color, t);
  }
  // Patchwork fields on gentle lowland.
  if (height > 12 && height < 95 && slope < 0.32) {
    const cell = hash2(Math.floor(x / 340), Math.floor(z / 340));
    if (cell > 0.62) color = mix(color, [196, 178, 92], 0.34);
    else if (cell < 0.2) color = mix(color, [74, 148, 70], 0.3);
  }
  const shade = clamp(light * (1 - slope * 0.34), 0.6, 1.1);
  return `rgb(${Math.round(color[0] * shade)},${Math.round(color[1] * shade)},${Math.round(color[2] * shade)})`;
}

// Deterministic scenery anchors: pine trees and village houses.
export function sceneryAt(cellX, cellZ) {
  const r = hash2(cellX, cellZ);
  const x = cellX * 110 + hash2(cellZ, cellX * 3) * 80;
  const z = cellZ * 110 + hash2(cellX * 5, cellZ) * 80;
  return { x, z, r };
}

export const VILLAGES = [
  { x: -620, z: 650, name: "Ternwick" },
  { x: 560, z: 1350, name: "Gullhaven" },
  { x: -80, z: 2350, name: "Emberport" },
  { x: 720, z: 3300, name: "Lantern Cay" },
  { x: -420, z: 2750, name: "Pinewatch" },
];
