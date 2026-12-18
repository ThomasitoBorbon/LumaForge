'use strict';
LumaForge.addReactiveVisuals = function addReactiveVisuals(artSource, { dust, glow, stops }) {
  const turn = Math.PI * 2;
  const { sin, cos } = Math;
  const idle = LumaForge.beat.empty();
  artSource(
    'Pulse Halo',
    (c) => {
      glow(c, 640, 320, 540, '#3531ac', 0.6);
      glow(c, 235, 300, 300, '#08789d', 0.4);
      glow(c, 1090, 270, 330, '#981e86', 0.45);
      dust(c, 2700, 276, '#bdbeff');
    },
    (c, t, a = idle) => {
      c.translate(640, 320);
      const radius = 148 + 38 * a.bass + 23 * a.beat;
      const gradient = stops(c.createLinearGradient(-425, 0, 425, 0), [
        '#08e3ff',
        '#17ffce',
        '#5652ff',
        '#ff31ab',
        '#ff714b',
      ]);
      c.strokeStyle = gradient;
      for (let side of [-1, 1]) {
        for (let n = 0; n < 24; n++) {
          c.beginPath();
          for (let x = 0; x <= 650; x += 5) {
            const y =
              sin(x * 0.014 + t * 1.8 + n * 0.06) *
                sin(x * 0.008 - t * 0.67) *
                (26 + n * 2 + 130 * a.mid) +
              sin(x * 0.02 - t * 2 + n * 0.05) * 40;
            c.lineTo(side * (x + radius), y);
          }
          c.lineWidth = 1.4;
          c.globalAlpha = 0.18 + 0.24 * a.high;
          c.stroke();
        }
      }
      for (let i = 0; i < 200; i++) {
        const angle = (i / 200) * turn + t * 0.11;
        const amp = a.spectrum[Math.floor(Math.abs((i % 80) - 40) * 0.975)];
        const outer = radius + 14 + 12 * cos(9 * angle + t * 1.4) + amp * 91;
        c.beginPath();
        c.moveTo(radius * cos(angle), radius * sin(angle));
        c.lineTo(outer * cos(angle), outer * sin(angle));
        c.globalAlpha = 0.42 + 0.46 * amp;
        c.lineWidth = 2.8;
        c.stroke();
      }
      for (let i = 0; i < 16; i++) {
        const r = radius - 10 - i * 2;
        c.beginPath();
        for (let j = 0; j <= 160; j++) {
          const angle = (turn * j) / 160,
            rad = r + sin(angle * 6 + 2 * t + i / 6) * (5 + 17 * a.mid);
          c.lineTo(rad * cos(angle), rad * sin(angle));
        }
        c.closePath();
        c.lineWidth = i === 0 ? 5 : 1.5;
        c.globalAlpha = 0.8 - i * 0.038;
        c.stroke();
      }
      glow(c, 0, 0, radius * 1.65, '#5a31ff', 0.22 + 0.36 * a.beat);
    },
  );
  artSource(
    'Bass Terrain',
    (c) => {
      glow(c, 640, 275, 640, '#733384', 0.6, 0.55);
      glow(c, 640, 250, 365, '#ff5321', 0.52, 0.48);
      dust(c, 1700, 431, '#d9b5ff');
    },
    (c, t, a = idle) => {
      c.save();
      c.translate(640, 236);
      const r = 92 + a.beat * 20 + a.bass * 12;
      c.beginPath();
      c.arc(0, 0, r, 0, turn);
      c.clip();
      c.fillStyle = stops(c.createLinearGradient(0, -r, 0, r), ['#ffca72', '#ff6445', '#de166a']);
      for (let i = -120; i < 130; i += 9) c.fillRect(-140, i, 280, 7 - i * 0.018);
      c.restore();
      c.globalCompositeOperation = 'source-over';
      for (let row = 0; row < 34; row++) {
        const z = (row + ((t * 0.4) % 1)) / 34,
          y = 286 + 390 * z * z;
        c.beginPath();
        for (let i = 0; i <= 160; i++) {
          const u = i / 80 - 1,
            band = a.spectrum[Math.min(39, Math.floor(Math.abs(u) * 40))];
          const height =
            sin(u * 10 + t * 0.65 + row * 0.18) * 37 +
            cos(u * 17 - row * 0.14) * 29 +
            sin(u * 23 + t + row * 0.1) * 13;
          const ridge =
            (0.2 + 0.8 * Math.abs(u)) * (height + 90 + a.bass * 85) +
            band * 52 +
            25 * a.mid * cos(12 * u + row * 0.4 + t);
          c.lineTo(i * 8, y - ridge * (1 - z * 0.6));
        }
        c.strokeStyle = 'hsl(' + (307 - 125 * z + 20 * a.mid) + ' 96% ' + (52 + 15 * a.high) + '%)';
        c.lineWidth = 2 + z * 2;
        c.stroke();
        c.lineTo(1280, 760);
        c.lineTo(0, 760);
        c.fillStyle = '#090721';
        c.fill();
      }
    },
  );
};
