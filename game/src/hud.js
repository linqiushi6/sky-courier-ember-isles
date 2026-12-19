// Flight instruments and screens: compass tape, lit gauges, artificial
// horizon, objective banner, title / pause / debrief panels.

import { MISSIONS, clamp, formatClock, headingDegrees } from "./config.js";

const INK = "#f7f3e8";
const AMBER = "#ffb35c";
const TEAL = "#7fe3d4";

function panel(ctx, x, y, w, h, alpha = 0.62) {
  ctx.fillStyle = `rgba(10,24,38,${alpha})`;
  ctx.strokeStyle = "rgba(127,227,212,0.4)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 14);
  ctx.fill();
  ctx.stroke();
}

function label(ctx, text, x, y, size, color = INK, align = "center", weight = 700) {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.fillText(text, x, y);
}

export function drawCompassTape(ctx, W, heading) {
  const w = Math.min(520, W * 0.46);
  const x = W / 2 - w / 2;
  panel(ctx, x, 14, w, 44, 0.55);
  const deg = headingDegrees(heading);
  const names = { 0: "N", 45: "NE", 90: "E", 135: "SE", 180: "S", 225: "SW", 270: "W", 315: "NW" };
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x + 4, 16, w - 8, 40, 10);
  ctx.clip();
  for (let value = Math.floor((deg - 75) / 5) * 5; value <= deg + 75; value += 5) {
    const shown = ((value % 360) + 360) % 360;
    const d = value - deg;
    const px = W / 2 + d * (w / 150);
    const major = shown % 45 === 0;
    ctx.strokeStyle = major ? AMBER : "rgba(247,243,232,0.65)";
    ctx.lineWidth = major ? 2.4 : 1.2;
    ctx.beginPath();
    ctx.moveTo(px, 20);
    ctx.lineTo(px, major ? 34 : 28);
    ctx.stroke();
    if (major) label(ctx, names[shown], px, 46, 15, AMBER);
    else if (shown % 30 === 0) label(ctx, String(shown / 10), px, 46, 12, "rgba(247,243,232,0.8)");
  }
  ctx.restore();
  // Centre lubber mark and digital heading.
  ctx.fillStyle = "#ff7a45";
  ctx.beginPath();
  ctx.moveTo(W / 2 - 8, 14);
  ctx.lineTo(W / 2 + 8, 14);
  ctx.lineTo(W / 2, 26);
  ctx.closePath();
  ctx.fill();
  label(ctx, `${String(deg).padStart(3, "0")}°`, W / 2, 70, 17, TEAL);
}

function gauge(ctx, cx, cy, r, title, valueText, frac, color, warn) {
  const grad = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.35, r * 0.2, cx, cy, r);
  grad.addColorStop(0, "#22455c");
  grad.addColorStop(1, "#0b1e2e");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = warn ? "#ff5a47" : "rgba(127,227,212,0.65)";
  ctx.lineWidth = warn ? 3 : 2;
  ctx.stroke();
  // Tick arc.
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    ctx.strokeStyle = i >= 9 ? "#ff5a47" : "rgba(247,243,232,0.75)";
    ctx.lineWidth = i % 5 === 0 ? 2.4 : 1.2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r * 0.8, cy + Math.sin(a) * r * 0.8);
    ctx.lineTo(cx + Math.cos(a) * r * 0.92, cy + Math.sin(a) * r * 0.92);
    ctx.stroke();
  }
  // Needle.
  const a = Math.PI * 0.75 + clamp(frac, 0, 1) * Math.PI * 1.5;
  ctx.strokeStyle = color;
  ctx.lineWidth = 3.4;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(cx - Math.cos(a) * r * 0.16, cy - Math.sin(a) * r * 0.16);
  ctx.lineTo(cx + Math.cos(a) * r * 0.74, cy + Math.sin(a) * r * 0.74);
  ctx.stroke();
  ctx.fillStyle = "#f7f3e8";
  ctx.beginPath();
  ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
  ctx.fill();
  label(ctx, title, cx, cy + r * 0.36, 10.5, "rgba(247,243,232,0.85)");
  label(ctx, valueText, cx, cy + r * 0.66, 17, color);
}

