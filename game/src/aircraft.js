// The courier plane, drawn as layered vector shapes from a chase camera:
// twin props, cream-and-teal livery, lit nav lights and a sun emblem tail.

function wingPanel(ctx, side, bank) {
  // One main wing with aileron lines and an orange tip.
  const lift = side * bank * 26;
  const grad = ctx.createLinearGradient(0, -30, 0, 40);
  grad.addColorStop(0, "#f4ead2");
  grad.addColorStop(0.55, "#e3d3ae");
  grad.addColorStop(1, "#b8a67f");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(side * 26, -34);
  ctx.lineTo(side * 238, -8 + lift);
  ctx.quadraticCurveTo(side * 258, -2 + lift, side * 252, 12 + lift);
  ctx.lineTo(side * 210, 30 + lift * 0.8);
  ctx.lineTo(side * 30, 34);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(70,58,38,0.45)";
  ctx.lineWidth = 2;
  ctx.stroke();

  // Orange wingtip band.
  ctx.fillStyle = "#e86a2c";
  ctx.beginPath();
  ctx.moveTo(side * 206, -14 + lift);
  ctx.lineTo(side * 238, -8 + lift);
  ctx.quadraticCurveTo(side * 258, -2 + lift, side * 252, 12 + lift);
  ctx.lineTo(side * 210, 30 + lift * 0.8);
  ctx.lineTo(side * 198, 26 + lift * 0.8);
  ctx.closePath();
  ctx.fill();

  // Aileron hinge line and panel ribs.
  ctx.strokeStyle = "rgba(90,74,48,0.5)";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(side * 70, 22);
  ctx.lineTo(side * 205, 24 + lift * 0.8);
  ctx.stroke();
  for (let i = 1; i <= 4; i++) {
    const x = side * (60 + i * 38);
    ctx.beginPath();
    ctx.moveTo(x, -26 + i * 3 + lift * (i / 5));
    ctx.lineTo(x, 26 + lift * (i / 5));
    ctx.stroke();
  }
}

function propeller(ctx, x, y, radius, time, throttle) {
  // Blurred prop disc with two sweeping blade ghosts.
  const grad = ctx.createRadialGradient(x, y, 4, x, y, radius);
  grad.addColorStop(0, "rgba(40,36,30,0.10)");
  grad.addColorStop(0.8, "rgba(40,36,30,0.20)");
  grad.addColorStop(1, "rgba(40,36,30,0.34)");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(x, y, radius * 0.34, radius, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(30,28,26,0.55)";
  ctx.lineWidth = 5;
  const spin = time * (14 + throttle * 30);
  for (let i = 0; i < 2; i++) {
    const a = spin + i * Math.PI;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.sin(a) * radius * 0.3, y + Math.cos(a) * radius * 0.96);
    ctx.stroke();
  }
  // Spinner hub.
  ctx.fillStyle = "#c8501f";
  ctx.beginPath();
  ctx.ellipse(x, y, 9, 13, 0, 0, Math.PI * 2);
  ctx.fill();
}

function engineNacelle(ctx, side, bank) {
  const x = side * 118;
  const y = 2 + side * bank * 13;
  const grad = ctx.createLinearGradient(x - 22, y, x + 22, y);
  grad.addColorStop(0, "#14555e");
  grad.addColorStop(0.5, "#1d7a84");
  grad.addColorStop(1, "#0e3f47");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(x - 20, y - 46);
  ctx.quadraticCurveTo(x, y - 58, x + 20, y - 46);
  ctx.lineTo(x + 17, y + 42);
  ctx.quadraticCurveTo(x, y + 54, x - 17, y + 42);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#e86a2c";
  ctx.fillRect(x - 18, y + 22, 36, 9);
}

