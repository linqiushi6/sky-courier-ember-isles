// Sky Courier: Ember Isles — game state, flight model, missions and input.
// Fly rings, drop parcels to island villages, and land before fuel or
// daylight runs out. Keyboard and mouse, fully offline.

import { MISSIONS, RUNWAY, WORLD, clamp, distance3, wrapAngle } from "./config.js";
import { isOverRunway, terrainHeight } from "./terrain.js";
import { renderScene } from "./render.js";
import { missionCardRects } from "./hud.js";
import { SoundBank } from "./audio.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const statusLine = document.getElementById("status");
const sound = new SoundBank();
const params = new URLSearchParams(location.search);
const shotMode = params.get("shot");

let W = 1280;
let H = 720;
function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth;
  H = window.innerHeight;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener("resize", resize);
resize();

function loadBestScore() {
  try {
    return Number(localStorage.getItem("sky-courier-best") || 0);
  } catch {
    return 0;
  }
}

function saveBestScore(score) {
  try {
    localStorage.setItem("sky-courier-best", String(score));
  } catch {
    // Storage may be unavailable in a sandboxed frame; the game plays on.
  }
}

function freshState(missionIndex) {
  const mission = MISSIONS[missionIndex];
  // Ring headings follow the route so each hoop faces the approaching plane.
  const rings = mission.rings.map((ring, i) => {
    const prev = i === 0 ? mission.start : mission.rings[i - 1];
    return { ...ring, done: false, heading: Math.atan2(ring.x - prev.x, ring.z - prev.z) };
  });
  return {
    mode: "title",
    missionIndex,
    palette: mission.palette,
    plane: {
      x: mission.start.x, y: mission.start.y, z: mission.start.z,
      heading: mission.start.heading, pitch: 0.02, roll: 0,
      speed: mission.start.speed, throttle: 0.62, vy: 0, agl: 200,
      gearDown: mission.kind === "landing",
    },
    rings,
    targets: mission.targets.map((t) => ({ ...t, done: false })),
    parcels: [],
    particles: [],
    nextRing: 0,
    nextTarget: 0,
    ringsDone: 0,
    delivered: 0,
    parcelsLeft: mission.kind === "parcels" ? 7 : 3,
    score: 0,
    bestScore: loadBestScore(),
    fuel: mission.fuel,
    hull: 100,
    timeLeft: mission.timeLimit,
    elapsed: 0,
    combo: 0,
    toast: "",
    toastUntil: 0,
    objectiveText: mission.goal,
    progressText: "",
    objectivePoint: null,
    objectiveLabel: "",
    debriefText: "",
    damageFlash: 0,
    cameraMode: 0,
    onRunway: false,
    landed: false,
    dropCooldown: 0,
    scrapeCooldown: 0,
  };
}

let state = freshState(0);
const keys = new Set();
const mouse = { x: 0, y: 0, active: false, lastMove: -10 };

function announce(text) {
  statusLine.textContent = text;
}

function toast(text, seconds = 2.4) {
  state.toast = text;
  state.toastUntil = state.elapsed + seconds;
  announce(text);
}

function burst(x, y, z, color, count = 26, spread = 46) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const e = (Math.random() - 0.5) * 1.6;
    const v = spread * (0.4 + Math.random() * 0.9);
    state.particles.push({
      x, y, z,
      vx: Math.cos(a) * Math.cos(e) * v,
      vy: Math.sin(e) * v + 14,
      vz: Math.sin(a) * Math.cos(e) * v,
      life: 1,
      size: 2.4 + Math.random() * 3.4,
      color,
    });
  }
}