function artificialHorizon(ctx, cx, cy, r, pitch, roll) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-roll);
  const shift = pitch * r * 1.5;
  ctx.fillStyle = "#3d8fc4";
  ctx.fillRect(-r * 1.6, -r * 1.6 + shift, r * 3.2, r * 1.6);
  ctx.fillStyle = "#8a613c";
  ctx.fillRect(-r * 1.6, shift, r * 3.2, r * 1.6);
  ctx.strokeStyle = "#f7f3e8";
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-r * 1.6, shift);
  ctx.lineTo(r * 1.6, shift);
  ctx.stroke();
  ctx.lineWidth = 1.4;
  for (const off of [-0.45, -0.22, 0.22, 0.45]) {
    ctx.beginPath();
    ctx.moveTo(-r * 0.34, shift + off * r);
    ctx.lineTo(r * 0.34, shift + off * r);
    ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = "rgba(127,227,212,0.65)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  // Fixed aircraft symbol.
  ctx.strokeStyle = AMBER;
  ctx.lineWidth = 3.4;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.62, cy);
  ctx.lineTo(cx - r * 0.2, cy);
  ctx.lineTo(cx - r * 0.2, cy + r * 0.16);
  ctx.moveTo(cx + r * 0.62, cy);
  ctx.lineTo(cx + r * 0.2, cy);
  ctx.lineTo(cx + r * 0.2, cy + r * 0.16);
  ctx.stroke();
  ctx.fillStyle = AMBER;
  ctx.beginPath();
  ctx.arc(cx, cy, 3.6, 0, Math.PI * 2);
  ctx.fill();
  label(ctx, "ATT", cx, cy + r + 13, 11.5, "rgba(247,243,232,0.85)");
}

function bar(ctx, x, y, w, title, frac, color, text) {
  label(ctx, title, x, y, 12, "rgba(247,243,232,0.9)", "left");
  label(ctx, text, x + w, y, 12.5, color, "right");
  ctx.fillStyle = "rgba(247,243,232,0.18)";
  ctx.beginPath();
  ctx.roundRect(x, y + 10, w, 9, 4.5);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x, y + 10, Math.max(6, w * clamp(frac, 0, 1)), 9, 4.5);
  ctx.fill();
}

export function drawInstruments(ctx, W, H, state) {
  const p = state.plane;
  const baseY = H - 96;
  // Left cluster: speed, horizon, altitude.
  panel(ctx, 16, H - 176, 352, 160, 0.58);
  gauge(ctx, 76, baseY, 52, "SPEED kt", String(Math.round(p.speed * 1.9)), p.speed / 210, TEAL, p.speed < 50);
  artificialHorizon(ctx, 192, baseY, 52, p.pitch, p.roll);
  gauge(ctx, 308, baseY, 52, "ALTITUDE ft", String(Math.max(0, Math.round(p.y * 3.1))), p.y / 900, AMBER, p.agl < 55);

  // Right cluster: throttle, fuel, hull, vertical speed.
  const rx = W - 252;
  panel(ctx, rx, H - 168, 236, 152, 0.58);
  bar(ctx, rx + 18, H - 146, 200, "THROTTLE", p.throttle, AMBER, `${Math.round(p.throttle * 100)}%`);
  bar(ctx, rx + 18, H - 108, 200, "FUEL", state.fuel / 100, state.fuel < 22 ? "#ff5a47" : TEAL, `${Math.round(state.fuel)}%`);
  bar(ctx, rx + 18, H - 70, 200, "HULL", state.hull / 100, state.hull < 35 ? "#ff5a47" : "#8fe388", `${Math.round(state.hull)}%`);
  const vs = Math.round(p.vy * 3.1);
  label(ctx, `V/S ${vs >= 0 ? "+" : ""}${vs} ft/s   GEAR ${p.gearDown ? "DOWN" : "UP"}`, rx + 118, H - 30, 13, p.gearDown ? "#8fe388" : "rgba(247,243,232,0.75)");
}