export function drawAircraft(ctx, cx, cy, scale, state, time) {
  const { roll, pitch, throttle, gearDown } = state.plane;
  ctx.save();
  ctx.translate(cx, cy + Math.sin(time * 2.1) * 2.5 - pitch * 26);
  ctx.rotate(roll * 0.82);
  ctx.scale(scale, scale * (1 - Math.abs(pitch) * 0.12));

  // Tailplane first (nearest the camera, drawn under the fin).
  for (const side of [-1, 1]) {
    ctx.fillStyle = "#e9dcbc";
    ctx.beginPath();
    ctx.moveTo(side * 12, 96);
    ctx.lineTo(side * 104, 82 + side * roll * 10);
    ctx.lineTo(side * 108, 98 + side * roll * 10);
    ctx.lineTo(side * 14, 116);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "rgba(70,58,38,0.4)";
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = "#e86a2c";
    ctx.beginPath();
    ctx.moveTo(side * 84, 86 + side * roll * 10);
    ctx.lineTo(side * 104, 82 + side * roll * 10);
    ctx.lineTo(side * 108, 98 + side * roll * 10);
    ctx.lineTo(side * 86, 100 + side * roll * 10);
    ctx.closePath();
    ctx.fill();
  }

  // Main wings and engines.
  wingPanel(ctx, -1, roll);
  wingPanel(ctx, 1, roll);
  engineNacelle(ctx, -1, roll);
  engineNacelle(ctx, 1, roll);
  propeller(ctx, -118, -50 - roll * 13, 62, time, throttle);
  propeller(ctx, 118, -50 + roll * 13, 62, time + 0.7, throttle);

  // Fuselage: teal spine over a cream belly, tapering to the tail.
  const body = ctx.createLinearGradient(-44, 0, 44, 0);
  body.addColorStop(0, "#0e454e");
  body.addColorStop(0.32, "#1d7a84");
  body.addColorStop(0.5, "#37a3ad");
  body.addColorStop(0.68, "#1d7a84");
  body.addColorStop(1, "#0c3a42");
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(0, -118);
  ctx.quadraticCurveTo(40, -104, 44, -40);
  ctx.quadraticCurveTo(46, 40, 26, 104);
  ctx.quadraticCurveTo(12, 128, 0, 130);
  ctx.quadraticCurveTo(-12, 128, -26, 104);
  ctx.quadraticCurveTo(-46, 40, -44, -40);
  ctx.quadraticCurveTo(-40, -104, 0, -118);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(8,40,46,0.55)";
  ctx.lineWidth = 2;
  ctx.stroke();

  // Cream cheatline and cargo door outline.
  ctx.fillStyle = "#f4ead2";
  ctx.beginPath();
  ctx.moveTo(-43, 6);
  ctx.quadraticCurveTo(0, 20, 43, 6);
  ctx.lineTo(38, 34);
  ctx.quadraticCurveTo(0, 46, -38, 34);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(20,70,78,0.6)";
  ctx.lineWidth = 1.8;
  ctx.strokeRect(-24, 48, 48, 44);

  // Cockpit glass with a sky reflection streak.
  const glass = ctx.createLinearGradient(-26, -104, 26, -58);
  glass.addColorStop(0, "#bfe6f2");
  glass.addColorStop(0.45, "#4d93b8");
  glass.addColorStop(1, "#1d4e6e");
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.moveTo(0, -112);
  ctx.quadraticCurveTo(28, -102, 30, -74);
  ctx.quadraticCurveTo(28, -54, 0, -52);
  ctx.quadraticCurveTo(-28, -54, -30, -74);
  ctx.quadraticCurveTo(-28, -102, 0, -112);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.55)";
  ctx.beginPath();
  ctx.moveTo(-16, -104);
  ctx.lineTo(-4, -106);
  ctx.lineTo(-12, -66);
  ctx.lineTo(-20, -68);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(10,44,56,0.7)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -112);
  ctx.lineTo(0, -52);
  ctx.stroke();

  // Cabin windows.
  ctx.fillStyle = "#cfeaf4";
  for (let i = 0; i < 3; i++) {
    const y = -38 + i * 17;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(side * 33, y, 6.5, 5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Vertical fin with the ember-sun emblem.
  const fin = ctx.createLinearGradient(0, 30, 0, 128);
  fin.addColorStop(0, "#e86a2c");
  fin.addColorStop(1, "#c8501f");
  ctx.fillStyle = fin;
  ctx.beginPath();
  ctx.moveTo(-7, 128);
  ctx.quadraticCurveTo(-9, 74, -3, 40);
  ctx.quadraticCurveTo(0, 26, 6, 34);
  ctx.quadraticCurveTo(13, 72, 9, 128);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#ffd9a0";
  ctx.beginPath();
  ctx.arc(1, 66, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#ffd9a0";
  ctx.lineWidth = 2.4;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.4;
    ctx.beginPath();
    ctx.moveTo(1 + Math.cos(a) * 12, 66 + Math.sin(a) * 12);
    ctx.lineTo(1 + Math.cos(a) * 17, 66 + Math.sin(a) * 17);
    ctx.stroke();
  }

  // Landing gear.
  if (gearDown) {
    ctx.strokeStyle = "#2b2f36";
    ctx.lineWidth = 6;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * 30, 34);
      ctx.lineTo(side * 44, 86);
      ctx.stroke();
      ctx.fillStyle = "#1c1f24";
      ctx.beginPath();
      ctx.ellipse(side * 46, 96, 11, 16, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#9aa4ae";
      ctx.beginPath();
      ctx.arc(side * 46, 96, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Navigation lights: red port, green starboard, white strobe on the tail.
  const blink = Math.sin(time * 5.2) > 0.55;
  const lights = [
    { x: -252, y: 4 - roll * 26, color: "#ff4b3e", glow: true },
    { x: 252, y: 4 + roll * 26, color: "#37e08b", glow: true },
    { x: 1, y: 128, color: "#ffffff", glow: blink },
  ];
  for (const light of lights) {
    if (light.glow) {
      const halo = ctx.createRadialGradient(light.x, light.y, 1, light.x, light.y, 20);
      halo.addColorStop(0, light.color);
      halo.addColorStop(1, "rgba(255,255,255,0)");
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(light.x, light.y, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    ctx.fillStyle = light.color;
    ctx.beginPath();
    ctx.arc(light.x, light.y, 4.6, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

// A parcel under a little striped parachute.
export function drawParcel(ctx, x, y, size, sway) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(sway);
  ctx.fillStyle = "#e86a2c";
  ctx.beginPath();
  ctx.arc(0, 0, size, Math.PI, 0);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#f4ead2";
  ctx.beginPath();
  ctx.moveTo(-size * 0.36, -size * 0.93);
  ctx.lineTo(size * 0.36, -size * 0.93);
  ctx.lineTo(size * 0.3, 0);
  ctx.lineTo(-size * 0.3, 0);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(40,34,26,0.8)";
  ctx.lineWidth = Math.max(1, size * 0.06);
  for (const sx of [-0.92, -0.34, 0.34, 0.92]) {
    ctx.beginPath();
    ctx.moveTo(sx * size, -size * 0.18);
    ctx.lineTo(0, size * 0.95);
    ctx.stroke();
  }
  ctx.fillStyle = "#b07a45";
  ctx.fillRect(-size * 0.42, size * 0.95, size * 0.84, size * 0.72);
  ctx.strokeStyle = "#7c5327";
  ctx.strokeRect(-size * 0.42, size * 0.95, size * 0.84, size * 0.72);
  ctx.beginPath();
  ctx.moveTo(0, size * 0.95);
  ctx.lineTo(0, size * 1.67);
  ctx.stroke();
  ctx.restore();
}