function currentObjective() {
  const mission = MISSIONS[state.missionIndex];
  if (mission.kind === "parcels" && state.delivered < state.targets.length) {
    const target = state.targets[state.nextTarget];
    return {
      point: { x: target.x, y: terrainHeight(target.x, target.z) + 60, z: target.z },
      label: target.village,
      text: `Drop a parcel on ${target.village} — Space`,
      progress: `Delivered ${state.delivered}/${state.targets.length} · rings ${state.ringsDone}/${state.rings.length} (bonus)`,
    };
  }
  if (state.nextRing < state.rings.length) {
    const ring = state.rings[state.nextRing];
    return {
      point: ring,
      label: `Ring ${state.nextRing + 1}`,
      text: mission.kind === "landing" ? "Ride the approach rings down" : "Thread the glowing ring",
      progress: `Rings ${state.ringsDone}/${state.rings.length}` +
        (mission.kind === "parcels" ? ` · delivered ${state.delivered}/${state.targets.length}` : ""),
    };
  }
  if (mission.kind === "landing" || mission.kind === "rings") {
    return {
      point: { x: RUNWAY.x, y: RUNWAY.elevation + 30, z: RUNWAY.z - RUNWAY.length / 2 },
      label: "Runway",
      text: mission.kind === "landing" ? "Land on the runway, gently" : "All rings! Land at Emberport",
      progress: `Rings ${state.ringsDone}/${state.rings.length} · score ${state.score}`,
    };
  }
  return { point: null, label: "", text: mission.goal, progress: "" };
}

function refreshObjective() {
  const objective = currentObjective();
  state.objectiveText = objective.text;
  state.progressText = objective.progress;
  state.objectivePoint = objective.point;
  state.objectiveLabel = objective.label;
}

function startMission(index) {
  const best = state.bestScore;
  state = freshState(index);
  state.bestScore = best;
  state.mode = "flying";
  refreshObjective();
  toast(MISSIONS[index].name, 2.2);
  sound.ensure();
  announce(`${MISSIONS[index].name}. ${MISSIONS[index].goal}`);
}

function endMission(won, reason) {
  state.mode = won ? "won" : "lost";
  state.debriefText = reason;
  if (won) {
    state.score += Math.round(state.timeLeft) * 4 + Math.round(state.hull) * 3;
    sound.fanfare();
    burst(state.plane.x, state.plane.y + 30, state.plane.z, "#ffb35c", 60, 70);
  }
  if (state.score > state.bestScore) {
    state.bestScore = state.score;
    saveBestScore(state.bestScore);
  }
  sound.setFlight(0, 0, false);
  announce(`${won ? "Sortie complete" : "Sortie lost"}. ${reason} Score ${state.score}.`);
}

function dropParcel() {
  if (state.mode !== "flying" || state.dropCooldown > 0) return;
  if (state.parcelsLeft <= 0) {
    toast("No parcels left!");
    return;
  }
  state.parcelsLeft -= 1;
  state.dropCooldown = 0.8;
  const p = state.plane;
  state.parcels.push({
    x: p.x, y: p.y - 14, z: p.z,
    vx: Math.sin(p.heading) * p.speed * 0.82,
    vy: p.vy - 6,
    vz: Math.cos(p.heading) * p.speed * 0.82,
    seed: Math.random() * 10,
  });
  sound.parcelWhistle();
  toast(`Parcel away! ${state.parcelsLeft} left`, 1.6);
}

function checkRingPass() {
  const ring = state.rings[state.nextRing];
  if (!ring) return;
  const p = state.plane;
  const dist = distance3(p, ring);
  if (dist < WORLD.ringRadius * 0.92) {
    ring.done = true;
    state.ringsDone += 1;
    state.nextRing += 1;
    state.combo += 1;
    const points = 250 + state.combo * 25;
    state.score += points;
    burst(ring.x, ring.y, ring.z, "#ffb35c", 34, 58);
    sound.ringChime(state.combo);
    toast(`Ring ${state.ringsDone}/${state.rings.length}  +${points}`);
    refreshObjective();
  }
}

