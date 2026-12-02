```html
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Pelican Coastal Cruise</title>
<style>
  html, body {
    margin: 0;
    width: 100%;
    height: 100%;
    overflow: hidden;
    background: #10191c;
  }
  body {
    display: grid;
    place-items: center;
  }
  canvas {
    display: block;
    width: 1280px;
    height: 720px;
    max-width: 100vw;
    max-height: 100vh;
    background: #bfe7ef;
  }
</style>
</head>
<body>
<canvas id="scene" width="1280" height="720" aria-label="A pelican riding a bicycle beside the sea, followed by a front view along an S-shaped path"></canvas>
<script>
(() => {
  "use strict";

  const canvas = document.getElementById("scene");
  const ctx = canvas.getContext("2d", { alpha: false });
  const W = 1280;
  const H = 720;
  const TAU = Math.PI * 2;
  const DURATION = 10;

  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const mod = (n, m) => ((n % m) + m) % m;

  function line(x1, y1, x2, y2, color, width = 1) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }

  function dot(x, y, r, color) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fillStyle = color;
    ctx.fill();
  }

  function poly(points, fill, stroke = null, width = 1) {
    ctx.beginPath();
    ctx.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i++) {
      ctx.lineTo(points[i][0], points[i][1]);
    }
    ctx.closePath();
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = width;
      ctx.stroke();
    }
  }

  function solveKnee(hip, foot, upper, lower, bend) {
    const dx = foot.x - hip.x;
    const dy = foot.y - hip.y;
    const rawD = Math.hypot(dx, dy);
    const d = clamp(rawD, Math.abs(upper - lower) + 0.01, upper + lower - 0.01);
    const ux = dx / rawD;
    const uy = dy / rawD;
    const along = (upper * upper - lower * lower + d * d) / (2 * d);
    const height = Math.sqrt(Math.max(0, upper * upper - along * along));
    return {
      x: hip.x + ux * along + (-uy) * height * bend,
      y: hip.y + uy * along + (ux) * height * bend
    };
  }

  function drawCloud(x, y, s, alpha = 0.8) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.ellipse(0, 10, 74, 23, 0, 0, TAU);
    ctx.ellipse(-38, 0, 35, 27, 0, 0, TAU);
    ctx.ellipse(2, -12, 45, 36, 0, 0, TAU);
    ctx.ellipse(43, 2, 35, 28, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  function drawTree(x, base, s, variant = 0) {
    ctx.save();
    ctx.translate(x, base);
    ctx.scale(s, s);

    ctx.beginPath();
    ctx.moveTo(-8, 0);
    ctx.bezierCurveTo(-5, -45, 7, -82, 2, -123);
    ctx.strokeStyle = "#70543a";
    ctx.lineWidth = 13;
    ctx.stroke();
    line(0, -35, -22, -70, "#866346", 5);
    line(1, -61, 25, -94, "#866346", 5);

    const palettes = [
      ["#286c58", "#3b8964", "#58a66f", "#77b97b"],
      ["#315f55", "#3f8061", "#629c68", "#8aba77"],
      ["#28716a", "#338d78", "#55aa80", "#83c68c"]
    ];
    const p = palettes[variant % palettes.length];
    const blobs = [
      [-37, -119, 39, p[0]], [-4, -144, 48, p[1]],
      [35, -125, 43, p[1]], [13, -101, 43, p[2]],
      [-30, -88, 34, p[2]], [38, -85, 29, p[3]],
      [-4, -164, 28, p[3]]
    ];
    for (const b of blobs) {
      dot(b[0], b[1], b[2], b[3]);
    }
    ctx.globalAlpha = 0.24;
    dot(-16, -157, 17, "#d2e8a0");
    ctx.restore();
  }

  function drawSideBackground(travel, t) {
    let g = ctx.createLinearGradient(0, 0, 0, 500);
    g.addColorStop(0, "#75c9e5");
    g.addColorStop(0.56, "#c7e8e8");
    g.addColorStop(1, "#f8e7bd");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, 500);

    const sun = ctx.createRadialGradient(1045, 112, 10, 1045, 112, 118);
    sun.addColorStop(0, "rgba(255,252,214,1)");
    sun.addColorStop(0.24, "rgba(255,241,174,.95)");
    sun.addColorStop(1, "rgba(255,236,170,0)");
    ctx.fillStyle = sun;
    ctx.fillRect(915, 0, 260, 245);
    dot(1045, 112, 39, "#fff7cf");

    drawCloud(mod(180 - travel * 0.035, 1550) - 100, 105, 0.82, 0.74);
    drawCloud(mod(730 - travel * 0.025, 1650) - 100, 172, 0.57, 0.64);
    drawCloud(mod(1160 - travel * 0.04, 1750) - 100, 72, 0.46, 0.62);

    ctx.save();
    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = "#568da0";
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const bx = mod(270 + i * 410 - travel * 0.02, 1500) - 80;
      const by = 115 + (i % 2) * 46;
      ctx.beginPath();
      ctx.moveTo(bx - 11, by + 4);
      ctx.quadraticCurveTo(bx - 5, by - 4, bx, by + 3);
      ctx.quadraticCurveTo(bx + 6, by - 5, bx + 13, by + 3);
      ctx.stroke();
    }
    ctx.restore();

    const sea = ctx.createLinearGradient(0, 292, 0, 422);
    sea.addColorStop(0, "#4f9fae");
    sea.addColorStop(1, "#167f98");
    ctx.fillStyle = sea;
    ctx.fillRect(0, 292, W, 132);
    line(0, 292, W, 292, "rgba(238,252,239,.75)", 3);

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 294, W, 128);
    ctx.clip();
    for (let row = 0; row < 7; row++) {
      const y = 310 + row * 16;
      for (let i = 0; i < 13; i++) {
        const x = mod(i * 127 + row * 43 - travel * (0.08 + row * 0.012), 1660) - 100;
        const len = 28 + (i * 17 + row * 11) % 58;
        line(x, y, x + len, y, `rgba(220,250,239,${0.18 + row * 0.025})`, 2);
      }
    }
    ctx.restore();

    ctx.fillStyle = "#d9c787";
    ctx.beginPath();
    ctx.moveTo(0, 403);
    ctx.quadraticCurveTo(170, 385, 340, 414);
    ctx.quadraticCurveTo(610, 378, 835, 414);
    ctx.quadraticCurveTo(1070, 386, 1280, 407);
    ctx.lineTo(1280, 492);
    ctx.lineTo(0, 492);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#a8ba72";
    ctx.fillRect(0, 444, W, 53);
    for (let i = 0; i < 30; i++) {
      const x = mod(i * 83 - travel * 0.32, 1520) - 60;
      const h = 8 + (i * 13) % 18;
      line(x, 474, x - 6, 474 - h, "#678d55", 3);
      line(x, 474, x + 8, 474 - h * 0.75, "#789e5c", 2);
    }

    for (let i = 0; i < 7; i++) {
      const x = mod(i * 407 + 110 - travel * 0.42, 2850) - 280;
      drawTree(x, 467, 0.61 + (i % 3) * 0.08, i);
    }

    const road = ctx.createLinearGradient(0, 490, 0, 720);
    road.addColorStop(0, "#a8aaa1");
    road.addColorStop(0.16, "#929b96");
    road.addColorStop(1, "#6f7d7a");
    ctx.fillStyle = road;
    ctx.fillRect(0, 490, W, 230);
    ctx.fillStyle = "#d5d2b8";
    ctx.fillRect(0, 490, W, 8);
    ctx.fillStyle = "rgba(44,61,59,.22)";
    ctx.fillRect(0, 501, W, 5);

    for (let i = 0; i < 14; i++) {
      const x = mod(i * 173 - travel, 2420) - 180;
      line(x, 624, x + 78, 624, "rgba(229,231,203,.46)", 5);
    }

    for (let i = 0; i < 35; i++) {
      const x = mod(i * 97 - travel * 1.02, 1520) - 80;
      const y = 520 + (i * 37) % 183;
      line(x, y, x + 4 + (i % 4), y, "rgba(46,61,58,.22)", 2);
    }

    ctx.fillStyle = "rgba(255,255,238,.16)";
    ctx.fillRect(0, 508, W, 2);
  }

  function drawSideWheel(x, y, r, spin) {
    ctx.save();
    ctx.translate(x, y);

    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.strokeStyle = "#222d30";
    ctx.lineWidth = 11;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, r - 7, 0, TAU);
    ctx.strokeStyle = "#d7e0dc";
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, r - 12, 0, TAU);
    ctx.strokeStyle = "#71878a";
    ctx.lineWidth = 2;
    ctx.stroke();

    for (let i = 0; i < 20; i++) {
      const a = spin + i * TAU / 20;
      const ex = Math.cos(a) * (r - 12);
      const ey = Math.sin(a) * (r - 12);
      line(0, 0, ex, ey, i % 2 ? "rgba(56,76,79,.72)" : "rgba(100,122,124,.76)", 1.4);
    }

    ctx.beginPath();
    ctx.arc(0, 0, r - 8, spin, spin + 0.72);
    ctx.strokeStyle = "rgba(255,255,239,.9)";
    ctx.lineWidth = 3;
    ctx.stroke();

    for (let i = 0; i < 28; i++) {
      const a = spin + i * TAU / 28;
      const c = Math.cos(a);
      const s = Math.sin(a);
      line(c * (r - 3), s * (r - 3), c * (r + 3), s * (r + 3),
        i % 3 === 0 ? "#10191b" : "#3b4849", 2);
    }

    dot(Math.cos(spin) * (r - 10), Math.sin(spin) * (r - 10), 3.2, "#f4d77c");
    dot(0, 0, 11, "#34474a");
    dot(0, 0, 6, "#d6deda");
    dot(0, 0, 2.5, "#506265");
    ctx.restore();
  }

  function tube(a, b, color = "#e9604d", width = 8) {
    line(a.x, a.y, b.x, b.y, "#713f37", width + 4);
    line(a.x, a.y, b.x, b.y, color, width);
    line(a.x - 1, a.y - 1, b.x - 1, b.y - 1, "rgba(255,181,142,.55)", Math.max(2, width - 5));
  }

  function drawSideFrame(travel) {
    const rear = { x: 420, y: 430 };
    const front = { x: 790, y: 430 };
    const crank = { x: 575, y: 430 };
    const seat = { x: 520, y: 320 };
    const headTop = { x: 718, y: 320 };
    const headBottom = { x: 733, y: 351 };

    ctx.save();
    ctx.setLineDash([6, 5]);
    ctx.lineDashOffset = -travel * 0.18;
    line(rear.x, rear.y - 13, crank.x, crank.y - 28, "#313d3e", 4);
    line(rear.x, rear.y + 13, crank.x, crank.y + 28, "#313d3e", 4);
    ctx.restore();

    tube(rear, crank, "#d94f43", 7);
    tube(rear, seat, "#e9604d", 7);
    tube(seat, crank, "#ed6953", 9);
    tube(seat, headTop, "#f06b54", 9);
    tube(crank, headBottom, "#e95e4c", 10);
    tube(headTop, headBottom, "#d94b41", 11);

    line(headBottom.x, headBottom.y, front.x, front.y, "#683d36", 12);
    line(headBottom.x, headBottom.y, front.x, front.y, "#d8ddd7", 7);
    line(headTop.x + 6, headTop.y + 5, front.x + 4, front.y, "#7c3d35", 6);
    line(headTop.x + 6, headTop.y + 5, front.x + 4, front.y, "#e87458", 3);

    line(seat.x, seat.y + 3, seat.x - 5, seat.y - 24, "#455457", 8);
    ctx.beginPath();
    ctx.moveTo(485, 296);
    ctx.quadraticCurveTo(520, 286, 556, 298);
    ctx.quadraticCurveTo(552, 311, 521, 309);
    ctx.lineTo(490, 308);
    ctx.closePath();
    ctx.fillStyle = "#303b3d";
    ctx.fill();
    line(493, 298, 545, 298, "#687476", 3);

    line(headTop.x, headTop.y + 4, 731, 282, "#536366", 8);
    line(731, 282, 759, 288, "#b8c5c3", 7);
    ctx.beginPath();
    ctx.moveTo(748, 284);
    ctx.bezierCurveTo(763, 275, 778, 282, 774, 295);
    ctx.strokeStyle = "#303a3c";
    ctx.lineWidth = 8;
    ctx.stroke();
    line(763, 282, 776, 293, "#171f21", 10);
    line(724, 319, 712, 300, "#4c5c5f", 3);
    line(713, 301, 724, 292, "#4c5c5f", 3);

    ctx.beginPath();
    ctx.arc(crank.x, crank.y, 30, 0, TAU);
    ctx.fillStyle = "#354649";
    ctx.fill();
    ctx.strokeStyle = "#c4d0cb";
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(crank.x, crank.y, 21, 0, TAU);
    ctx.strokeStyle = "#718588";
    ctx.lineWidth = 3;
    ctx.stroke();
    for (let i = 0; i < 8; i++) {
      const a = i * TAU / 8;
      line(crank.x + Math.cos(a) * 9, crank.y + Math.sin(a) * 9,
        crank.x + Math.cos(a) * 21, crank.y + Math.sin(a) * 21, "#aab8b4", 3);
    }
    dot(rear.x, rear.y, 12, "#405255");
    dot(rear.x, rear.y, 5, "#d4ddda");
    dot(crank.x, crank.y, 7, "#d7dfdb");
  }

  function drawSideLeg(hip, phase, near) {
    const crank = { x: 575, y: 430 };
    const pedal = {
      x: crank.x + Math.cos(phase) * 52,
      y: crank.y + Math.sin(phase) * 52
    };
    const ankle = { x: pedal.x - 7, y: pedal.y - 12 };
    const knee = solveKnee(hip, ankle, 96, 106, 1);

    line(crank.x, crank.y, pedal.x, pedal.y, "#364649", 7);
    line(crank.x, crank.y, pedal.x, pedal.y, "#b9c6c3", 3);
    line(pedal.x - 20, pedal.y + 5, pedal.x + 20, pedal.y + 5, "#202a2c", 7);
    line(pedal.x - 16, pedal.y + 3, pedal.x + 17, pedal.y + 3, "#879795", 2);

    const upperColor = near ? "#f5f3e9" : "#cdd7d4";
    const lowerColor = near ? "#e99a45" : "#bd7739";
    line(hip.x, hip.y, knee.x, knee.y, near ? "#b8c4c1" : "#9eacab", 25);
    line(hip.x, hip.y, knee.x, knee.y, upperColor, 19);
    dot(knee.x, knee.y, 11, lowerColor);
    line(knee.x, knee.y, ankle.x, ankle.y, "#9b622f", 14);
    line(knee.x, knee.y, ankle.x, ankle.y, lowerColor, 9);
    line(knee.x + 2, knee.y, ankle.x + 2, ankle.y, "rgba(255,207,122,.5)", 2);

    ctx.save();
    ctx.translate(pedal.x, pedal.y);
    ctx.rotate(-0.055 * Math.cos(phase));
    ctx.beginPath();
    ctx.moveTo(-16, -12);
    ctx.quadraticCurveTo(-7, -8, 1, -7);
    ctx.lineTo(21, -2);
    ctx.quadraticCurveTo(24, 1, 17, 3);
    ctx.lineTo(3, 2);
    ctx.lineTo(-6, 5);
    ctx.lineTo(-18, 2);
    ctx.closePath();
    ctx.fillStyle = lowerColor;
    ctx.fill();
    ctx.strokeStyle = "#975d2d";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    line(1, -6, 15, 1, "#a76630", 1.4);
    line(-6, -5, 4, 2, "#a76630", 1.3);
    ctx.restore();
  }

  function drawSidePelican(theta, sway, bob) {
    ctx.save();
    ctx.translate(sway, bob);
    ctx.translate(540, 300);
    ctx.rotate(0.022 * Math.sin(theta));
    ctx.translate(-540, -300);

    poly([[474, 238], [413, 217], [438, 252], [405, 255], [467, 281]], "#d6ddd7", "#aebcb8", 2);
    poly([[468, 245], [427, 236], [457, 262]], "#f4f3e9");

    ctx.beginPath();
    ctx.moveTo(584, 254);
    ctx.bezierCurveTo(627, 221, 594, 165, 638, 132);
    ctx.strokeStyle = "#b7c4c1";
    ctx.lineWidth = 63;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(584, 254);
    ctx.bezierCurveTo(627, 221, 594, 165, 638, 132);
    ctx.strokeStyle = "#f5f4eb";
    ctx.lineWidth = 56;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(603, 230);
    ctx.bezierCurveTo(627, 195, 616, 164, 645, 144);
    ctx.strokeStyle = "rgba(255,255,255,.8)";
    ctx.lineWidth = 14;
    ctx.stroke();

    const bodyGradient = ctx.createLinearGradient(465, 160, 615, 350);
    bodyGradient.addColorStop(0, "#ffffff");
    bodyGradient.addColorStop(0.48, "#f4f4ec");
    bodyGradient.addColorStop(1, "#cbd7d4");
    ctx.beginPath();
    ctx.ellipse(541, 248, 91, 107, -0.2, 0, TAU);
    ctx.fillStyle = bodyGradient;
    ctx.fill();
    ctx.strokeStyle = "#b3c1be";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(565, 283, 60, 63, -0.25, 0, Math.PI);
    ctx.fillStyle = "rgba(255,255,255,.34)";
    ctx.fill();

    ctx.save();
    ctx.globalAlpha = 0.42;
    ctx.strokeStyle = "#9caca8";
    ctx.lineWidth = 2;
    for (let i = 0; i < 7; i++) {
      const x = 487 + i * 16;
      const y = 271 + Math.sin(i * 0.9) * 15;
      ctx.beginPath();
      ctx.arc(x, y, 11, 0.12 * Math.PI, 0.82 * Math.PI);
      ctx.stroke();
    }
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.arc(510 + i * 18, 307 + i * 4, 9, 0.1 * Math.PI, 0.8 * Math.PI);
      ctx.stroke();
    }
    ctx.restore();

    dot(653, 123, 47, "#f8f7ef");
    ctx.beginPath();
    ctx.arc(653, 123, 47, 0, TAU);
    ctx.strokeStyle = "#b8c5c1";
    ctx.lineWidth = 2;
    ctx.stroke();

    poly([[622, 91], [612, 69], [632, 84]], "#eef0e8");
    poly([[635, 84], [635, 61], [647, 85]], "#f8f7ef");
    poly([[648, 86], [659, 67], [660, 94]], "#e4e9e3");

    const pouch = ctx.createLinearGradient(690, 140, 810, 207);
    pouch.addColorStop(0, "#f6b856");
    pouch.addColorStop(0.5, "#ed9e4c");
    pouch.addColorStop(1, "#d87c42");
    ctx.beginPath();
    ctx.moveTo(681, 137);
    ctx.bezierCurveTo(741, 148, 824, 156, 882, 149);
    ctx.bezierCurveTo(862, 190, 806, 211, 754, 195);
    ctx.bezierCurveTo(721, 185, 698, 163, 681, 137);
    ctx.closePath();
    ctx.fillStyle = pouch;
    ctx.fill();
    ctx.strokeStyle = "#b86f3c";
    ctx.lineWidth = 2;
    ctx.stroke();

    const bill = ctx.createLinearGradient(684, 119, 866, 156);
    bill.addColorStop(0, "#ffd477");
    bill.addColorStop(0.55, "#f7b653");
    bill.addColorStop(1, "#e89543");
    ctx.beginPath();
    ctx.moveTo(677, 118);
    ctx.quadraticCurveTo(781, 118, 884, 146);
    ctx.quadraticCurveTo(893, 151, 880, 155);
    ctx.lineTo(682, 145);
    ctx.closePath();
    ctx.fillStyle = bill;
    ctx.fill();
    ctx.strokeStyle = "#b9783c";
    ctx.lineWidth = 2;
    ctx.stroke();
    line(692, 140, 873, 151, "#b96f3b", 1.6);
    line(706, 127, 851, 145, "rgba(255,236,167,.7)", 3);
    dot(875, 149, 4, "#b66f39");

    ctx.beginPath();
    ctx.ellipse(669, 109, 14, 12, 0, 0, TAU);
    ctx.fillStyle = "#d5e5dc";
    ctx.fill();
    dot(671, 108, 7, "#8a683b");
    dot(672, 108, 4.5, "#152326");
    dot(674, 105, 1.8, "#ffffff");
    ctx.beginPath();
    ctx.arc(669, 106, 18, 3.55, 5.35);
    ctx.strokeStyle = "#879995";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(570, 214);
    ctx.bezierCurveTo(620, 218, 641, 269, 741, 287);
    ctx.strokeStyle = "#aebdba";
    ctx.lineWidth = 47;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(570, 214);
    ctx.bezierCurveTo(620, 218, 641, 269, 741, 287);
    ctx.strokeStyle = "#eef0e8";
    ctx.lineWidth = 40;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(581, 218);
    ctx.bezierCurveTo(628, 235, 650, 274, 726, 285);
    ctx.strokeStyle = "rgba(255,255,255,.8)";
    ctx.lineWidth = 10;
    ctx.stroke();

    ctx.save();
    ctx.strokeStyle = "#b1bfbb";
    ctx.lineWidth = 2;
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.moveTo(626 + i * 14, 246 + i * 6);
      ctx.quadraticCurveTo(641 + i * 13, 265 + i * 4, 652 + i * 13, 278 + i * 2);
      ctx.stroke();
    }
    ctx.restore();

    ctx.beginPath();
    ctx.moveTo(719, 278);
    ctx.quadraticCurveTo(741, 274, 755, 288);
    ctx.quadraticCurveTo(744, 303, 724, 297);
    ctx.closePath();
    ctx.fillStyle = "#e6eae4";
    ctx.fill();
    line(735, 283, 752, 291, "#a9b8b4", 2);
    line(729, 290, 747, 298, "#a9b8b4", 2);
    dot(752, 288, 7, "#d7dfd9");

    ctx.restore();
  }

  function drawSide(t) {
    const travel = 280 * t;
    const wheelSpin = travel / 100;
    const theta = 0.4 + TAU * 0.92 * t;
    const bob = 2.3 * Math.sin(theta * 2);
    const sway = 3.2 * Math.sin(theta);

    drawSideBackground(travel, t);

    ctx.save();
    ctx.translate(0, Math.sin(theta * 2) * 0.5);
    const shadow = ctx.createRadialGradient(605, 535, 20, 605, 535, 300);
    shadow.addColorStop(0, "rgba(24,40,39,.32)");
    shadow.addColorStop(1, "rgba(24,40,39,0)");
    ctx.fillStyle = shadow;
    ctx.beginPath();
    ctx.ellipse(605, 537, 305, 28, 0, 0, TAU);
    ctx.fill();
    ctx.restore();

    drawSideWheel(420, 430, 100, wheelSpin);
    drawSideWheel(790, 430, 100, wheelSpin);

    const farHip = { x: 521 + sway * 0.25, y: 307 + bob };
    drawSideLeg(farHip, theta + Math.PI, false);
    drawSideFrame(travel);

    const nearHip = { x: 558 + sway * 0.3, y: 311 + bob };
    drawSideLeg(nearHip, theta, true);
    drawSidePelican(theta, sway, bob);

    dot(575, 430, 6, "#e0e6e2");
    dot(420, 430, 4, "#e0e6e2");
    dot(790, 430, 4, "#e0e6e2");
  }

  function roadY(q) {
    return 318 + Math.pow(q, 1.55) * 402;
  }

  function roadCenter(q, t2) {
    return 640 + 155 * q * Math.sin(q * 5.4 - t2 * 0.55);
  }

  function roadHalf(q) {
    return 24 + 420 * Math.pow(q, 1.45);
  }

  function drawFrontBackground(t2) {
    let sky = ctx.createLinearGradient(0, 0, 0, 340);
    sky.addColorStop(0, "#72c3df");
    sky.addColorStop(0.7, "#c9e7df");
    sky.addColorStop(1, "#f6e4b5");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, 340);

    const sun = ctx.createRadialGradient(225, 105, 8, 225, 105, 110);
    sun.addColorStop(0, "rgba(255,253,218,1)");
    sun.addColorStop(0.28, "rgba(255,241,179,.9)");
    sun.addColorStop(1, "rgba(255,237,178,0)");
    ctx.fillStyle = sun;
    ctx.fillRect(105, 0, 240, 230);
    dot(225, 105, 36, "#fff8d5");

    drawCloud(mod(480 - t2 * 7, 1500) - 80, 95, 0.69, 0.72);
    drawCloud(mod(990 - t2 * 5, 1600) - 80, 150, 0.52, 0.64);
    drawCloud(mod(1220 - t2 * 8, 1700) - 80, 65, 0.4, 0.62);

    const sea = ctx.createLinearGradient(0, 257, 0, 330);
    sea.addColorStop(0, "#69adb5");
    sea.addColorStop(1, "#267f96");
    ctx.fillStyle = sea;
    ctx.fillRect(0, 267, W, 64);
    line(0, 267, W, 267, "rgba(239,251,230,.68)", 2);
    for (let i = 0; i < 16; i++) {
      const x = mod(i * 109 - t2 * 12, 1540) - 80;
      line(x, 283 + (i % 4) * 11, x + 36 + (i % 3) * 17, 283 + (i % 4) * 11,
        "rgba(221,248,237,.32)", 2);
    }

    const grass = ctx.createLinearGradient(0, 318, 0, 720);
    grass.addColorStop(0, "#9db574");
    grass.addColorStop(1, "#5f915d");
    ctx.fillStyle = grass;
    ctx.fillRect(0, 318, W, 402);

    for (let i = 0; i < 55; i++) {
      const x = mod(i * 137 + 31, 1280);
      const y = 343 + (i * 67) % 360;
      const h = 4 + (i % 6) * 2;
      line(x, y, x - 4, y - h, "rgba(54,112,62,.4)", 2);
    }

    const left = [];
    const right = [];
    for (let i = 0; i <= 56; i++) {
      const q = i / 56;
      const y = roadY(q);
      const c = roadCenter(q, t2);
      const h = roadHalf(q);
      left.push([c - h, y]);
      right.push([c + h, y]);
    }

    ctx.beginPath();
    ctx.moveTo(left[0][0], left[0][1]);
    for (const p of left) ctx.lineTo(p[0], p[1]);
    for (let i = right.length - 1; i >= 0; i--) ctx.lineTo(right[i][0], right[i][1]);
    ctx.closePath();
    const road = ctx.createLinearGradient(0, 320, 0, 720);
    road.addColorStop(0, "#c4c3ad");
    road.addColorStop(0.45, "#adb5a6");
    road.addColorStop(1, "#879a90");
    ctx.fillStyle = road;
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(left[0][0], left[0][1]);
    for (const p of left) ctx.lineTo(p[0], p[1]);
    ctx.strokeStyle = "#e5dfbd";
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(right[0][0], right[0][1]);
    for (const p of right) ctx.lineTo(p[0], p[1]);
    ctx.strokeStyle = "#d8d2b4";
    ctx.lineWidth = 5;
    ctx.stroke();

    for (let i = 0; i < 15; i++) {
      const q = mod(i / 15 + t2 * 0.065, 1);
      const q2 = Math.min(1, q + 0.012);
      const c1 = roadCenter(q, t2);
      const c2 = roadCenter(q2, t2);
      ctx.beginPath();
      ctx.moveTo(c1, roadY(q));
      ctx.lineTo(c2, roadY(q2));
      ctx.strokeStyle = `rgba(244,241,213,${0.12 + q * 0.28})`;
      ctx.lineWidth = 1 + q * 4;
      ctx.stroke();
    }

    const objects = [];
    for (let j = 0; j < 7; j++) {
      const q = mod(j / 7 + t2 * 0.052, 1);
      objects.push({ q, side: j % 2 ? 1 : -1, variant: j });
      objects.push({ q: mod(q + 0.055, 1), side: j % 2 ? -1 : 1, variant: j + 2 });
    }
    objects.sort((a, b) => a.q - b.q);

    for (const o of objects) {
      const q = o.q;
      const y = roadY(q) + 8;
      const c = roadCenter(q, t2);
      const h = roadHalf(q);
      const x = c + o.side * (h + 20 + q * 48);
      drawTree(x, y, 0.12 + q * 0.92, o.variant);
    }

    for (let i = 0; i < 20; i++) {
      const q = mod(i / 20 + t2 * 0.09, 1);
      const y = roadY(q);
      const c = roadCenter(q, t2);
      const h = roadHalf(q);
      const side = i % 2 ? -1 : 1;
      const x = c + side * h * 0.82;
      dot(x, y, 0.5 + q * 2.1, "rgba(58,76,69,.28)");
    }
  }

  function drawFrontWheel(x, y, rx, ry, spin, rotation = 0) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rotation);

    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, TAU);
    ctx.fillStyle = "rgba(225,241,234,.10)";
    ctx.fill();
    ctx.strokeStyle = "#222e31";
    ctx.lineWidth = 9;
    ctx.stroke();

    ctx.save();
    ctx.beginPath();
    ctx.ellipse(0, 0, Math.max(3, rx - 5), ry - 5, 0, 0, TAU);
    ctx.clip();

    for (let i = 0; i < 16; i++) {
      const a = spin + i * TAU / 16;
      const ex = Math.cos(a) * rx * 0.91;
      const ey = Math.sin(a) * ry * 0.91;
      line(0, 0, ex, ey, i % 2 ? "rgba(58,78,80,.72)" : "rgba(121,143,143,.8)", 1.4);
    }

    const glintY = Math.sin(spin * 1.7) * ry * 0.65;
    line(-rx * 0.7, glintY, rx * 0.7, glintY, "rgba(239,249,239,.35)", 2);
    ctx.restore();

    ctx.beginPath();
    ctx.ellipse(0, 0, Math.max(2, rx - 6), ry - 7, 0, 0, TAU);
    ctx.strokeStyle = "#d2dcd7";
    ctx.lineWidth = 3;
    ctx.stroke();

    for (let i = 0; i < 22; i++) {
      const a = spin + i * TAU / 22;
      const px = Math.cos(a) * rx;
      const py = Math.sin(a) * ry;
      dot(px, py, i % 4 === 0 ? 2.3 : 1.4, i % 4 === 0 ? "#111b1d" : "#465659");
    }

    const vx = Math.cos(spin) * (rx - 4);
    const vy = Math.sin(spin) * (ry - 7);
    dot(vx, vy, 3, "#f3d477");
    ctx.beginPath();
    ctx.ellipse(0, 0, 10, 12, 0, 0, TAU);
    ctx.fillStyle = "#34484b";
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(0, 0, 5, 7, 0, 0, TAU);
    ctx.fillStyle = "#d5dfda";
    ctx.fill();
    ctx.restore();
  }

  function frontGeometry(steer) {
    const a = 0.62 * steer;
    return {
      a,
      hubX: 58 * Math.sin(a),
      leftGrip: {
        x: -102 * Math.cos(a),
        y: -303 - 42 * Math.sin(a)
      },
      rightGrip: {
        x: 102 * Math.cos(a),
        y: -303 + 42 * Math.sin(a)
      }
    };
  }

  function drawFrontFrame(g) {
    const rearHub = { x: 0, y: -122 };
    const crank = { x: 0, y: -124 };
    const seat = { x: 0, y: -252 };
    const headTop = { x: 0, y: -275 };
    const headBottom = { x: 0, y: -253 };
    const frontHub = { x: g.hubX, y: -100 };

    line(rearHub.x, rearHub.y, seat.x, seat.y, "#8c4038", 9);
    line(rearHub.x, rearHub.y, seat.x, seat.y, "#df5948", 5);
    line(rearHub.x, rearHub.y, crank.x, crank.y, "#6f3833", 9);

    tube(seat, headTop, "#e9604d", 8);
    tube(crank, headBottom, "#ed6852", 9);
    tube(headTop, headBottom, "#d94e42", 11);

    line(-10, -269, frontHub.x - 7, frontHub.y, "#6d3b35", 11);
    line(-10, -269, frontHub.x - 7, frontHub.y, "#e4ddd1", 6);
    line(10, -269, frontHub.x + 7, frontHub.y, "#6d3b35", 11);
    line(10, -269, frontHub.x + 7, frontHub.y, "#e4ddd1", 6);
    line(-7, -266, frontHub.x - 4, frontHub.y, "#f07859", 3);
    line(7, -266, frontHub.x + 4, frontHub.y, "#f07859", 3);

    line(0, -252, 0, -236, "#445558", 8);
    ctx.beginPath();
    ctx.ellipse(0, -239, 40, 10, 0, 0, TAU);
    ctx.fillStyle = "#2d393b";
    ctx.fill();
    line(-29, -242, 28, -242, "#718083", 3);

    line(0, -274, 0, -301, "#536568", 8);
    line(0, -301, 0, -307, "#b8c5c2", 7);

    line(g.leftGrip.x, g.leftGrip.y, 0, -301, "#48595c", 9);
    line(g.leftGrip.x, g.leftGrip.y, 0, -301, "#c2ceca", 5);
    line(0, -301, g.rightGrip.x, g.rightGrip.y, "#48595c", 9);
    line(0, -301, g.rightGrip.x, g.rightGrip.y, "#c2ceca", 5);

    const dxL = g.leftGrip.x;
    const dyL = g.leftGrip.y + 301;
    const dl = Math.hypot(dxL, dyL);
    line(g.leftGrip.x, g.leftGrip.y,
      g.leftGrip.x - dxL / dl * 23, g.leftGrip.y - dyL / dl * 23, "#172224", 11);
    const dxR = g.rightGrip.x;
    const dyR = g.rightGrip.y + 301;
    const dr = Math.hypot(dxR, dyR);
    line(g.rightGrip.x, g.rightGrip.y,
      g.rightGrip.x - dxR / dr * 23, g.rightGrip.y - dyR / dr * 23, "#172224", 11);

    line(g.leftGrip.x + 8, g.leftGrip.y + 4, g.leftGrip.x + 16, g.leftGrip.y + 18, "#65777a", 3);
    line(g.rightGrip.x - 8, g.rightGrip.y + 4, g.rightGrip.x - 16, g.rightGrip.y + 18, "#65777a", 3);

    ctx.beginPath();
    ctx.ellipse(0, -124, 18, 30, 0, 0, TAU);
    ctx.fillStyle = "#34474a";
    ctx.fill();
    ctx.strokeStyle = "#c0ceca";
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0, -124, 8, 22, 0, 0, TAU);
    ctx.strokeStyle = "#74898b";
    ctx.lineWidth = 2;
    ctx.stroke();
    dot(0, -124, 6, "#dce4df");
  }

  function drawFrontLeg(side, phase, sway, bob) {
    const foot = {
      x: side * (48 + 8 * Math.cos(phase)),
      y: -124 + 48 * Math.sin(phase)
    };
    const hip = {
      x: side * 41 + sway * 0.35,
      y: -269 + bob
    };
    const ankle = { x: foot.x, y: foot.y - 11 };
    const knee = solveKnee(hip, ankle, 94, 108, -side);
    const near = side > 0;

    line(0, -124, side * 30, foot.y, "#35474a", 6);
    line(0, -124, side * 30, foot.y, "#b5c3bf", 2.5);
    line(foot.x - 21, foot.y + 4, foot.x + 21, foot.y + 4, "#202b2d", 7);
    line(foot.x - 17, foot.y + 2, foot.x + 17, foot.y + 2, "#8b9c99", 2);

    const upper = near ? "#f5f4ec" : "#ccd7d4";
    const lower = near ? "#eaa04b" : "#b97538";

    line(hip.x, hip.y, knee.x, knee.y, near ? "#b5c2be" : "#9caaa7", 27);
    line(hip.x, hip.y, knee.x, knee.y, upper, 20);
    dot(knee.x, knee.y, 11, lower);
    line(knee.x, knee.y, ankle.x, ankle.y, "#975e2e", 15);
    line(knee.x, knee.y, ankle.x, ankle.y, lower, 9);
    line(knee.x + side * 2, knee.y, ankle.x + side * 2, ankle.y, "rgba(255,210,130,.46)", 2);

    ctx.save();
    ctx.translate(foot.x, foot.y - 2);
    ctx.beginPath();
    ctx.moveTo(-14, -10);
    ctx.quadraticCurveTo(0, -14, 14, -10);
    ctx.lineTo(20, -2);
    ctx.lineTo(10, 1);
    ctx.lineTo(4, 5);
    ctx.lineTo(-5, 3);
    ctx.lineTo(-13, 5);
    ctx.lineTo(-20, 0);
    ctx.closePath();
    ctx.fillStyle = lower;
    ctx.fill();
    ctx.strokeStyle = "#945c2d";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    line(-9, -7, -12, 2, "#a66731", 1.3);
    line(0, -9, 3, 2, "#a66731", 1.3);
    line(9, -7, 14, 0, "#a66731", 1.3);
    ctx.restore();
  }

  function drawFrontBody(theta, steer, sway, bob) {
    ctx.save();
    ctx.translate(sway, bob);
    ctx.translate(0, -270);
    ctx.rotate(0.026 * Math.sin(theta));
    ctx.translate(0, 270);

    ctx.beginPath();
    ctx.moveTo(0, -383);
    ctx.lineTo(0, -425);
    ctx.strokeStyle = "#b7c4c0";
    ctx.lineWidth = 79;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, -383);
    ctx.lineTo(0, -425);
    ctx.strokeStyle = "#f5f4ec";
    ctx.lineWidth = 71;
    ctx.stroke();

    const body = ctx.createRadialGradient(-28, -366, 10, 0, -320, 122);
    body.addColorStop(0, "#ffffff");
    body.addColorStop(0.55, "#f2f3ec");
    body.addColorStop(1, "#c7d4d1");
    ctx.beginPath();
    ctx.ellipse(0, -320, 92, 101, 0, 0, TAU);
    ctx.fillStyle = body;
    ctx.fill();
    ctx.strokeStyle = "#afbfbb";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(0, -285, 64, 56, 0, 0, Math.PI);
    ctx.fillStyle = "rgba(255,255,255,.34)";
    ctx.fill();

    ctx.save();
    ctx.globalAlpha = 0.38;
    ctx.strokeStyle = "#9caca8";
    ctx.lineWidth = 2;
    for (let row = 0; row < 3; row++) {
      for (let i = 0; i < 5; i++) {
        const x = -43 + i * 21 + (row % 2) * 7;
        const y = -301 + row * 23;
        ctx.beginPath();
        ctx.arc(x, y, 9, 0.12 * Math.PI, 0.88 * Math.PI);
        ctx.stroke();
      }
    }
    ctx.restore();

    dot(0, -449, 51, "#f8f7ef");
    ctx.beginPath();
    ctx.arc(0, -449, 51, 0, TAU);
    ctx.strokeStyle = "#b4c2be";
    ctx.lineWidth = 2;
    ctx.stroke();

    poly([[-30, -483], [-37, -510], [-17, -491]], "#edf0e8");
    poly([[-13, -493], [-10, -521], [3, -494]], "#f9f8f0");
    poly([[8, -493], [23, -516], [25, -486]], "#e8ece5");
    poly([[25, -484], [43, -502], [39, -474]], "#f3f3ea");

    for (const ex of [-20, 20]) {
      ctx.beginPath();
      ctx.ellipse(ex, -459, 14, 12, 0, 0, TAU);
      ctx.fillStyle = "#d4e4dc";
      ctx.fill();
      dot(ex + steer * 2, -459, 7, "#8a693d");
      dot(ex + steer * 2, -459, 4.3, "#142326");
      dot(ex + steer * 2 + 1.5, -461, 1.6, "#ffffff");
    }

    const bill = ctx.createLinearGradient(0, -445, 0, -380);
    bill.addColorStop(0, "#ffd77c");
    bill.addColorStop(1, "#e99a46");
    ctx.beginPath();
    ctx.moveTo(-30, -440);
    ctx.quadraticCurveTo(0, -452, 30, -440);
    ctx.lineTo(23, -393);
    ctx.quadraticCurveTo(0, -377, -23, -393);
    ctx.closePath();
    ctx.fillStyle = bill;
    ctx.fill();
    ctx.strokeStyle = "#b8753b";
    ctx.lineWidth = 2;
    ctx.stroke();
    line(-18, -431, 18, -431, "rgba(255,239,173,.72)", 3);

    const pouch = ctx.createLinearGradient(0, -421, 0, -356);
    pouch.addColorStop(0, "#f7b656");
    pouch.addColorStop(1, "#dc8145");
    ctx.beginPath();
    ctx.moveTo(-27, -419);
    ctx.quadraticCurveTo(0, -407, 27, -419);
    ctx.bezierCurveTo(28, -389, 16, -368, 0, -359);
    ctx.bezierCurveTo(-16, -368, -28, -389, -27, -419);
    ctx.closePath();
    ctx.fillStyle = pouch;
    ctx.fill();
    ctx.strokeStyle = "#b86f3c";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, -405);
    ctx.quadraticCurveTo(4, -385, 0, -367);
    ctx.strokeStyle = "rgba(163,88,47,.48)";
    ctx.lineWidth = 1.6;
    ctx.stroke();
    dot(-10, -429, 2.2, "#a86c39");
    dot(10, -429, 2.2, "#a86c39");

    ctx.restore();
  }

  function drawFrontWing(shoulder, grip, far, theta) {
    const bend = far ? -10 : 10;
    ctx.beginPath();
    ctx.moveTo(shoulder.x, shoulder.y);
    ctx.bezierCurveTo(
      shoulder.x + bend, shoulder.y + 30,
      (shoulder.x + grip.x) * 0.55, grip.y - 22,
      grip.x, grip.y
    );
    ctx.strokeStyle = far ? "#a8b7b4" : "#b4c2be";
    ctx.lineWidth = far ? 35 : 41;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(shoulder.x, shoulder.y);
    ctx.bezierCurveTo(
      shoulder.x + bend, shoulder.y + 30,
      (shoulder.x + grip.x) * 0.55, grip.y - 22,
      grip.x, grip.y
    );
    ctx.strokeStyle = far ? "#d5ddd8" : "#eef0e8";
    ctx.lineWidth = far ? 28 : 33;
    ctx.stroke();

    ctx.save();
    ctx.strokeStyle = far ? "#acbab6" : "#b7c5c1";
    ctx.lineWidth = 1.8;
    for (let i = 0; i < 4; i++) {
      const f = 0.55 + i * 0.1;
      const x = shoulder.x * (1 - f) + grip.x * f;
      const y = shoulder.y * (1 - f) + grip.y * f;
      ctx.beginPath();
      ctx.moveTo(x - 8, y - 7);
      ctx.quadraticCurveTo(x + 3, y, x + 9, y + 10);
      ctx.stroke();
    }
    ctx.restore();

    ctx.save();
    ctx.translate(grip.x, grip.y);
    ctx.rotate(Math.atan2(grip.y - shoulder.y, grip.x - shoulder.x) * 0.12);
    ctx.beginPath();
    ctx.ellipse(0, 0, 18, 12, 0, 0, TAU);
    ctx.fillStyle = far ? "#d3dcd7" : "#e7ebe4";
    ctx.fill();
    line(-9, -5, 10, 4, "#a5b5b0", 1.5);
    line(-10, 1, 8, 8, "#a5b5b0", 1.5);
    ctx.restore();
  }

  function drawFrontBike(total, t2) {
    const u = clamp(t2 / 5, 0, 1);
    const theta = 0.4 + TAU * 0.92 * total;
    const wheelSpin = (280 * total) / 100;
    const steer = Math.cos(TAU * u);
    const g = frontGeometry(steer);
    const bikeX = 640 + 120 * Math.sin(TAU * u);
    const scale = 0.94 + 0.10 * u;
    const groundY = 610;
    const bob = 2.1 * Math.sin(theta * 2);
    const sway = 5 * Math.sin(theta);

    ctx.save();
    const shadow = ctx.createRadialGradient(bikeX, 615, 10, bikeX, 615, 145);
    shadow.addColorStop(0, "rgba(25,43,39,.36)");
    shadow.addColorStop(1, "rgba(25,43,39,0)");
    ctx.fillStyle = shadow;
    ctx.beginPath();
    ctx.ellipse(bikeX + g.hubX * 0.3, 616, 148 * scale, 25 * scale, 0, 0, TAU);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(bikeX, groundY);
    ctx.rotate(0.09 * steer + 0.008 * Math.sin(theta * 2));
    ctx.scale(scale, scale);

    drawFrontWheel(0, -122, 25, 86, wheelSpin, 0);
    drawFrontWheel(g.hubX, -100, 28 + 36 * Math.abs(Math.sin(g.a)), 100,
      wheelSpin, -0.12 * steer);

    drawFrontFrame(g);

    drawFrontLeg(-1, theta + Math.PI, sway, bob);
    drawFrontLeg(1, theta, sway, bob);
    drawFrontBody(theta, steer, sway, bob);

    const leftShoulder = { x: -60 + sway * 0.75, y: -348 + bob };
    const rightShoulder = { x: 60 + sway * 0.75, y: -348 + bob };
    drawFrontWing(leftShoulder, g.leftGrip, true, theta);
    drawFrontWing(rightShoulder, g.rightGrip, false, theta);

    dot(g.leftGrip.x, g.leftGrip.y, 5, "#d9e2dc");
    dot(g.rightGrip.x, g.rightGrip.y, 5, "#d9e2dc");
    dot(0, -124, 5, "#e0e6e1");

    ctx.restore();
  }

  function drawFront(t2, total) {
    drawFrontBackground(t2);
    drawFrontBike(total, t2);

    ctx.save();
    ctx.globalAlpha = 0.24;
    for (let i = 0; i < 5; i++) {
      const q = mod(i / 5 + t2 * 0.12, 1);
      const y = 640 + q * 75;
      const x = mod(170 + i * 283 - t2 * 35, 1450) - 80;
      line(x, y, x + 20 + q * 30, y, "#e9e8cf", 2);
    }
    ctx.restore();
  }

  function drawVignette() {
    const v = ctx.createRadialGradient(640, 345, 270, 640, 360, 790);
    v.addColorStop(0, "rgba(10,28,31,0)");
    v.addColorStop(0.74, "rgba(10,28,31,.035)");
    v.addColorStop(1, "rgba(8,24,28,.23)");
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, W, H);

    const warm = ctx.createLinearGradient(0, 0, 0, 180);
    warm.addColorStop(0, "rgba(255,246,211,.07)");
    warm.addColorStop(1, "rgba(255,246,211,0)");
    ctx.fillStyle = warm;
    ctx.fillRect(0, 0, W, 180);
  }

  function draw(t) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.setLineDash([]);
    if (t < 5) {
      drawSide(t);
    } else {
      drawFront(t - 5, t);
    }
    drawVignette();
  }

  let startTime = null;

  function frame() {
    const now = performance.now();
    if (startTime === null) startTime = now;
    const t = clamp((now - startTime) / 1000, 0, DURATION);
    draw(t);
    if (t < DURATION) {
      requestAnimationFrame(frame);
    }
  }

  draw(0);
  requestAnimationFrame(frame);
})();
</script>
</body>
</html>
```