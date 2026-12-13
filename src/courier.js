/* The lamplighter. Coordinates are in world pixels relative to the soles.
   Poses are analytic so a second pass (e.g. a reflection) is deterministic. */
(() => {
  'use strict';
  const { sin, cos, PI, sqrt, hypot, atan2, min, max } = Math;
  const clamp = x => max(0, min(1, x));
  const mix = (a, b, t) => a + (b - a) * t;
  const ink = '#070b0d', shade = '#080d10', wax = '#12191c';
  const paths = new Map();

  // Cache the hand-drawn details. Animated fabric uses live curves instead.
  function path(c, d, color, width) {
    let p = paths.get(d);
    if (!p) { p = new Path2D(d); paths.set(d, p); }
    if (width) { c.strokeStyle = color; c.lineWidth = width; c.stroke(p); }
    else { c.fillStyle = color; c.fill(p); }
  }
  function linear(c, x, y, x1, y1, a, b) {
    const g = c.createLinearGradient(x, y, x1, y1);
    g.addColorStop(0, a); g.addColorStop(1, b); return g;
  }
  function glow(c, x, y, radius, alpha, color = '255,144,44') {
    if (alpha <= 0) return;
    const g = c.createRadialGradient(x, y, 0, x, y, radius);
    g.addColorStop(0, 'rgba(' + color + ',' + alpha + ')');
    g.addColorStop(.36, 'rgba(' + color + ',' + alpha * .43 + ')');
    g.addColorStop(.72, 'rgba(' + color + ',' + alpha * .09 + ')');
    g.addColorStop(1, 'rgba(' + color + ',0)');
    c.fillStyle = g; c.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }
  function dot(c, x, y, radius, color) {
    c.beginPath(); c.arc(x, y, radius, 0, PI * 2); c.fillStyle = color; c.fill();
  }

  // Equal length, two-bone IK. Front elbow and knee bend in opposite directions.
  function bend(x, y, tx, ty, radius, sign) {
    const dx = tx - x, dy = ty - y, d = max(.01, hypot(dx, dy));
    const k = sign * sqrt(max(0, radius * radius - d * d / 4)) / d;
    return [(x + tx) / 2 + dy * k, (y + ty) / 2 - dx * k];
  }
  function bone(c, x, y, x1, y1, top, bottom, color, seam) {
    c.save(); c.translate(x, y); c.rotate(atan2(y1 - y, x1 - x));
    const d = hypot(x1 - x, y1 - y);
    c.beginPath(); c.moveTo(0, -top);
    c.lineTo(d * .66, -top * .88); c.lineTo(d, -bottom);
    c.arc(d, 0, bottom, -PI / 2, PI / 2);
    c.lineTo(d * .5, top); c.lineTo(0, top);
    c.arc(0, 0, top, PI / 2, 3 * PI / 2); c.fillStyle = color; c.fill();
    if (seam) {
      c.beginPath(); c.moveTo(0, -top + .38); c.lineTo(d * .65, -top * .88 + .22);
      c.lineTo(d - .8, -bottom + .3); c.strokeStyle = seam; c.lineWidth = .55; c.stroke();
    }
    c.restore();
  }

  function rig(p) {
    const t = p.time || 0, v = clamp(p.speed || 0), w = clamp(p.wind || 0);
    const phase = p.stride || 0, air = p.grounded === false ? 1 : 0;
    const fall = clamp(((p.vy || 0) + 260) / 760);
    const land = clamp(p.land || 0), push = clamp(p.push || 0), dead = clamp(p.dead || 0);
    const lift = sin(clamp(p.pulse || 0) * PI / 2) * (1 - push) * (1 - dead);
    const drive = v * (1 - air) * (1 - dead);
    const breath = (.8 * sin(t * 2) + .2 * sin(t * 3.9)) * (1 - v);
    const stride = cos(2 * phase - 1.56);
    const hx = -.45 * breath - push * 4 - 3 * land + dead * 2;
    const hy = -25.8 + drive * (1.6 + stride * 2.15) + land * 6 + push * 1.4 + dead * 11;
    const lean = .048 + .022 * breath + drive * .23 + push * .104 +
      air * (.23 * v - fall * .13) + land * .22 + dead * .68 - lift * .09;
    const height = 19.4 + .58 * breath - land * 1.5 - dead * 3;
    const sx = hx + sin(lean) * height, sy = hy - cos(lean) * height;
    const handX = mix(sx + 20.6 + .84 * breath + drive * (sin(phase) * 2.1 - 1.3)
      + air * (fall * 2 - 1) - lift * 3, 16.3, push);
    const handY = mix(sy - 1.7 + 1.1 * sin(t * 1.9) * (1 - v)
      + drive * (3.15 * cos(phase) - 2.3) + air * (fall * 3 - 6) - lift * 17.7,
      -35.7 + drive * stride * .8, push) - dead * 2;
    const swing = mix(.08 * sin(t * 2.2) + drive * (.33 + .29 * sin(phase - .45))
      + air * (.45 * v + .14 - fall * .18) + land * .24 - lift * .16, .24, push) + dead * .74;
    const lampX = handX - sin(swing) * 13.8, lampY = handY + cos(swing) * 13.8;
    const power = (1 + .042 * sin(t * 14) + .035 * sin(t * 23.7) + .023 * sin(t * 51.1) + lift * .8) * (1 - dead);
    return { t, v, w, phase, air, fall, land, push, dead, lift, drive, breath,
      hx, hy, lean, height, sx, sy, handX, handY, swing, lampX, lampY, power };
  }

  // 115 px per cycle. While planted, foot position changes linearly with distance.
  function leg(c, r, near) {
    const { hx, hy, drive, phase, air, fall, push, dead, land } = r;
    const side = near ? -1 : 1;
    const f = ((phase / (2 * PI) + (near ? .5 : 0)) % 1 + 1) % 1;
    const stride = clamp(drive * 1.8 + push * .45);
    let x, y, angle;
    if (f < .324) {
      x = 18.63 - f * 115;
      angle = min(0, (f - .067) * 4.4) + max(0, (f - .263) * 6);
      y = -3.4 - max(0, angle) * 5.5 - max(0, -angle) * 2.7;
    } else {
      const a = (f - .324) / .676, arc = sin(a * PI);
      x = (-18.63 + a * 37.26) - sin(a * 2 * PI) * 11;
      angle = .37 - .665 * a + arc * (1.08 + .6 * sin(2 * PI * a));
      y = -5.37 + 1.17 * a - arc * (12 + 5.5 * sin(2 * PI * a));
    }
    x = mix(side * (6.7 + 1.4 * land), x * (1 - push * .39) - push * 2, stride);
    y = mix(-3.4, y + push * max(0, -y - 6) * .3, stride);
    angle *= stride;
    if (air) {
      x = near ? -19 + 12 * fall : 10.5 + 3 * fall;
      y = near ? -13 + 11 * fall : -10 + 4 * fall;
      angle = near ? 1.22 - .56 * fall : .05 + .36 * fall;
    }
    x = mix(x, near ? -12 : -5, dead);
    y = mix(y, -5, dead);
    angle = mix(angle, 1.18, dead);
    const jointX = hx + side * 2;
    // Give the knee a straighter resting stance under the weight of the pack.
    const reach = mix(11.58, 13.84, clamp(stride + air + dead + land));
    const [kx, ky] = bend(jointX, hy, x, y, reach, 1);
    bone(c, jointX, hy, kx, ky, 4.5, 3.15, near ? '#101619' : ink, near && '#2e3432');
    bone(c, kx, ky, x, y, 3.05, 2.22, ink, near && '#343534');
    c.save(); c.translate(x, y); c.rotate(angle);
    path(c, 'M-3 -4.2L2.7 -4.3 2.1 -1.6Q3.4 -.3 6.4 .2Q8 .7 7.8 3L.3 3.5 -.4 2.7 -1 3.4 -3.2 3.4 -3.4 .6Z', ink);
    if (near) {
      path(c, 'M-3 -4.2L2.6 -4.2L2.8 -3.4L-2.9 -3.1Z', '#33342f');
      path(c, 'M2.4 -1.2Q3.1 -.3 6 .2', '#765234', .6);
    }
    c.restore();
  }

  function sleeve(c, x, y, tx, ty, near) {
    const [ex, ey] = bend(x, y, tx, ty, 12.35, -1);
    bone(c, x, y, ex, ey, 4.8, 3.58, near ? wax : ink, near && '#48413a');
    bone(c, ex, ey, tx, ty, 3.68, 2.06, near ? '#101518' : ink, near && '#88633e');
    if (near) {
      c.save(); c.translate(tx, ty); c.rotate(atan2(ty - ey, tx - ex));
      path(c, 'M-6 -3.25L-3.3 -3.2 -3.6 3.65 -5.8 3.6Z', '#28211c');
      path(c, 'M-5 -3.1L-3.3 -3.1 -3.6 3.65', '#886746', .52);
      path(c, 'M-8 2L-3 .4 -3 2Z', ink); c.restore();
    }
    dot(c, tx, ty, 2.73, ink);
  }
  function coat(c, r) {
    const { t, w, drive, phase, air, fall, height, land } = r;
    const stream = w * 5 + 10 * drive + air * (5 + fall * 6);
    const flutter = sin(t * 4 + phase * .8) * (.9 + 2 * w + drive);
    const x = -18 - stream, y = 27 - .42 * stream + flutter - land * 2;
    c.save(); c.translate(r.sx, r.sy); c.rotate(r.lean);
    // Split rear skirt and windblown storm flap
    c.beginPath(); c.moveTo(-4, -1);
    c.bezierCurveTo(-13, 5, -8, 15, x, y);
    c.lineTo(x + 5, y - .7); c.lineTo(x + 4, y + 1.3);
    c.lineTo(-15, height + 6); c.lineTo(-17, height + 8);
    c.lineTo(-5, height + 6); c.lineTo(-2, height + 1); c.lineTo(-3, height + 6);
    c.lineTo(10, height + 5); c.lineTo(6, 13);
    c.quadraticCurveTo(12, -.5, 2, -2); c.fillStyle = shade; c.fill();
    c.beginPath(); c.moveTo(-5, -.3);
    c.bezierCurveTo(-12, 5, -9, 15, x, y);
    c.lineTo(x + 6, y - 3); c.lineTo(-8, 17); c.lineTo(-6, 12);
    c.fillStyle = '#1b2225'; c.fill();
    path(c, 'M-8 22L-5 12 -5.5 20 -2 15 -3 21 -6.3 23Z', wax);
    path(c, 'M-5 2L5 18 9 17 7 1Z', '#171c1b');
    path(c, 'M5 3L-5.5 15 -8 15.3 1 2Z', '#2f2821');
    path(c, 'M4 4L-6.5 15M7.7 9L6.8 13 8 17', '#815b36', .58);
    path(c, 'M-11 12Q-1 15 7 11.5L7.3 15Q0 17 -11 15Z', '#201f1b');
    path(c, 'M-11 12Q0 14 6 11.7', '#4a4840', .55);
    path(c, 'M-12 13L-5 14 -6 20 -12 19Z', ink);
    path(c, 'M-12 13L-5 14 -6 16 -11.7 15.6Z', '#272b29');
    dot(c, -8.7, 15.5, .55, '#968969');
    c.restore();
  }

  // A wave travelling from collar to tip, with a second loose length.
  function ribbon(c, r, short) {
    const { t, w, drive, air, fall, phase } = r;
    const gust = .42 * sin(t * 1.51) + .37 * sin(t * 2.8 + .7) + .21 * cos(t * 4.8);
    const length = (short ? 19 : 31) + 9 * w + 13 * drive + gust * 4;
    const lift = -5 + 6 * w + 3 * gust + 7 * drive + (short ? -4 : 2) + air * (21 * fall - 3);
    const k = (short ? 1.6 : 0) + t * (4.52 + (short ? .32 : 0)) + phase * .24;
    c.save(); c.translate(r.sx - 6, r.sy - 3.4);
    c.beginPath();
    for (let i = 0; i <= 56; i++) {
      const s = (i <= 28 ? i : 56 - i) / 28;
      const x = -length * s;
      const y = -lift * s + s * (sin(k - s * 8) * (3.5 + .8 * w) + sin(k * 1.68 - s * 12) * 1.65);
      const width = (short ? 2.5 : 3.65) * (1 - s * .67) * (.85 + .15 * cos(k - s * 9));
      if (!i) c.moveTo(x, y - width);
      else c.lineTo(x, y + (i <= 28 ? -width : width));
    }
    c.closePath();
    const g = linear(c, 0, 0, -length, 0, short ? '#6b2711' : '#8e3012', short ? '#763017' : '#aa3f15');
    if (!short) { g.addColorStop(.35, '#de7427'); g.addColorStop(.73, '#a84012'); }
    c.fillStyle = g; c.fill(); c.restore();
  }

  function hood(c, r) {
    c.save(); c.translate(r.sx, r.sy - 2.2);
    c.rotate(.33 * r.lean + .023 * sin(r.t * 1.7) - .09 * r.lift + r.air * (.21 * r.fall - .145) + .17 * r.dead);
    // Heavy oilskin, peaked seam, deep shadow inside the opening.
    path(c, 'M-8 1Q-16 -1 -15 -8L-17 -7Q-13 -15 -13 -17Q-11 -24 -5 -26L4 -30Q11 -27 13 -19L16 -14L13 -14Q11 -9 10 -5L8 -.3Q-1 3 -8 1Z',
      linear(c, -7, -31, 3, -1, '#242d31', ink));
    path(c, 'M-14 -8Q-10 -17 -9 -20L-6 -23 -7 -20Q-1 -27 4 -29L-4 -26Q-12 -23 -14 -8Z', '#353e41');
    path(c, 'M-14 -10Q-11 -23 -5 -25L4 -29.8Q10 -27 12.7 -20L15.5 -14.5', '#657073', .65);
    path(c, 'M-12 -4Q-9 -13 2 -23L-2 -16 -8 -7 -3 -11 -7 -4Z', '#1c2326');
    path(c, 'M-4 -4C-3 -13 4 -23 8 -21Q12 -20 14.3 -14.5L12.5 -14 11 -10 11.8 -8 10 -7.5 9 -2 5 0Z', '#030506');
    path(c, 'M-4 -4C-2 -15 5 -24 9 -21Q13 -19 15.2 -14.3L12.9 -15.6Q6 -27 -4 -4Z', '#3b403f');
    path(c, 'M5 -19Q10 -20 12 -14.5L10.4 -13 9 -6 8.4 -10 6 -12 7 -16Z', '#0b0e0f');
    path(c, 'M-8 -4Q-1 -7 6 -6L10 -8 8 -1 0 1Z', '#211714');
    path(c, 'M2 -5L10 -7.9 9 -5 7 -5.5Z', '#62412a');
    path(c, 'M11 -19L15.4 -14.5 13.6 -15.1M11.4 -10.9L11.5 -9.2', '#ba8b56', .58);
    // A knot and tight stacked wraps of the same rust-coloured silk.
    path(c, 'M-11 -4Q0 -1 9.6 -6L8.2 -.6Q1 4 -8.6 3L-13 .5 -9 .6Z', '#772409');
    path(c, 'M-11 -4.5Q-1.4 -.9 9.7 -5.7L9 -3Q-3 1 -10.9 -2Z',
      linear(c, -10, -3, 10, -2, '#a84010', '#ed9337'));
    path(c, 'M-9 .3Q0 1.4 8.8 -2L8 -.5Q2 2.4 -4 2.6Z', '#c95614');
    path(c, 'M-11 -4Q-.8 -.8 9.4 -5.5', '#efa155', .47);
    path(c, 'M-10.5 -3L-7 -4.1 -5.6 -.1 -9.9 1.2Z', '#96300b');
    c.restore();
  }

  function lamp(c, r) {
    const { t, power, lampX, lampY, swing } = r;
    c.save(); c.translate(lampX, lampY); c.rotate(swing);
    path(c, 'M-3.5 -6Q-4.1 -13.9 0 -13.9Q4 -13.9 3.5 -6', ink, 1);
    path(c, 'M-5.2 -5L-4.2 -7 -2.6 -7.3 -2 -9.6 2 -9.6 2.7 -7.3 4.3 -7.2 5.2 -5 4.4 -4 3.8 4.4 4.7 5.2 4.9 6.3 -4.9 6.3 -4.7 5.2 -3.8 4.4 -4.4 -4Z', ink);
    path(c, 'M-4.2 -6.9L-1 -7.5 3.6 -7.1M-4 4.9L3.9 4.9', '#9b612e', .62);
    path(c, 'M-3.6 -4.6L3.6 -4.6 3.1 4 -3.1 4Z', '#8b4112');
    c.globalAlpha *= clamp(power);
    const glass = linear(c, 0, -4.5, 0, 4, '#ff9c25', '#ff891c');
    glass.addColorStop(.56, '#fff2a9');
    path(c, 'M-3.4 -4.5L3.4 -4.5 3 4 -3 4Z', glass);
    path(c, 'M-2.4 -4.5L-2 4M2.5 -4.5L2 4', '#774013', .59);
    c.save(); c.rotate(.13 * sin(16 * t) - swing * .3);
    path(c, 'M-.4 -3.5C.4 -1.3 1.8 -.3 1.4 2C1 3.5 -1.6 3.4 -1.5 1Q-1.4 -.2 -.4 -3.5Z', '#fffde4');
    c.restore(); c.restore();
    c.save(); c.globalCompositeOperation = 'lighter';
    glow(c, lampX, lampY, 27 + r.lift * 12, .38 * power, '255,119,27');
    glow(c, lampX, lampY, 10.5, min(.93, .72 * power), '255,190,65');
    c.restore();
  }

  function position(x, y, p, r) {
    return {x: x + (p.dir === -1 ? -1 : 1) * r.lampX, y: y + r.lampY};
  }
  function drawCourier(c, x, y, p = {}) {
    const r = rig(p);
    const { sx, sy, phase, drive, handX, handY, push, air, fall } = r;
    c.save(); c.translate(x, y); if (p.dir === -1) c.scale(-1, 1);
    c.lineJoin = c.lineCap = 'round';
    glow(c, r.lampX, r.lampY, 60 + r.lift * 33, .46 * r.power);
    ribbon(c, r, true); ribbon(c, r, false);
    sleeve(c, sx - 3, sy, mix(sx - 5 + drive * (12 * sin(phase) - 4) - air * 15, 16.4, push),
      mix(sy + 19 - drive * 6 - air * (12 + fall * 9), -42, push), false);
    leg(c, r, false); leg(c, r, true);
    coat(c, r);
    sleeve(c, sx + 2, sy + 1.1, handX, handY, true);
    hood(c, r);
    if (push > .01) {
      c.save(); c.globalAlpha *= push; c.fillStyle = ink;
      c.fillRect(handX + .2, handY - 4.4, 2.55, 8.3);
      c.fillRect(16.4, -46, 2.6, 8); c.restore();
    }
    lamp(c, r); c.restore();
    return position(x, y, p, r);
  }
  drawCourier.lantern = (x, y, p = {}) => position(x, y, p, rig(p));
  window.drawCourier = drawCourier;
})();