function updateParcels(dt) {
  const mission = MISSIONS[state.missionIndex];
  for (const parcel of state.parcels) {
    // Parachute drag: horizontal speed bleeds off, sink settles near -26.
    parcel.vx *= Math.pow(0.42, dt);
    parcel.vz *= Math.pow(0.42, dt);
    parcel.vy += (-27 - parcel.vy) * Math.min(1, dt * 1.7);
    parcel.x += parcel.vx * dt;
    parcel.y += parcel.vy * dt;
    parcel.z += parcel.vz * dt;
    const ground = Math.max(terrainHeight(parcel.x, parcel.z), 0);
    if (parcel.y <= ground + 4) {
      parcel.landed = true;
      let deliveredHere = false;
      for (const target of state.targets) {
        if (target.done) continue;
        const d = Math.hypot(parcel.x - target.x, parcel.z - target.z);
        if (d <= target.radius) {
          target.done = true;
          deliveredHere = true;
          state.delivered += 1;
          const bullseye = d <= target.radius * 0.3;
          const points = bullseye ? 650 : 420;
          state.score += points;
          burst(parcel.x, ground + 26, parcel.z, bullseye ? "#ffd98a" : "#7fe3d4", 42, 52);
          sound.ringChime(4);
          toast(`${bullseye ? "Bullseye" : "Delivered"} — ${target.village}  +${points}`, 3);
          while (state.nextTarget < state.targets.length && state.targets[state.nextTarget].done) {
            state.nextTarget += 1;
          }
          break;
        }
      }
      if (!deliveredHere) {
        burst(parcel.x, ground + 12, parcel.z, "#c9b18a", 16, 30);
        sound.thud(false);
        if (mission.kind === "parcels") toast("Parcel missed the circle", 2);
      }
      refreshObjective();
      if (mission.kind === "parcels" && state.delivered >= state.targets.length) {
        endMission(true, "Every village got its parcel before dark.");
      } else if (mission.kind === "parcels" && state.parcelsLeft <= 0 && state.parcels.every((q) => q.landed)) {
        endMission(false, "Out of parcels with villages still waiting.");
      }
    }
  }
  state.parcels = state.parcels.filter((parcel) => !parcel.landed);
}

