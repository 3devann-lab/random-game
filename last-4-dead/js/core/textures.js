import * as THREE from 'three';
import { mulberry32 } from './util.js';

const cache = new Map();
let maxAniso = 4;
export function setAnisotropy(n) {
  maxAniso = Math.min(8, n || 1);
}

function mk(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

function finish(c, { repeat = true, srgb = true } = {}) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = maxAniso;
  t.needsUpdate = true;
  return t;
}

function noise(ctx, w, h, amt, rnd, mono = true) {
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (rnd() - 0.5) * amt;
    if (mono) {
      d[i] += n;
      d[i + 1] += n;
      d[i + 2] += n;
    } else {
      d[i] += (rnd() - 0.5) * amt;
      d[i + 1] += (rnd() - 0.5) * amt;
      d[i + 2] += (rnd() - 0.5) * amt;
    }
  }
  ctx.putImageData(img, 0, 0);
}

function blotches(ctx, w, h, n, color, rmin, rmax, alpha, rnd) {
  for (let i = 0; i < n; i++) {
    const x = rnd() * w, y = rnd() * h, r = rmin + rnd() * (rmax - rmin);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color.replace('A', alpha));
    g.addColorStop(1, color.replace('A', 0));
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
}

function radial(size, stops) {
  const [c, ctx] = mk(size, size);
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [o, col] of stops) g.addColorStop(o, col);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return c;
}