export function drawObjective(ctx, W, state) {
  const mission = MISSIONS[state.missionIndex];
  panel(ctx, 16, 14, 348, 92, 0.58);
  label(ctx, mission.name.toUpperCase(), 32, 36, 15, AMBER, "left");
  label(ctx, state.objectiveText, 32, 60, 16.5, INK, "left");
  label(ctx, state.progressText, 32, 84, 14, TEAL, "left");

  panel(ctx, W - 196, 14, 180, 92, 0.58);
  label(ctx, "SCORE", W - 180, 34, 12, "rgba(247,243,232,0.8)", "left");
  label(ctx, String(state.score).padStart(6, "0"), W - 32, 36, 21, AMBER, "right");
  label(ctx, "TIME", W - 180, 66, 12, "rgba(247,243,232,0.8)", "left");
  label(ctx, formatClock(state.timeLeft), W - 32, 68, 20, state.timeLeft < 25 ? "#ff5a47" : TEAL, "right");
  label(ctx, `PARCELS ${state.parcelsLeft}`, W - 106, 90, 12.5, "rgba(247,243,232,0.85)");
}

export function drawWarnings(ctx, W, H, state, time) {
  const msgs = [];
  if (state.plane.speed < 50 && state.mode === "flying") msgs.push("STALL — NOSE DOWN, ADD POWER");
  if (state.plane.agl < 48 && state.mode === "flying" && !state.onRunway) msgs.push("TERRAIN — PULL UP");
  if (state.fuel <= 0.5) msgs.push("FUEL EMPTY — GLIDE TO THE RUNWAY");
  else if (state.fuel < 18) msgs.push("LOW FUEL");
  if (!msgs.length) return;
  if (Math.sin(time * 7) < -0.55) return;
  const text = msgs[0];
  ctx.font = `800 19px "Segoe UI", system-ui, sans-serif`;
  const w = ctx.measureText(text).width + 44;
  ctx.fillStyle = "rgba(120,18,10,0.78)";
  ctx.strokeStyle = "#ffb35c";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(W / 2 - w / 2, 104, w, 40, 10);
  ctx.fill();
  ctx.stroke();
  label(ctx, text, W / 2, 125, 19, "#ffe9d2");
}

export function drawToast(ctx, W, H, state) {
  if (!state.toast || state.toastUntil < state.elapsed) return;
  const remain = state.toastUntil - state.elapsed;
  ctx.globalAlpha = clamp(remain, 0, 1);
  ctx.font = `800 30px "Segoe UI", system-ui, sans-serif`;
  const w = ctx.measureText(state.toast).width + 56;
  panel(ctx, W / 2 - w / 2, H * 0.24, w, 54, 0.66);
  label(ctx, state.toast, W / 2, H * 0.24 + 28, 30, AMBER);
  ctx.globalAlpha = 1;
}

export function drawControlsHint(ctx, W, H) {
  const text = "Mouse / Arrows steer · Shift/Ctrl throttle · Space drop parcel · G gear · C camera · P pause · M sound";
  ctx.font = `600 13.5px "Segoe UI", system-ui, sans-serif`;
  const w = ctx.measureText(text).width + 36;
  panel(ctx, W / 2 - w / 2, H - 42, w, 30, 0.5);
  label(ctx, text, W / 2, H - 26, 13.5, "rgba(247,243,232,0.92)");
}

export function missionCardRects(W, H) {
  const cardW = Math.min(330, W * 0.28);
  const gap = 18;
  const total = cardW * 3 + gap * 2;
  const startX = W / 2 - total / 2;
  const y = H * 0.615;
  return MISSIONS.map((_, i) => ({ x: startX + i * (cardW + gap), y, w: cardW, h: 118 }));
}