function updateFlight(dt) {
  const p = state.plane;
  const mission = MISSIONS[state.missionIndex];

  // --- Steering: keyboard wins, otherwise the mouse aims the nose.
  let rollTarget = 0;
  let pitchTarget = 0;
  if (keys.has("arrowleft") || keys.has("a")) rollTarget = -0.95;
  if (keys.has("arrowright") || keys.has("d")) rollTarget = 0.95;
  if (keys.has("arrowup")) pitchTarget = 0.34;
  if (keys.has("arrowdown")) pitchTarget = -0.38;
  const keyboardSteering = rollTarget !== 0 || pitchTarget !== 0;
  if (!keyboardSteering && mouse.active && state.elapsed - mouse.lastMove < 4) {
    rollTarget = clamp(mouse.x * 1.25, -1.02, 1.02);
    pitchTarget = clamp(-mouse.y * 0.52, -0.42, 0.4);
  }
  const response = 1 - Math.pow(0.0016, dt); // snappy but weighty
  p.roll += (rollTarget - p.roll) * response;
  p.pitch += (pitchTarget - p.pitch) * (1 - Math.pow(0.004, dt));

  // --- Throttle and energy.
  if (keys.has("shift")) p.throttle = clamp(p.throttle + dt * 0.55, 0, 1);
  if (keys.has("control")) p.throttle = clamp(p.throttle - dt * 0.55, 0, 1);
  if (state.fuel <= 0) p.throttle = 0;
  const thrust = p.throttle * 54;
  const drag = 0.0019 * p.speed * p.speed + Math.abs(p.roll) * 9;
  const gravityAlongPath = Math.sin(p.pitch) * 46;
  p.speed = clamp(p.speed + (thrust - drag - gravityAlongPath) * dt, 18, WORLD.maxSpeed);
  state.fuel = Math.max(0, state.fuel - dt * (0.13 + p.throttle * 0.52));

  // --- Stall: below flying speed the nose drops and lift fades.
  const stalled = p.speed < WORLD.stallSpeed;
  if (stalled) p.pitch += (-0.42 - p.pitch) * dt * 1.6;

  // --- Kinematics. Bank turns the plane; pitch trades speed for height.
  const turnRate = Math.sin(p.roll) * clamp(p.speed / 95, 0.45, 1.5) * 0.62;
  p.heading = wrapAngle(p.heading + turnRate * dt);
  p.vy = Math.sin(p.pitch) * p.speed * (stalled ? 0.45 : 1) - (stalled ? 17 : 0);
  const groundSpeed = Math.cos(p.pitch) * p.speed;
  p.x += Math.sin(p.heading) * groundSpeed * dt;
  p.z += Math.cos(p.heading) * groundSpeed * dt;
  p.y = clamp(p.y + p.vy * dt, 4, WORLD.ceiling);
  if (p.y >= WORLD.ceiling - 1) p.pitch = Math.min(p.pitch, 0);

  // Soft world edge: a gentle headwind turns you back toward the isles.
  const fromHome = Math.hypot(p.x, p.z - 1800);
  if (fromHome > 5600) {
    const home = Math.atan2(-p.x, 1800 - p.z);
    p.heading += wrapAngle(home - p.heading) * dt * 0.35;
    toast("Headwind — turning back to the isles", 1.4);
  }

  const ground = Math.max(terrainHeight(p.x, p.z), 0);
  p.agl = p.y - ground;
  state.onRunway = isOverRunway(p.x, p.z, 6);

  // --- Ground contact: landing, scraping, or crashing.
  state.scrapeCooldown = Math.max(0, state.scrapeCooldown - dt);
  if (p.y <= ground + 7) {
    const sink = -p.vy;
    if (state.onRunway && p.gearDown && sink < 26 && p.speed < 128 && Math.abs(p.roll) < 0.4) {
      p.y = ground + 7;
      p.pitch *= 0.8;
      p.roll *= 0.7;
      p.speed = Math.max(0, p.speed - dt * 34);
      if (!state.landed) {
        state.landed = true;
        const quality = sink < 9 ? "Greased it" : sink < 17 ? "Firm arrival" : "Bounced, but down";
        state.score += Math.round(650 - sink * 14 + Math.max(0, 110 - p.speed) * 2);
        burst(p.x, p.y + 8, p.z, "#f2efe4", 30, 36);
        sound.thud(sink > 16);
        toast(`${quality}!`, 2.6);
        if (mission.kind === "landing" && state.ringsDone >= state.rings.length) {
          endMission(true, `${quality} — home before the last light.`);
        } else if (mission.kind === "rings" && state.ringsDone >= state.rings.length) {
          endMission(true, `${quality} — a perfect ring run, parked at Emberport.`);
        } else if (mission.kind === "landing") {
          toast("Down safely, but the approach rings still count — take off again!", 3.2);
          state.landed = false;
        }
      }
    } else if (sink > 42 || p.speed > 165 || ground <= 1) {
      state.hull = 0;
      burst(p.x, p.y + 16, p.z, "#ff8a5c", 70, 80);
      sound.thud(true);
      endMission(false, ground <= 1 ? "Ditched in the shallows. The isles keep the parcels." : "The hillside won that argument.");
    } else {
      // Scraping terrain: damage, bounce back into the air.
      p.y = ground + 16;
      p.pitch = Math.max(p.pitch, 0.12);
      p.speed = Math.max(52, p.speed * 0.82);
      if (state.scrapeCooldown <= 0) {
        state.hull -= 16 + sink * 0.5;
        state.damageFlash = 1;
        state.scrapeCooldown = 0.9;
        state.combo = 0;
        burst(p.x, p.y, p.z, "#ffb35c", 24, 44);
        sound.thud(true);
        toast("Hull damage — mind the terrain!", 2.2);
        if (state.hull <= 0) endMission(false, "Too much bent metal to stay airborne.");
      }
    }
  } else if (p.agl > 60) {
    state.landed = false;
  }

  // Wingtip vortices stream off the tips in a hard bank.
  if (Math.abs(p.roll) > 0.55 && Math.random() < dt * 26) {
    const side = p.roll > 0 ? -1 : 1;
    burst(
      p.x + Math.cos(p.heading) * side * 46,
      p.y - 4,
      p.z - Math.sin(p.heading) * side * 46,
      "rgba(255,255,255,0.85)",
      2,
      7,
    );
  }

  checkRingPass();
  updateParcels(dt);

  // --- Clock.
  state.timeLeft -= dt;
  if (state.timeLeft <= 0 && state.mode === "flying") {
    endMission(false, "Darkness closed over the isles before the sortie was done.");
  }
  state.dropCooldown = Math.max(0, state.dropCooldown - dt);
  refreshObjective();
  sound.setFlight(p.throttle, p.speed, true);
}

