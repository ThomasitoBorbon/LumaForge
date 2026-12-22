'use strict';
LumaForge.createVisuals = function createVisuals() {
  const { canvas } = LumaForge.dom;
  // Original, time-based canvas sources. Draw each shared texture once per frame.
  const TAU = Math.PI * 2,
    { sin, cos, pow, PI } = Math,
    paints = new Map();
  function rand(seed) {
    return () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  }
  function stops(g, c) {
    c.forEach((v, i) => g.addColorStop(i / (c.length - 1), v));
    return g;
  }
  function glow(c, x, y, r, col, alpha = 1, s = 1) {
    c.save();
    c.translate(x, y);
    c.scale(1, s);
    let g = c.createRadialGradient(0, 0, 0, 0, 0, r);
    g.addColorStop(0, col);
    g.addColorStop(0.44, col + '65');
    g.addColorStop(1, col + '00');
    c.globalAlpha = alpha;
    c.fillStyle = g;
    c.fillRect(-r, -r, 2 * r, 2 * r);
    c.restore();
  }
  function dust(c, n, seed, col) {
    let r = rand(seed);
    c.fillStyle = col;
    for (let i = 0; i < n; i++) {
      let x = r() * 1280,
        y = r() * 640,
        s = 0.35 + pow(r(), 7) * 2.3;
      c.globalAlpha = 0.07 + r() * 0.7;
      c.fillRect(x, y, s, s);
    }
    c.globalAlpha = 1;
  }
  function artSource(name, base, animate) {
    const bg = canvas(1280, 640),
      c = bg.getContext('2d'),
      out = canvas(1280, 640),
      p = out.getContext('2d');
    c.fillStyle = '#040516';
    c.fillRect(0, 0, 1280, 640);
    base(c);
    const draw = (t, levels) => {
      p.drawImage(bg, 0, 0);
      p.save();
      p.globalCompositeOperation = 'lighter';
      animate(p, t, levels);
      p.restore();
    };
    draw(0);
    const th = canvas(240, 120);
    th.getContext('2d').drawImage(out, 0, 0, th.width, th.height);
    paints.set(name, {
      node: out,
      width: out.width,
      height: out.height,
      thumb: th.toDataURL('image/jpeg', 0.92),
      draw,
    });
  }
  artSource(
    'Silk Wave',
    (c) => {
      glow(c, 45, 300, 590, '#0257b6', 0.65);
      glow(c, 555, 450, 470, '#442ddd', 0.6);
      glow(c, 915, 300, 520, '#8116a5', 0.62);
      glow(c, 1270, 310, 385, '#ff165b', 0.39);
      dust(c, 3500, 23, '#96b9ff');
      dust(c, 2300, 31, '#ff88fe');
    },
    (c, t) => {
      const a = t * 0.52,
        primary = stops(c.createLinearGradient(0, 0, 1280, 0), [
          '#0055fa',
          '#00eee8',
          '#00a3ff',
          '#4750fe',
          '#ac39ff',
          '#ff39cb',
          '#fa125a',
        ]),
        hot = stops(c.createLinearGradient(0, 0, 1280, 0), [
          '#02a9ff',
          '#35ffff',
          '#148aff',
          '#6d4cff',
          '#be5dff',
          '#ff8cfa',
          '#ff2581',
        ]);
      const random = rand(991);
      for (let k = 0; k < 3; k++) {
        const line = (x, r) => {
          const u = x / 1280,
            v = r - 0.5;
          return (
            320 +
            (k === 0
              ? 135 * sin(6.95 * u + 0.45 * sin(a * 0.6) - 1.07 + v * 1.95) +
                76 * sin(10.4 * u + 1.75 + a * 0.52 + v * 2.25) +
                94 * v +
                30 * sin(a + u * 21 + v * 2)
              : k === 1
                ? 143 * sin(u * 6.86 - 1.48 + 0.5 * cos(a * 0.7) - v * 1.82) +
                  56 * cos(u * 12.5 + a * 0.8 + v * 3) +
                  155 * v -
                  40
                : 165 * cos(u * 6.2 + 0.64 * sin(a * 0.76) + v) +
                  52 * sin(14 * u + a - v * 3) +
                  140 * v +
                  26)
          );
        };
        function path(r) {
          c.beginPath();
          c.moveTo(-1, line(-1, r));
          for (let x = 0; x <= 1290; x += 12) c.lineTo(x, line(x, r));
        }
        c.strokeStyle = primary;
        for (let j = 0; j < 12; j++) {
          let r = j / 11;
          path(r);
          c.lineWidth = 91;
          c.globalAlpha = 0.025;
          c.stroke();
          c.lineWidth = 35;
          c.globalAlpha = 0.043;
          c.stroke();
        }
        for (let j = 0; j < 69; j++) {
          let r = j / 68;
          path(r);
          c.strokeStyle = j % 9 === 0 ? hot : primary;
          c.lineWidth = 0.6 + 1.4 * random();
          c.globalAlpha = (0.1 + 0.63 * pow(random(), 1.9)) * (k === 0 ? 1 : 0.75);
          c.stroke();
        }
        c.fillStyle = hot;
        for (let j = 0; j < 1400; j++) {
          let x = (random() * 1280 + t * (8 + random() * 15)) % 1280,
            y = line(x, random()) + (random() - 0.5) * pow(random(), 3) * 210,
            s = pow(random(), 4) * 2.6 + 0.55;
          c.globalAlpha = 0.16 + random() * 0.72;
          c.fillRect(x, y, s, s);
        }
      }
      glow(c, 255 + 90 * cos(a), 315 + 85 * sin(a), 270, '#04e6ff', 0.32, 0.65);
      glow(c, 948 + 95 * sin(a), 340 + 85 * cos(a), 280, '#fc1cd9', 0.42, 0.68);
    },
  );
  artSource(
    'Solar Flare',
    (c) => {
      c.fillStyle = '#100402';
      c.fillRect(0, 0, 1280, 640);
      glow(c, 625, 320, 590, '#ff3500', 0.9, 0.8);
      dust(c, 4600, 22, '#ff8d38');
    },
    (c, t) => {
      let rnd = rand(46);
      c.translate(640, 320);
      c.scale(1.14, 1);
      for (let i = 0; i < 82; i++) {
        c.beginPath();
        c.strokeStyle = i % 4 ? '#ff4f08' : '#ffbe49';
        c.globalAlpha = 0.07 + rnd() * 0.4;
        for (let j = 0; j <= 250; j++) {
          let a = (j * TAU) / 250,
            b = i / 82,
            r =
              190 +
              48 * sin(4 * a + t + b * 3) * b +
              23 * sin(8 * a - t + b * 2) * b +
              46 * cos(3 * a - 2 * t + b * 5) * b +
              15 * sin(49 * a + 3 * t + i) * b;
          c.lineTo(r * cos(a), r * sin(a));
        }
        c.stroke();
      }
      for (let i = 0; i < 3000; i++) {
        let a = rnd() * TAU + t * 0.16,
          d = (rnd() + t * 0.12) % 1,
          r = 178 + pow(d, 3) * 470,
          s = 1 + rnd() * 3;
        c.fillStyle = '#ff8724';
        c.globalAlpha = 1 - d;
        c.fillRect(r * cos(a), r * sin(a), s, s);
      }
      c.globalCompositeOperation = 'source-over';
      c.globalAlpha = 1;
      let g = c.createRadialGradient(0, 0, 70, 0, 0, 190);
      stops(g, ['#090202', '#220400', '#640b00', '#ff5d0011']);
      c.fillStyle = g;
      c.beginPath();
      c.arc(0, 0, 190, 0, TAU);
      c.fill();
    },
  );
  artSource(
    'Portal',
    (c) => {
      glow(c, 600, 300, 590, '#11188b');
      dust(c, 2200, 33, '#57acff');
    },
    (c, t) => {
      c.translate(640, 320);
      c.scale(1.5, 1);
      for (let i = 1; i <= 65; i++) {
        let u = ((i + t * 3) % 65) / 65,
          r = 14 + 590 * u * u;
        c.save();
        c.translate((1 - u) * 110 * cos(5 * u + t), 80 * (1 - u) * sin(6 * u + t));
        c.rotate(t * 0.14 + u * 3);
        c.strokeStyle = i % 6 ? '#008aff' : '#41ffee';
        c.globalAlpha = 0.2 + 0.74 * u;
        c.lineWidth = 1 + u * 2;
        c.beginPath();
        for (let j = 0; j <= 6; j++) c.lineTo(r * cos((j * PI) / 3), r * sin((j * PI) / 3));
        c.stroke();
        c.globalAlpha *= 0.24;
        c.lineWidth = 14;
        c.stroke();
        c.restore();
      }
    },
  );
  artSource(
    'Contours',
    (c) => {
      glow(c, 800, 200, 600, '#0a5138');
      glow(c, 45, 560, 450, '#073e55');
    },
    (c, t) => {
      c.strokeStyle = stops(c.createLinearGradient(0, 0, 1250, 620), [
        '#005caa',
        '#15ebc9',
        '#aaff37',
        '#09d77d',
      ]);
      for (let i = -28; i < 87; i++) {
        c.beginPath();
        for (let x = -3; x <= 1290; x += 5) {
          let u = x * 0.006,
            v = i * 0.084,
            y =
              i * 11 +
              102 * sin(u + v + t * 0.42) +
              62 * cos(1.3 * u - v * 0.8 + t * 0.37) +
              40 * sin(1.6 * u + v + sin(u + v + t * 0.57) * 2);
          c.lineTo(x, y);
        }
        c.lineWidth = i % 6 === 0 ? 3 : 1.5;
        c.globalAlpha = 0.65 + 0.27 * sin(0.15 * i + t);
        c.stroke();
      }
    },
  );
  artSource(
    'Spectrum',
    () => {},
    (c, t) => {
      for (let i = 0; i < 150; i++) {
        let x = i * 9,
          y = 310 + sin(i * 0.1 + t) * 120 + cos(t * 1.3 - i * 0.04) * 97,
          z = 60 + 75 * (1 + cos(i * 0.15 + t * 0.56)),
          col = 'hsl(' + ((i * 2.6 + t * 18 + 280) % 360) + ' 100% 55%)';
        let g = stops(c.createLinearGradient(0, y - z * 1.6, 0, y + z * 1.6), [
          'transparent',
          col,
          'transparent',
        ]);
        c.fillStyle = g;
        c.globalAlpha = 0.55;
        c.fillRect(x, 0, 12, 640);
        c.globalAlpha = 0.9;
        c.fillRect(x, 0, 3, 640);
      }
    },
  );
  artSource(
    'Test Grid',
    (c) => {
      c.fillStyle = '#10161e';
      c.fillRect(0, 0, 1280, 640);
      c.strokeStyle = '#a6b3c2';
      c.lineWidth = 2;
      c.beginPath();
      for (let x = 0; x <= 1280; x += 64) {
        c.moveTo(x, 0);
        c.lineTo(x, 640);
      }
      for (let y = 0; y <= 640; y += 64) {
        c.moveTo(0, y);
        c.lineTo(1280, y);
      }
      c.stroke();
      for (let x of [192, 640, 1088]) {
        c.beginPath();
        c.arc(x, 320, x === 640 ? 254 : 125, 0, TAU);
        c.strokeStyle = '#fff';
        c.lineWidth = 4;
        c.stroke();
      }
      c.strokeStyle = '#41f0d9';
      c.lineWidth = 5;
      c.beginPath();
      c.moveTo(0, 320);
      c.lineTo(1280, 320);
      c.moveTo(640, 0);
      c.lineTo(640, 640);
      c.stroke();
      c.strokeRect(2, 2, 1276, 636);
    },
    () => {},
  );

  LumaForge.addReactiveVisuals(artSource, { dust, glow, stops });
  return paints;
};