export function drawTitle(ctx, W, H, state, time) {
  // Soft vignette so the scenic flight stays visible behind the title.
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, "rgba(8,20,36,0.42)");
  grad.addColorStop(0.45, "rgba(8,20,36,0.05)");
  grad.addColorStop(1, "rgba(8,20,36,0.5)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  label(ctx, "SKY COURIER", W / 2, H * 0.13, Math.min(74, W * 0.062), INK);
  label(ctx, "E M B E R   I S L E S", W / 2, H * 0.13 + 52, 25, AMBER);
  label(ctx, "Thread the sky rings · drop parcels to the villages · land at sunset", W / 2, H * 0.13 + 88, 17, "rgba(247,243,232,0.94)");

  const rects = missionCardRects(W, H);
  rects.forEach((r, i) => {
    const m = MISSIONS[i];
    const selected = i === state.missionIndex;
    ctx.fillStyle = selected ? "rgba(20,84,94,0.88)" : "rgba(10,24,38,0.72)";
    ctx.strokeStyle = selected ? AMBER : "rgba(127,227,212,0.45)";
    ctx.lineWidth = selected ? 3 : 1.6;
    ctx.beginPath();
    ctx.roundRect(r.x, r.y, r.w, r.h, 16);
    ctx.fill();
    ctx.stroke();
    label(ctx, m.name, r.x + r.w / 2, r.y + 28, 19, selected ? AMBER : INK);
    wrapText(ctx, m.brief, r.x + r.w / 2, r.y + 56, r.w - 34, 20, 14.5, "rgba(247,243,232,0.92)");
    label(ctx, selected ? "▶  PRESS ENTER / CLICK TO FLY" : `Press ${i + 1} to select`, r.x + r.w / 2, r.y + r.h - 20, 13, selected ? TEAL : "rgba(247,243,232,0.65)");
  });

  if (Math.sin(time * 3.2) > -0.4) {
    label(ctx, "Mouse or arrow keys steer · Shift / Ctrl throttle · Space drops a parcel", W / 2, H * 0.9, 16, INK);
  }
}

function wrapText(ctx, text, cx, y, maxWidth, lineHeight, size, color) {
  ctx.font = `600 ${size}px "Segoe UI", system-ui, sans-serif`;
  const words = text.split(" ");
  let line = "";
  let yy = y;
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      label(ctx, line, cx, yy, size, color);
      line = word;
      yy += lineHeight;
    } else line = trial;
  }
  if (line) label(ctx, line, cx, yy, size, color);
}

export function drawPause(ctx, W, H) {
  ctx.fillStyle = "rgba(6,16,28,0.55)";
  ctx.fillRect(0, 0, W, H);
  panel(ctx, W / 2 - 240, H / 2 - 130, 480, 260, 0.85);
  label(ctx, "PAUSED", W / 2, H / 2 - 82, 40, AMBER);
  const lines = [
    "Mouse / ← → ↑ ↓ — steer the plane",
    "Shift / Ctrl — throttle up / down",
    "Space — drop parcel      G — landing gear",
    "C — camera      M — sound      R — restart",
    "",
    "Press P or Enter to keep flying",
  ];
  lines.forEach((line, i) => label(ctx, line, W / 2, H / 2 - 34 + i * 27, 16.5, INK));
}

export function drawDebrief(ctx, W, H, state) {
  const won = state.mode === "won";
  ctx.fillStyle = won ? "rgba(8,28,30,0.38)" : "rgba(40,10,10,0.5)";
  ctx.fillRect(0, 0, W, H);
  const w = 560;
  const h = 364;
  const x = W / 2 - w / 2;
  const y = H / 2 - h / 2 - 30;
  panel(ctx, x, y, w, h, 0.88);
  label(ctx, won ? "✦ SORTIE COMPLETE ✦" : "SORTIE LOST", W / 2, y + 52, 38, won ? AMBER : "#ff8a75");
  label(ctx, state.debriefText, W / 2, y + 94, 17.5, INK);

  const rows = [
    ["Mission", MISSIONS[state.missionIndex].name],
    ["Score", String(state.score)],
    ["Rings threaded", `${state.ringsDone} / ${state.rings.length}`],
    ["Parcels delivered", `${state.delivered} / ${state.targets.length || "—"}`],
    ["Hull remaining", `${Math.round(state.hull)}%`],
    ["Time remaining", formatClock(state.timeLeft)],
    ["Best score", String(state.bestScore)],
  ];
  rows.forEach(([k, v], i) => {
    label(ctx, k, x + 70, y + 134 + i * 25, 15.5, "rgba(247,243,232,0.8)", "left");
    label(ctx, v, x + w - 70, y + 134 + i * 25, 16, TEAL, "right");
  });
  const next = won && state.missionIndex < MISSIONS.length - 1
    ? "Enter — next sortie      R — fly it again      Esc — title"
    : won
      ? "🏆 Campaign complete!  Enter — title      R — fly again"
      : "Enter / R — try again      Esc — title";
  label(ctx, next, W / 2, y + h - 24, 15.5, AMBER);
}