function updateParticles(dt) {
  for (const particle of state.particles) {
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.z += particle.vz * dt;
    particle.vy -= 26 * dt;
    particle.life -= dt * 0.85;
  }
  state.particles = state.particles.filter((particle) => particle.life > 0);
}

// Deterministic screenshot scenes: ?shot=title|play|parcel|landing|won
function applyShot(name) {
  const scenes = {
    title: () => {
      state = freshState(0);
      state.mode = "title";
      Object.assign(state.plane, { x: -120, y: 330, z: 60, heading: 0.1, pitch: 0.03, roll: -0.22, speed: 126, throttle: 0.66 });
      state.rings[0].done = true;
      state.ringsDone = 1;
      state.nextRing = 1;
      refreshObjective();
    },
    play: () => {
      state = freshState(0);
      state.mode = "flying";
      Object.assign(state.plane, { x: -70, y: 318, z: 520, heading: 0.2, pitch: 0.05, roll: 0.42, speed: 134, throttle: 0.74 });
      state.rings[0].done = state.rings[1].done = true;
      state.ringsDone = 2;
      state.nextRing = 2;
      state.score = 575;
      state.timeLeft = 118;
      refreshObjective();
    },
    parcel: () => {
      state = freshState(1);
      state.mode = "flying";
      Object.assign(state.plane, { x: -720, y: 372, z: 40, heading: 0.08, pitch: -0.04, roll: -0.3, speed: 112, throttle: 0.55 });
      state.parcelsLeft = 6;
      state.delivered = 0;
      state.score = 250;
      state.timeLeft = 176;
      state.parcels.push({ x: -612, y: 232, z: 430, vx: 8, vy: -27, vz: 34, seed: 2.4 });
      refreshObjective();
    },
    landing: () => {
      state = freshState(2);
      state.mode = "flying";
      Object.assign(state.plane, { x: 6, y: 168, z: 1850, heading: 0.01, pitch: -0.07, roll: 0.08, speed: 96, throttle: 0.34, gearDown: true });
      state.rings.forEach((ring) => { ring.done = true; });
      state.ringsDone = 3;
      state.nextRing = 3;
      state.score = 925;
      state.timeLeft = 96;
      state.fuel = 41;
      refreshObjective();
    },
    won: () => {
      state = freshState(2);
      state.mode = "won";
      Object.assign(state.plane, { x: 0, y: RUNWAY.elevation + 9, z: RUNWAY.z + 60, heading: 0, pitch: 0, roll: 0, speed: 0, throttle: 0, gearDown: true });
      state.rings.forEach((ring) => { ring.done = true; });
      state.ringsDone = 3;
      state.nextRing = 3;
      state.score = 2140;
      state.bestScore = 2140;
      state.hull = 94;
      state.timeLeft = 88;
      state.debriefText = "Greased it — home before the last light.";
      refreshObjective();
    },
  };
  if (scenes[name]) {
    scenes[name]();
    state.elapsed = 12.4;
    state.plane.agl = state.plane.y - Math.max(terrainHeight(state.plane.x, state.plane.z), 0);
  }
}

