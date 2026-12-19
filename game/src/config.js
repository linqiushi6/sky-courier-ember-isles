// Sky Courier: Ember Isles — shared constants, missions and small math helpers.

export const WORLD = {
  waterLevel: 0,
  ceiling: 950,
  stallSpeed: 44,
  cruiseSpeed: 118,
  maxSpeed: 196,
  ringRadius: 62,
};

export const RUNWAY = {
  x: 0,
  z: 2850,
  length: 980,
  width: 76,
  heading: 0,
  elevation: 22,
};

// Three sorties, each teaching one more decision: steer, aim, then land.
export const MISSIONS = [
  {
    id: "dawn-rings",
    name: "1 · Dawn Ring Run",
    brief: "Thread every ember ring over the waking isles.",
    goal: "Fly through 8 sky rings",
    kind: "rings",
    timeLimit: 150,
    fuel: 100,
    palette: "dawn",
    start: { x: -40, y: 300, z: -900, heading: 0.04, speed: 122 },
    rings: [
      { x: 0, y: 310, z: -250 },
      { x: -260, y: 350, z: 350 },
      { x: 180, y: 300, z: 950 },
      { x: 520, y: 390, z: 1550 },
      { x: 120, y: 330, z: 2150 },
      { x: -420, y: 380, z: 2750 },
      { x: -120, y: 320, z: 3400 },
      { x: 260, y: 360, z: 4050 },
    ],
    targets: [],
  },
  {
    id: "parcel-post",
    name: "2 · Parcel Post",
    brief: "Drop glowing parcels into the village circles. Lead your target!",
    goal: "Deliver 4 parcels (Space to drop)",
    kind: "parcels",
    timeLimit: 210,
    fuel: 100,
    palette: "day",
    start: { x: -500, y: 340, z: -800, heading: 0.1, speed: 118 },
    rings: [
      { x: -300, y: 330, z: 100 },
      { x: 350, y: 360, z: 1500 },
      { x: -150, y: 330, z: 3000 },
    ],
    targets: [
      { x: -620, z: 650, radius: 150, village: "Ternwick" },
      { x: 560, z: 1350, radius: 150, village: "Gullhaven" },
      { x: -80, z: 2350, radius: 160, village: "Emberport" },
      { x: 720, z: 3300, radius: 150, village: "Lantern Cay" },
    ],
  },
  {
    id: "sunset-landing",
    name: "3 · Sunset Landing",
    brief: "Ride the approach rings down and grease the runway landing.",
    goal: "3 approach rings, then land (G = gear)",
    kind: "landing",
    timeLimit: 180,
    fuel: 82,
    palette: "dusk",
    start: { x: 60, y: 430, z: -250, heading: 0, speed: 126 },
    rings: [
      { x: 0, y: 360, z: 500 },
      { x: 0, y: 290, z: 1150 },
      { x: 0, y: 205, z: 1750 },
    ],
    targets: [],
  },
];

export const PALETTES = {
  dawn: {
    skyTop: "#2c4a7c", skyMid: "#7fa8c9", skyLow: "#f6c177",
    sun: "#ffd9a0", haze: "rgba(246,193,119,0.20)", light: 0.92,
  },
  day: {
    skyTop: "#2f6fb4", skyMid: "#79b5dd", skyLow: "#dceef7",
    sun: "#fff3cf", haze: "rgba(220,238,247,0.16)", light: 1.0,
  },
  dusk: {
    skyTop: "#2a2a5e", skyMid: "#8a5a8e", skyLow: "#ff9e64",
    sun: "#ffb37a", haze: "rgba(255,158,100,0.22)", light: 0.8,
  },
};

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function headingDegrees(heading) {
  const deg = Math.round(((heading * 180) / Math.PI) % 360);
  return ((deg % 360) + 360) % 360;
}

export function formatClock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function distance3(a, b) {
  const dx = a.x - b.x;
  const dy = (a.y ?? 0) - (b.y ?? 0);
  const dz = a.z - b.z;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}