const builders = {
  asphalt() {
    const r = mulberry32(11);
    const [c, ctx] = mk(256, 256);
    ctx.fillStyle = '#2b2b2e';
    ctx.fillRect(0, 0, 256, 256);
    blotches(ctx, 256, 256, 30, 'rgba(10,10,12,A)', 10, 40, 0.35, r);
    blotches(ctx, 256, 256, 14, 'rgba(70,70,72,A)', 6, 22, 0.2, r);
    ctx.strokeStyle = 'rgba(12,12,14,0.7)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      let x = r() * 256, y = r() * 256;
      ctx.moveTo(x, y);
      for (let k = 0; k < 6; k++) {
        x += (r() - 0.5) * 40;
        y += (r() - 0.5) * 40;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    noise(ctx, 256, 256, 26, r);
    return finish(c);
  },
  road() {
    const r = mulberry32(12);
    const [c, ctx] = mk(256, 512);
    ctx.fillStyle = '#2a2a2d';
    ctx.fillRect(0, 0, 256, 512);
    blotches(ctx, 256, 512, 40, 'rgba(8,8,10,A)', 10, 50, 0.35, r);
    ctx.fillStyle = 'rgba(205,170,40,0.85)';
    for (let y = 0; y < 512; y += 128) ctx.fillRect(122, y + 20, 12, 70);
    ctx.fillStyle = 'rgba(220,220,215,0.7)';
    ctx.fillRect(10, 0, 7, 512);
    ctx.fillRect(239, 0, 7, 512);
    blotches(ctx, 256, 512, 20, 'rgba(15,15,16,A)', 8, 30, 0.5, r);
    noise(ctx, 256, 512, 28, r);
    return finish(c);
  },
  sidewalk() {
    const r = mulberry32(13);
    const [c, ctx] = mk(256, 256);
    ctx.fillStyle = '#6c6a66';
    ctx.fillRect(0, 0, 256, 256);
    blotches(ctx, 256, 256, 20, 'rgba(40,38,35,A)', 10, 40, 0.3, r);
    ctx.strokeStyle = 'rgba(30,30,30,0.8)';
    ctx.lineWidth = 3;
    for (let i = 0; i <= 256; i += 128) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 256); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(256, i); ctx.stroke();
    }
    noise(ctx, 256, 256, 30, r);
    return finish(c);
  },
  concrete() {
    const r = mulberry32(14);
    const [c, ctx] = mk(256, 256);
    ctx.fillStyle = '#7d7b77';
    ctx.fillRect(0, 0, 256, 256);
    blotches(ctx, 256, 256, 36, 'rgba(50,48,45,A)', 10, 50, 0.25, r);
    blotches(ctx, 256, 256, 10, 'rgba(60,40,30,A)', 4, 16, 0.25, r);
    ctx.fillStyle = 'rgba(40,40,40,0.25)';
    for (let i = 0; i < 6; i++) ctx.fillRect(r() * 256, 0, 1 + r() * 2, 256);
    noise(ctx, 256, 256, 34, r);
    return finish(c);
  },
  brick() {
    const r = mulberry32(15);
    const [c, ctx] = mk(256, 256);
    ctx.fillStyle = '#3d3a36';
    ctx.fillRect(0, 0, 256, 256);
    const bh = 16, bw = 42;
    for (let row = 0; row < 256 / bh; row++) {
      const off = row % 2 ? bw / 2 : 0;
      for (let x = -bw; x < 256 + bw; x += bw) {
        const v = 0.75 + r() * 0.35;
        ctx.fillStyle = `rgb(${(118 * v) | 0},${(52 * v) | 0},${(40 * v) | 0})`;
        ctx.fillRect(x + off + 2, row * bh + 2, bw - 4, bh - 4);
      }
    }
    blotches(ctx, 256, 256, 18, 'rgba(15,12,10,A)', 10, 40, 0.35, r);
    noise(ctx, 256, 256, 24, r);
    return finish(c);
  },
  grass() {
    const r = mulberry32(16);
    const [c, ctx] = mk(256, 256);
    ctx.fillStyle = '#2c3a1f';
    ctx.fillRect(0, 0, 256, 256);
    blotches(ctx, 256, 256, 40, 'rgba(60,72,30,A)', 10, 40, 0.4, r);
    blotches(ctx, 256, 256, 30, 'rgba(25,22,12,A)', 8, 30, 0.4, r);
    for (let i = 0; i < 1800; i++) {
      const x = r() * 256, y = r() * 256;
      const g = 60 + r() * 60;
      ctx.strokeStyle = `rgba(${(g * 0.55) | 0},${g | 0},${(g * 0.3) | 0},0.7)`;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (r() - 0.5) * 3, y - 3 - r() * 5);
      ctx.stroke();
    }
    noise(ctx, 256, 256, 20, r);
    return finish(c);
  },
  dirt() {
    const r = mulberry32(17);
    const [c, ctx] = mk(256, 256);
    ctx.fillStyle = '#4a3b2a';
    ctx.fillRect(0, 0, 256, 256);
    blotches(ctx, 256, 256, 40, 'rgba(30,22,14,A)', 10, 40, 0.4, r);
    blotches(ctx, 256, 256, 30, 'rgba(100,84,60,A)', 6, 20, 0.25, r);
    for (let i = 0; i < 400; i++) {
      const v = 60 + r() * 80;
      ctx.fillStyle = `rgba(${v | 0},${(v * 0.85) | 0},${(v * 0.65) | 0},0.8)`;
      ctx.fillRect(r() * 256, r() * 256, 1 + r() * 3, 1 + r() * 2);
    }
    noise(ctx, 256, 256, 30, r);
    return finish(c);
  },
  wood() {
    const r = mulberry32(18);
    const [c, ctx] = mk(256, 256);
    const pw = 32;
    for (let x = 0; x < 256; x += pw) {
      const v = 0.75 + r() * 0.3;
      ctx.fillStyle = `rgb(${(110 * v) | 0},${(78 * v) | 0},${(48 * v) | 0})`;
      ctx.fillRect(x, 0, pw, 256);
      ctx.strokeStyle = 'rgba(30,20,10,0.25)';
      for (let k = 0; k < 8; k++) {
        ctx.beginPath();
        const xx = x + r() * pw;
        ctx.moveTo(xx, 0);
        ctx.bezierCurveTo(xx + 4, 80, xx - 4, 170, xx + 2, 256);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(20,12,6,0.8)';
      ctx.fillRect(x, 0, 2, 256);
    }
    noise(ctx, 256, 256, 18, r);
    return finish(c);
  },
  metal() {
    const r = mulberry32(19);
    const [c, ctx] = mk(128, 128);
    ctx.fillStyle = '#6a6d70';
    ctx.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 128; y++) {
      ctx.fillStyle = `rgba(255,255,255,${r() * 0.06})`;
      ctx.fillRect(0, y, 128, 1);
    }
    blotches(ctx, 128, 128, 10, 'rgba(90,50,20,A)', 6, 20, 0.3, r);
    noise(ctx, 128, 128, 14, r);
    return finish(c);
  },
  corrugated() {
    const r = mulberry32(20);
    const [c, ctx] = mk(128, 128);
    for (let x = 0; x < 128; x++) {
      const v = 0.6 + 0.4 * Math.sin((x / 128) * Math.PI * 16);
      ctx.fillStyle = `rgb(${(120 * v) | 0},${(122 * v) | 0},${(118 * v) | 0})`;
      ctx.fillRect(x, 0, 1, 128);
    }
    blotches(ctx, 128, 128, 12, 'rgba(110,55,20,A)', 6, 26, 0.45, r);
    noise(ctx, 128, 128, 16, r);
    return finish(c);
  },
  roof() {
    const r = mulberry32(21);
    const [c, ctx] = mk(256, 256);
    ctx.fillStyle = '#2a2624';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 16) {
      const off = (y / 16) % 2 ? 16 : 0;
      for (let x = -32; x < 256; x += 32) {
        const v = 0.7 + r() * 0.4;
        ctx.fillStyle = `rgb(${(58 * v) | 0},${(48 * v) | 0},${(44 * v) | 0})`;
        ctx.fillRect(x + off + 1, y + 1, 30, 14);
      }
    }
    noise(ctx, 256, 256, 20, r);
    return finish(c);
  },
  tile() {
    const r = mulberry32(22);
    const [c, ctx] = mk(256, 256);
    for (let y = 0; y < 256; y += 32)
      for (let x = 0; x < 256; x += 32) {
        const v = ((x + y) / 32) % 2 ? 0.75 : 0.95;
        ctx.fillStyle = `rgb(${(150 * v) | 0},${(148 * v) | 0},${(140 * v) | 0})`;
        ctx.fillRect(x, y, 32, 32);
      }
    blotches(ctx, 256, 256, 20, 'rgba(40,30,20,A)', 10, 40, 0.3, r);
    noise(ctx, 256, 256, 20, r);
    return finish(c);
  },
  plaster() {
    const r = mulberry32(23);
    const [c, ctx] = mk(256, 256);
    ctx.fillStyle = '#8a8270';
    ctx.fillRect(0, 0, 256, 256);
    blotches(ctx, 256, 256, 30, 'rgba(60,50,35,A)', 10, 60, 0.3, r);
    blotches(ctx, 256, 256, 6, 'rgba(90,20,15,A)', 5, 20, 0.35, r);
    noise(ctx, 256, 256, 20, r);
    return finish(c);
  },
  crate() {
    const r = mulberry32(24);
    const [c, ctx] = mk(128, 128);
    ctx.fillStyle = '#7a5a34';
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = '#4b351c';
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, 118, 118);
    ctx.beginPath();
    ctx.moveTo(10, 10);
    ctx.lineTo(118, 118);
    ctx.stroke();
    noise(ctx, 128, 128, 24, r);
    return finish(c);
  },
  hazard() {
    const [c, ctx] = mk(128, 128);
    ctx.fillStyle = '#d8b21a';
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = '#151515';
    for (let i = -128; i < 256; i += 32) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 16, 0);
      ctx.lineTo(i + 16 + 128, 128);
      ctx.lineTo(i + 128, 128);
      ctx.fill();
    }
    noise(ctx, 128, 128, 20, mulberry32(25));
    return finish(c);
  },
  helipad() {
    const [c, ctx] = mk(256, 256);
    ctx.fillStyle = '#3a3c3e';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#d9d9d0';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(128, 128, 104, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#d9d9d0';
    ctx.fillRect(84, 66, 20, 124);
    ctx.fillRect(152, 66, 20, 124);
    ctx.fillRect(84, 118, 88, 20);
    noise(ctx, 256, 256, 24, mulberry32(26));
    return finish(c, { repeat: false });
  },
  water() {
    const r = mulberry32(27);
    const [c, ctx] = mk(256, 256);
    ctx.fillStyle = '#0b1a22';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 300; i++) {
      ctx.strokeStyle = `rgba(120,160,180,${0.05 + r() * 0.1})`;
      const x = r() * 256, y = r() * 256;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + 8, y - 2, x + 16, y);
      ctx.stroke();
    }
    return finish(c);
  },
  grime() {
    const r = mulberry32(28);
    const [c, ctx] = mk(128, 128);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 128, 128);
    blotches(ctx, 128, 128, 14, 'rgba(110,10,8,A)', 6, 22, 0.75, r);
    blotches(ctx, 128, 128, 18, 'rgba(60,50,40,A)', 8, 26, 0.45, r);
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = `rgba(90,8,6,${0.4 + r() * 0.5})`;
      ctx.fillRect(r() * 128, r() * 128, 1 + r() * 2, 3 + r() * 10);
    }
    noise(ctx, 128, 128, 30, r);
    return finish(c);
  },
  cloth() {
    const r = mulberry32(29);
    const [c, ctx] = mk(64, 64);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 64, 64);
    for (let y = 0; y < 64; y += 2) {
      ctx.fillStyle = 'rgba(0,0,0,0.06)';
      ctx.fillRect(0, y, 64, 1);
    }
    noise(ctx, 64, 64, 22, r);
    return finish(c);
  },
  blood() {
    const r = mulberry32(30);
    const [c, ctx] = mk(128, 128);
    for (let i = 0; i < 22; i++) {
      const a = r() * Math.PI * 2, d = r() * 40;
      const x = 64 + Math.cos(a) * d, y = 64 + Math.sin(a) * d, rad = 4 + r() * (22 - d * 0.35);
      ctx.fillStyle = `rgba(${90 + r() * 40},${r() * 10},${r() * 8},${0.75 + r() * 0.25})`;
      ctx.beginPath();
      ctx.arc(x, y, Math.max(2, rad), 0, Math.PI * 2);
      ctx.fill();
    }
    return finish(c, { repeat: false });
  },
  scorch() {
    return finish(radial(128, [[0, 'rgba(5,5,5,0.95)'], [0.5, 'rgba(15,12,10,0.7)'], [1, 'rgba(20,20,20,0)']]), { repeat: false });
  },
  bullethole() {
    return finish(radial(32, [[0, 'rgba(0,0,0,1)'], [0.35, 'rgba(10,10,10,0.9)'], [0.6, 'rgba(40,40,40,0.4)'], [1, 'rgba(0,0,0,0)']]), { repeat: false });
  },
  glow() {
    return finish(radial(64, [[0, 'rgba(255,255,255,1)'], [0.25, 'rgba(255,255,255,0.6)'], [0.6, 'rgba(255,255,255,0.12)'], [1, 'rgba(255,255,255,0)']]), { repeat: false });
  },
  smoke() {
    const r = mulberry32(31);
    const [c, ctx] = mk(64, 64);
    for (let i = 0; i < 18; i++) {
      const x = 20 + r() * 24, y = 20 + r() * 24, rad = 10 + r() * 14;
      const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
      g.addColorStop(0, 'rgba(255,255,255,0.22)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 64, 64);
    }
    return finish(c, { repeat: false });
  },
  acid() {
    return finish(radial(128, [[0, 'rgba(170,255,60,0.85)'], [0.55, 'rgba(110,220,30,0.55)'], [0.85, 'rgba(60,140,20,0.25)'], [1, 'rgba(40,90,10,0)']]), { repeat: false });
  },
  bile() {
    return finish(radial(128, [[0, 'rgba(160,190,40,0.8)'], [0.6, 'rgba(110,140,20,0.45)'], [1, 'rgba(80,100,10,0)']]), { repeat: false });
  },
  stars() {
    const r = mulberry32(32);
    const [c, ctx] = mk(16, 16);
    const g = ctx.createRadialGradient(8, 8, 0, 8, 8, 8);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 16, 16);
    r();
    return finish(c, { repeat: false });
  },
  corn() {
    const r = mulberry32(33);
    const [c, ctx] = mk(128, 256);
    ctx.clearRect(0, 0, 128, 256);
    for (let i = 0; i < 9; i++) {
      const x = 8 + r() * 112;
      ctx.strokeStyle = `rgb(${70 + r() * 30},${80 + r() * 30},${30 + r() * 15})`;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(x, 256);
      ctx.lineTo(x + (r() - 0.5) * 10, 10 + r() * 30);
      ctx.stroke();
      for (let k = 0; k < 7; k++) {
        const y = 60 + r() * 180;
        ctx.strokeStyle = `rgb(${80 + r() * 40},${95 + r() * 40},${35 + r() * 20})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(x, y);
        const dir = r() < 0.5 ? -1 : 1;
        ctx.quadraticCurveTo(x + dir * 20, y - 20, x + dir * (30 + r() * 20), y + 10 + r() * 20);
        ctx.stroke();
      }
    }
    return finish(c, { repeat: false });
  },
  foliage() {
    const r = mulberry32(34);
    const [c, ctx] = mk(128, 128);
    ctx.fillStyle = '#1f2c17';
    ctx.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 260; i++) {
      const g = 40 + r() * 50;
      ctx.fillStyle = `rgba(${(g * 0.6) | 0},${g | 0},${(g * 0.35) | 0},0.8)`;
      ctx.beginPath();
      ctx.ellipse(r() * 128, r() * 128, 2 + r() * 4, 1 + r() * 3, r() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    return finish(c);
  },
  chainlink() {
    const [c, ctx] = mk(64, 64);
    ctx.clearRect(0, 0, 64, 64);
    ctx.strokeStyle = 'rgba(170,175,180,1)';
    ctx.lineWidth = 2;
    for (let i = -64; i < 128; i += 16) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + 64, 64); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(i + 64, 0); ctx.lineTo(i, 64); ctx.stroke();
    }
    return finish(c);
  },
  bark() {
    const r = mulberry32(35);
    const [c, ctx] = mk(64, 128);
    ctx.fillStyle = '#3a2c20';
    ctx.fillRect(0, 0, 64, 128);
    for (let i = 0; i < 30; i++) {
      ctx.fillStyle = `rgba(15,10,6,${0.3 + r() * 0.4})`;
      ctx.fillRect(r() * 64, 0, 1 + r() * 3, 128);
    }
    noise(ctx, 64, 128, 24, r);
    return finish(c);
  },
};

export function getTexture(name) {
  if (cache.has(name)) return cache.get(name);
  const b = builders[name];
  if (!b) throw new Error('Unknown texture ' + name);
  const t = b();
  cache.set(name, t);
  return t;
}

export function facadeTextures(seed, wall = '#5a5450', lit = 0.25, floors = 4, cols = 4) {
  const key = 'facade:' + seed + wall + lit + floors + cols;
  if (cache.has(key)) return cache.get(key);
  const r = mulberry32(seed);
  const W = 256, H = 256;
  const [c, ctx] = mk(W, H);
  const [e, ectx] = mk(W, H);
  ctx.fillStyle = wall;
  ctx.fillRect(0, 0, W, H);
  blotches(ctx, W, H, 26, 'rgba(20,18,16,A)', 10, 50, 0.3, r);
  ectx.fillStyle = '#000';
  ectx.fillRect(0, 0, W, H);
  const fh = H / floors, cw = W / cols;
  for (let f = 0; f < floors; f++) {
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(0, f * fh + fh - 4, W, 3);
    for (let k = 0; k < cols; k++) {
      const x = k * cw + cw * 0.2, y = f * fh + fh * 0.22, w = cw * 0.6, h = fh * 0.55;
      ctx.fillStyle = '#222';
      ctx.fillRect(x - 3, y - 3, w + 6, h + 6);
      const isLit = r() < lit;
      const broken = r() < 0.15;
      if (isLit) {
        const warm = r() < 0.7;
        const col = warm ? `rgb(${200 + r() * 40},${150 + r() * 40},${70 + r() * 30})` : `rgb(${120 + r() * 30},${150 + r() * 30},${170 + r() * 40})`;
        ctx.fillStyle = col;
        ctx.fillRect(x, y, w, h);
        ectx.fillStyle = col;
        ectx.fillRect(x, y, w, h);
        if (r() < 0.5) {
          ctx.fillStyle = 'rgba(30,20,10,0.6)';
          ctx.fillRect(x, y, w * (0.2 + r() * 0.5), h);
          ectx.fillStyle = 'rgba(0,0,0,0.7)';
          ectx.fillRect(x, y, w * 0.4, h);
        }
      } else {
        const v = 14 + r() * 18;
        ctx.fillStyle = `rgb(${v},${v + 4},${v + 10})`;
        ctx.fillRect(x, y, w, h);
        ctx.fillStyle = 'rgba(120,140,160,0.12)';
        ctx.fillRect(x, y, w * 0.5, h * 0.4);
        if (broken) {
          ctx.strokeStyle = 'rgba(200,200,200,0.35)';
          ctx.beginPath();
          ctx.moveTo(x + w * r(), y);
          ctx.lineTo(x + w * r(), y + h);
          ctx.stroke();
        }
      }
      ctx.fillStyle = '#2a2826';
      ctx.fillRect(x + w / 2 - 1, y, 2, h);
      ctx.fillRect(x, y + h / 2 - 1, w, 2);
    }
  }
  noise(ctx, W, H, 22, r);
  const res = { map: finish(c), emissive: finish(e) };
  cache.set(key, res);
  return res;
}

export function textTexture(text, { w = 512, h = 128, bg = 'rgba(0,0,0,0)', color = '#c22', font = 'bold 64px Impact, sans-serif', drip = false, seed = 1 } = {}) {
  const key = 'text:' + text + w + h + bg + color + font + drip;
  if (cache.has(key)) return cache.get(key);
  const r = mulberry32(seed);
  const [c, ctx] = mk(w, h);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.rotate((r() - 0.5) * 0.06);
  ctx.fillText(text, 0, 0);
  ctx.restore();
  if (drip) {
    ctx.fillStyle = color;
    for (let i = 0; i < 16; i++) {
      const x = w * 0.15 + r() * w * 0.7;
      ctx.fillRect(x, h * 0.55, 2 + r() * 2, r() * h * 0.4);
    }
  }
  const t = finish(c, { repeat: false });
  cache.set(key, t);
  return t;
}

export function labelCanvas(text, color = '#fff', sub = '') {
  const [c, ctx] = mk(256, 64);
  ctx.font = 'bold 26px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 5;
  ctx.strokeStyle = 'rgba(0,0,0,0.85)';
  ctx.strokeText(text, 128, sub ? 22 : 32);
  ctx.fillStyle = color;
  ctx.fillText(text, 128, sub ? 22 : 32);
  if (sub) {
    ctx.font = 'bold 18px Arial, sans-serif';
    ctx.strokeText(sub, 128, 48);
    ctx.fillStyle = '#ddd';
    ctx.fillText(sub, 128, 48);
  }
  return c;
}