if (shotMode) applyShot(shotMode);
else refreshObjective();

window.addEventListener("keydown", (event) => {
  const key = event.key.toLowerCase();
  if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(key)) event.preventDefault();
  keys.add(key);
  sound.ensure();
  if (shotMode) return;

  if (state.mode === "title") {
    if (key === "1" || key === "2" || key === "3") {
      state = freshState(Number(key) - 1);
      refreshObjective();
    } else if (key === "enter" || key === " ") {
      startMission(state.missionIndex);
    }
    return;
  }
  if (key === "p" || (key === "enter" && state.mode === "paused")) {
    state.mode = state.mode === "paused" ? "flying" : "paused";
    return;
  }
  if (key === "escape") {
    state = freshState(state.missionIndex);
    refreshObjective();
    sound.setFlight(0, 0, false);
    return;
  }
  if (key === "r") {
    startMission(state.missionIndex);
    return;
  }
  if (state.mode === "won" || state.mode === "lost") {
    if (key === "enter") {
      if (state.mode === "won" && state.missionIndex < MISSIONS.length - 1) startMission(state.missionIndex + 1);
      else if (state.mode === "won") {
        state = freshState(0);
        refreshObjective();
      } else startMission(state.missionIndex);
    }
    return;
  }
  if (state.mode !== "flying") return;
  if (key === " ") dropParcel();
  if (key === "g") {
    state.plane.gearDown = !state.plane.gearDown;
    toast(state.plane.gearDown ? "Gear down" : "Gear up", 1.4);
  }
  if (key === "c") {
    state.cameraMode = state.cameraMode === 0 ? 1 : 0;
    toast(state.cameraMode ? "Nose camera" : "Chase camera", 1.4);
  }
  if (key === "m") toast(sound.toggleMute() ? "Sound off" : "Sound on", 1.4);
});
window.addEventListener("keyup", (event) => keys.delete(event.key.toLowerCase()));

canvas.addEventListener("mousemove", (event) => {
  mouse.x = (event.clientX / W) * 2 - 1;
  mouse.y = (event.clientY / H) * 2 - 1;
  mouse.active = true;
  mouse.lastMove = state.elapsed;
});
canvas.addEventListener("mousedown", (event) => {
  sound.ensure();
  if (shotMode) return;
  if (state.mode === "title") {
    const rects = missionCardRects(W, H);
    const hit = rects.findIndex((r) => event.clientX >= r.x && event.clientX <= r.x + r.w && event.clientY >= r.y && event.clientY <= r.y + r.h);
    if (hit >= 0) {
      if (hit === state.missionIndex) startMission(hit);
      else {
        state = freshState(hit);
        refreshObjective();
      }
    } else startMission(state.missionIndex);
  } else if (state.mode === "flying") {
    dropParcel();
  } else if (state.mode === "paused") {
    state.mode = "flying";
  }
});
canvas.addEventListener("wheel", (event) => {
  if (state.mode !== "flying") return;
  event.preventDefault();
  state.plane.throttle = clamp(state.plane.throttle - Math.sign(event.deltaY) * 0.07, 0, 1);
}, { passive: false });

let lastTime = performance.now();
function frame(now) {
  const dt = clamp((now - lastTime) / 1000, 0, 0.05);
  lastTime = now;
  if (!shotMode) {
    state.elapsed += dt;
    if (state.mode === "flying") updateFlight(dt);
    else if (state.mode === "title") {
      // Gentle scenic drift behind the title.
      state.plane.z += dt * 26;
      state.plane.roll = Math.sin(state.elapsed * 0.4) * 0.16;
      if (state.plane.z > 1500) state.plane.z = -500;
    }
    updateParticles(dt);
    state.damageFlash = Math.max(0, state.damageFlash - dt * 2.2);
  }
  renderScene(ctx, W, H, state, shotMode ? 12.4 : state.elapsed);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
