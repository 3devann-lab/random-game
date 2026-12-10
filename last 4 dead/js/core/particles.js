import * as THREE from 'three';
import { getTexture } from './textures.js';
import { rand } from './util.js';

const VS = `
attribute float psize;
attribute vec4 pcolor;
varying vec4 vColor;
uniform float uScale;
#include <fog_pars_vertex>
void main() {
  vColor = pcolor;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = clamp(psize * uScale / max(0.05, -mvPosition.z), 0.0, 512.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const FS = `
uniform sampler2D uMap;
varying vec4 vColor;
#include <fog_pars_fragment>
void main() {
  vec4 tex = texture2D(uMap, gl_PointCoord);
  gl_FragColor = vec4(vColor.rgb * tex.rgb, vColor.a * tex.a);
  if (gl_FragColor.a < 0.004) discard;
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

const _c = new THREE.Color();

class ParticleSystem {
  constructor(scene, max, texName, additive) {
    this.max = max;
    this.count = 0;
    this.pos = new Float32Array(max * 3);
    this.col = new Float32Array(max * 4);
    this.size = new Float32Array(max);
    this.vel = new Float32Array(max * 3);
    this.life = new Float32Array(max);
    this.maxLife = new Float32Array(max);
    this.grav = new Float32Array(max);
    this.drag = new Float32Array(max);
    this.grow = new Float32Array(max);
    this.alpha = new Float32Array(max);
    const g = new THREE.BufferGeometry();
    this.aPos = new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage);
    this.aCol = new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage);
    this.aSize = new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.aPos);
    g.setAttribute('pcolor', this.aCol);
    g.setAttribute('psize', this.aSize);
    g.setDrawRange(0, 0);
    this.uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uMap: { value: null }, uScale: { value: 500 } }]);
    this.uniforms.uMap.value = getTexture(texName);
    this.mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: VS,
      fragmentShader: FS,
      transparent: true,
      depthWrite: false,
      fog: true,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = additive ? 3 : 2;
    scene.add(this.points);
  }

  emit(x, y, z, vx, vy, vz, life, size, hex, a = 1, grav = 0, drag = 0, grow = 0) {
    let i = this.count;
    if (i >= this.max) i = Math.floor(Math.random() * this.max);
    else this.count++;
    const i3 = i * 3, i4 = i * 4;
    this.pos[i3] = x; this.pos[i3 + 1] = y; this.pos[i3 + 2] = z;
    this.vel[i3] = vx; this.vel[i3 + 1] = vy; this.vel[i3 + 2] = vz;
    _c.setHex(hex);
    this.col[i4] = _c.r; this.col[i4 + 1] = _c.g; this.col[i4 + 2] = _c.b; this.col[i4 + 3] = a;
    this.alpha[i] = a;
    this.size[i] = size;
    this.life[i] = life;
    this.maxLife[i] = life;
    this.grav[i] = grav;
    this.drag[i] = drag;
    this.grow[i] = grow;
  }

  update(dt) {
    let n = this.count;
    const P = this.pos, V = this.vel, C = this.col;
    for (let i = 0; i < n; i++) {
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        n--;
        if (i !== n) {
          const a3 = i * 3, b3 = n * 3, a4 = i * 4, b4 = n * 4;
          P[a3] = P[b3]; P[a3 + 1] = P[b3 + 1]; P[a3 + 2] = P[b3 + 2];
          V[a3] = V[b3]; V[a3 + 1] = V[b3 + 1]; V[a3 + 2] = V[b3 + 2];
          C[a4] = C[b4]; C[a4 + 1] = C[b4 + 1]; C[a4 + 2] = C[b4 + 2]; C[a4 + 3] = C[b4 + 3];
          this.size[i] = this.size[n]; this.life[i] = this.life[n]; this.maxLife[i] = this.maxLife[n];
          this.grav[i] = this.grav[n]; this.drag[i] = this.drag[n]; this.grow[i] = this.grow[n]; this.alpha[i] = this.alpha[n];
          i--;
        }
        continue;
      }
      const i3 = i * 3;
      const dr = Math.max(0, 1 - this.drag[i] * dt);
      V[i3] *= dr; V[i3 + 1] = V[i3 + 1] * dr - this.grav[i] * dt; V[i3 + 2] *= dr;
      P[i3] += V[i3] * dt; P[i3 + 1] += V[i3 + 1] * dt; P[i3 + 2] += V[i3 + 2] * dt;
      if (P[i3 + 1] < 0.02 && this.grav[i] > 0) {
        P[i3 + 1] = 0.02;
        V[i3] *= 0.3; V[i3 + 1] = 0; V[i3 + 2] *= 0.3;
      }
      this.size[i] += this.grow[i] * dt;
      const k = this.life[i] / this.maxLife[i];
      C[i * 4 + 3] = this.alpha[i] * Math.min(1, k * 2.2);
    }
    this.count = n;
    this.points.geometry.setDrawRange(0, n);
    this.aPos.needsUpdate = true;
    this.aCol.needsUpdate = true;
    this.aSize.needsUpdate = true;
  }

  clear() {
    this.count = 0;
    this.points.geometry.setDrawRange(0, 0);
  }
}

class DecalPool {
  constructor(scene, texName, max, opts = {}) {
    this.items = [];
    this.next = 0;
    const geo = new THREE.PlaneGeometry(1, 1);
    const mat = new THREE.MeshLambertMaterial({
      map: getTexture(texName),
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
      color: opts.color || 0xffffff,
      emissive: opts.emissive || 0x000000,
      opacity: opts.opacity || 1,
    });
    if (opts.emissive) mat.emissiveMap = getTexture(texName);
    for (let i = 0; i < max; i++) {
      const m = new THREE.Mesh(geo, mat);
      m.visible = false;
      m.renderOrder = 1;
      m.matrixAutoUpdate = true;
      scene.add(m);
      this.items.push(m);
    }
  }
  place(x, y, z, nx, ny, nz, size) {
    const m = this.items[this.next];
    this.next = (this.next + 1) % this.items.length;
    m.visible = true;
    m.position.set(x + nx * 0.015, y + ny * 0.015, z + nz * 0.015);
    m.lookAt(x + nx, y + ny, z + nz);
    m.rotateZ(Math.random() * Math.PI * 2);
    m.scale.set(size, size, size);
    return m;
  }
  clear() {
    for (const m of this.items) m.visible = false;
  }
}

class LightPool {
  constructor(scene, n) {
    this.lights = [];
    for (let i = 0; i < n; i++) {
      const l = new THREE.PointLight(0xffaa55, 0, 12, 1.6);
      l.userData = { t: 0, dur: 1, peak: 0 };
      scene.add(l);
      this.lights.push(l);
    }
    this.i = 0;
  }
  flash(x, y, z, color, intensity, dist, dur) {
    let l = this.lights[0];
    for (const c of this.lights) if (c.userData.t <= 0) { l = c; break; }
    if (l.userData.t > 0) {
      l = this.lights[this.i];
      this.i = (this.i + 1) % this.lights.length;
    }
    l.position.set(x, y, z);
    l.color.setHex(color);
    l.distance = dist;
    l.userData.t = dur;
    l.userData.dur = dur;
    l.userData.peak = intensity;
    l.intensity = intensity;
  }
  update(dt) {
    for (const l of this.lights) {
      const u = l.userData;
      if (u.t > 0) {
        u.t -= dt;
        l.intensity = u.t > 0 ? u.peak * (u.t / u.dur) : 0;
      }
    }
  }
}

export class Effects {
  constructor(scene, quality = 1) {
    this.scene = scene;
    this.q = quality;
    this.normal = new ParticleSystem(scene, 2500, 'smoke', false);
    this.add = new ParticleSystem(scene, 2000, 'glow', true);
    this.blood = new DecalPool(scene, 'blood', 70, { color: 0xbbbbbb });
    this.holes = new DecalPool(scene, 'bullethole', 70);
    this.scorch = new DecalPool(scene, 'scorch', 16);
    this.lights = new LightPool(scene, 3);
    this.collision = null;
    const tg = new THREE.BufferGeometry();
    this.trPos = new Float32Array(64 * 6);
    this.trCol = new Float32Array(64 * 6);
    this.trA = new THREE.BufferAttribute(this.trPos, 3).setUsage(THREE.DynamicDrawUsage);
    this.trC = new THREE.BufferAttribute(this.trCol, 3).setUsage(THREE.DynamicDrawUsage);
    tg.setAttribute('position', this.trA);
    tg.setAttribute('color', this.trC);
    tg.setDrawRange(0, 0);
    this.tracerLines = new THREE.LineSegments(tg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: true }));
    this.tracerLines.frustumCulled = false;
    scene.add(this.tracerLines);
    this.tracers = [];
    this.flashes = [];
    const fm = new THREE.SpriteMaterial({ map: getTexture('glow'), color: 0xffcc77, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
    for (let i = 0; i < 8; i++) {
      const s = new THREE.Sprite(fm);
      s.visible = false;
      s.userData.t = 0;
      scene.add(s);
      this.flashes.push(s);
    }
    this.rainOn = false;
    this.rain = null;
  }

  setScale(px) {
    this.normal.uniforms.uScale.value = px;
    this.add.uniforms.uScale.value = px;
  }

  groundY(x, z, y = 3) {
    return this.collision ? this.collision.groundAt(x, z, y, 0.05) : 0;
  }

  bloodSpray(x, y, z, dx, dy, dz, amount = 1) {
    const n = Math.round(10 * amount * this.q) + 3;
    for (let i = 0; i < n; i++) {
      const s = rand(2, 6);
      this.normal.emit(x, y, z, dx * s + rand(-1.5, 1.5), dy * s + rand(-0.5, 2.5), dz * s + rand(-1.5, 1.5), rand(0.3, 0.8), rand(0.06, 0.18), Math.random() < 0.5 ? 0x7a0606 : 0x500303, 0.95, 9, 1.5, 0.1);
    }
    for (let i = 0; i < Math.ceil(3 * amount); i++) this.normal.emit(x, y, z, rand(-1, 1), rand(0, 1), rand(-1, 1), rand(0.25, 0.5), rand(0.25, 0.45), 0x6a0505, 0.55, 0, 3, 0.8);
    if (Math.random() < 0.6 * amount) {
      const gx = x + dx * rand(0.5, 2), gz = z + dz * rand(0.5, 2);
      this.blood.place(gx, this.groundY(gx, gz, y) + 0.005, gz, 0, 1, 0, rand(0.6, 1.4) * Math.min(1.8, amount + 0.3));
    }
  }

  gib(x, y, z) {
    for (let i = 0; i < 14 * this.q + 4; i++) this.normal.emit(x, y, z, rand(-3, 3), rand(1, 5), rand(-3, 3), rand(0.6, 1.2), rand(0.08, 0.2), 0x5a0606, 1, 12, 0.5, 0);
    this.bloodSpray(x, y, z, 0, 1, 0, 1.6);
  }

  impact(x, y, z, nx, ny, nz, kind = 'hard') {
    const n = Math.round(6 * this.q) + 2;
    if (kind !== 'soft') for (let i = 0; i < n; i++) this.add.emit(x, y, z, nx * rand(1, 4) + rand(-2, 2), ny * rand(1, 4) + rand(0, 3), nz * rand(1, 4) + rand(-2, 2), rand(0.1, 0.3), rand(0.03, 0.07), 0xffcc66, 1, 12, 1, 0);
    for (let i = 0; i < 3; i++) this.normal.emit(x + nx * 0.05, y + ny * 0.05, z + nz * 0.05, nx * rand(0.3, 1) + rand(-0.3, 0.3), ny * rand(0.3, 1) + rand(0, 0.5), nz * rand(0.3, 1) + rand(-0.3, 0.3), rand(0.4, 0.9), rand(0.15, 0.3), 0x8a8a80, 0.35, 0, 2, 0.6);
    this.holes.place(x, y, z, nx, ny, nz, rand(0.08, 0.14));
  }

  muzzle(x, y, z, big = 1) {
    const s = this.flashes.find((f) => !f.visible) || this.flashes[0];
    s.visible = true;
    s.position.set(x, y, z);
    s.scale.setScalar(0.6 * big);
    s.material.rotation = Math.random() * 6;
    s.userData.t = 0.05;
    this.lights.flash(x, y, z, 0xffbb66, 6 * big, 9, 0.06);
  }

  tracer(x0, y0, z0, x1, y1, z1, color = 0xffd890) {
    if (this.tracers.length >= 64) this.tracers.shift();
    const d = Math.hypot(x1 - x0, y1 - y0, z1 - z0);
    this.tracers.push({ x0, y0, z0, x1, y1, z1, d, t: 0, life: Math.max(0.05, d / 320), color });
  }

  explosion(x, y, z, scale = 1) {
    this.lights.flash(x, y + 1, z, 0xff8833, 40 * scale, 22 * scale, 0.45);
    const n = Math.round(40 * scale * this.q) + 10;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, u = Math.random();
      const sp = rand(2, 9) * scale;
      this.add.emit(x, y + 0.5, z, Math.cos(a) * sp * (1 - u * 0.5), rand(1, 7) * scale, Math.sin(a) * sp * (1 - u * 0.5), rand(0.25, 0.7), rand(0.5, 1.4) * scale, Math.random() < 0.5 ? 0xff9a30 : 0xffd060, 1, -1, 2.5, 1.5);
    }
    for (let i = 0; i < 20 * scale * this.q + 6; i++) this.normal.emit(x + rand(-1, 1), y + rand(0.3, 1.5), z + rand(-1, 1), rand(-1.5, 1.5), rand(1, 3.5), rand(-1.5, 1.5), rand(1.5, 3.5), rand(1, 2) * scale, 0x2a2826, 0.55, -0.4, 0.6, 1.2);
    for (let i = 0; i < 16 * this.q + 4; i++) this.normal.emit(x, y + 0.3, z, rand(-7, 7), rand(3, 10), rand(-7, 7), rand(0.8, 1.6), rand(0.05, 0.14), 0x1a1a1a, 1, 14, 0.2, 0);
    this.scorch.place(x, this.groundY(x, z, y + 1) + 0.01, z, 0, 1, 0, 4 * scale);
  }

  fire(x, y, z, r, dt, intensity = 1) {
    const n = r * r * 14 * dt * this.q * intensity;
    let k = Math.floor(n) + (Math.random() < n % 1 ? 1 : 0);
    while (k-- > 0) {
      const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * r;
      this.add.emit(x + Math.cos(a) * d, y + 0.05, z + Math.sin(a) * d, rand(-0.3, 0.3), rand(1.2, 3), rand(-0.3, 0.3), rand(0.35, 0.8), rand(0.35, 0.8), Math.random() < 0.6 ? 0xff7a20 : 0xffc040, 0.9, -0.5, 0.5, -0.4);
      if (Math.random() < 0.15) this.normal.emit(x + Math.cos(a) * d, y + 1.2, z + Math.sin(a) * d, rand(-0.3, 0.3), rand(1, 2), rand(-0.3, 0.3), rand(1.2, 2.5), rand(0.6, 1.2), 0x1e1c1a, 0.35, -0.2, 0.3, 0.8);
    }
  }

  burnOn(x, y, z, dt) {
    if (Math.random() < dt * 20 * this.q) this.add.emit(x + rand(-0.3, 0.3), y + rand(0, 1.6), z + rand(-0.3, 0.3), 0, rand(1, 2), 0, rand(0.2, 0.5), rand(0.3, 0.6), 0xff8a30, 0.9, -0.5, 0.5, -0.5);
  }

  acidBubbles(x, y, z, r, dt) {
    const n = r * r * 4 * dt * this.q;
    let k = Math.floor(n) + (Math.random() < n % 1 ? 1 : 0);
    while (k-- > 0) {
      const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * r;
      this.add.emit(x + Math.cos(a) * d, y + 0.05, z + Math.sin(a) * d, 0, rand(0.3, 1), 0, rand(0.3, 0.7), rand(0.08, 0.2), 0x88ff33, 0.8, 0, 0.5, 0);
    }
  }

  vomit(x, y, z, dx, dy, dz) {
    for (let i = 0; i < 10 * this.q + 4; i++) {
      const s = rand(4, 9);
      this.normal.emit(x, y, z, dx * s + rand(-1, 1), dy * s + rand(-0.5, 1.5), dz * s + rand(-1, 1), rand(0.4, 0.8), rand(0.12, 0.3), Math.random() < 0.5 ? 0x7a8a1a : 0x5a6a10, 0.95, 8, 0.8, 0.4);
    }
  }

  splash(x, y, z, hex, n = 20, spd = 4) {
    for (let i = 0; i < n * this.q + 4; i++) this.normal.emit(x, y, z, rand(-spd, spd), rand(1, spd * 1.4), rand(-spd, spd), rand(0.4, 0.9), rand(0.12, 0.3), hex, 0.95, 10, 0.6, 0.3);
  }

  glowBurst(x, y, z, hex, n = 12) {
    for (let i = 0; i < n * this.q + 3; i++) this.add.emit(x, y, z, rand(-2, 2), rand(0, 3), rand(-2, 2), rand(0.2, 0.6), rand(0.1, 0.3), hex, 0.9, 4, 1, 0);
  }

  smokeCloud(x, y, z, hex = 0x55524e, n = 26, r = 2) {
    for (let i = 0; i < n * this.q + 6; i++) this.normal.emit(x + rand(-r, r) * 0.5, y + rand(0, 1.5), z + rand(-r, r) * 0.5, rand(-0.6, 0.6), rand(0.1, 0.6), rand(-0.6, 0.6), rand(4, 8), rand(1.5, 3), hex, 0.55, -0.02, 0.3, 0.4);
  }

  dust(x, y, z, n = 8) {
    for (let i = 0; i < n * this.q + 2; i++) this.normal.emit(x + rand(-0.5, 0.5), y, z + rand(-0.5, 0.5), rand(-1.5, 1.5), rand(0.2, 1), rand(-1.5, 1.5), rand(0.6, 1.4), rand(0.4, 0.9), 0x6a6258, 0.35, 0, 1.2, 0.8);
  }

  setRain(on, scene) {
    this.rainOn = on;
    if (on && !this.rain) {
      const N = 1400;
      const g = new THREE.BufferGeometry();
      const p = new Float32Array(N * 6);
      for (let i = 0; i < N; i++) {
        const x = rand(-25, 25), y = rand(0, 20), z = rand(-25, 25);
        p.set([x, y, z, x + 0.03, y + 0.55, z + 0.03], i * 6);
      }
      g.setAttribute('position', new THREE.BufferAttribute(p, 3).setUsage(THREE.DynamicDrawUsage));
      this.rain = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x8090a0, transparent: true, opacity: 0.35, depthWrite: false }));
      this.rain.frustumCulled = false;
      scene.add(this.rain);
    }
    if (this.rain) this.rain.visible = on;
  }

  update(dt, camPos) {
    this.normal.update(dt);
    this.add.update(dt);
    this.lights.update(dt);
    for (const s of this.flashes) {
      if (!s.visible) continue;
      s.userData.t -= dt;
      if (s.userData.t <= 0) s.visible = false;
    }
    let k = 0;
    const P = this.trPos, C = this.trCol;
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const tr = this.tracers[i];
      tr.t += dt;
      if (tr.t >= tr.life) {
        this.tracers.splice(i, 1);
        continue;
      }
      const f0 = Math.min(1, tr.t / tr.life), len = Math.min(1, 5 / Math.max(0.1, tr.d));
      const a = Math.max(0, f0 - len * 0.5), b = Math.min(1, f0 + len * 0.5);
      const o = k * 6;
      P[o] = tr.x0 + (tr.x1 - tr.x0) * a; P[o + 1] = tr.y0 + (tr.y1 - tr.y0) * a; P[o + 2] = tr.z0 + (tr.z1 - tr.z0) * a;
      P[o + 3] = tr.x0 + (tr.x1 - tr.x0) * b; P[o + 4] = tr.y0 + (tr.y1 - tr.y0) * b; P[o + 5] = tr.z0 + (tr.z1 - tr.z0) * b;
      _c.setHex(tr.color);
      C[o] = _c.r * 0.2; C[o + 1] = _c.g * 0.2; C[o + 2] = _c.b * 0.2;
      C[o + 3] = _c.r; C[o + 4] = _c.g; C[o + 5] = _c.b;
      k++;
    }
    this.tracerLines.geometry.setDrawRange(0, k * 2);
    this.trA.needsUpdate = true;
    this.trC.needsUpdate = true;
    if (this.rain && this.rainOn && camPos) {
      const pa = this.rain.geometry.attributes.position;
      const arr = pa.array;
      const fall = 18 * dt;
      for (let i = 0; i < arr.length; i += 6) {
        arr[i + 1] -= fall;
        arr[i + 4] -= fall;
        let x = arr[i], z = arr[i + 2];
        if (arr[i + 1] < camPos.y - 4 || Math.abs(x - camPos.x) > 25 || Math.abs(z - camPos.z) > 25) {
          x = camPos.x + rand(-25, 25);
          z = camPos.z + rand(-25, 25);
          const y = camPos.y + rand(6, 16);
          arr[i] = x; arr[i + 1] = y; arr[i + 2] = z;
          arr[i + 3] = x + 0.03; arr[i + 4] = y + 0.55; arr[i + 5] = z + 0.03;
        }
      }
      pa.needsUpdate = true;
    }
  }

  clear() {
    this.normal.clear();
    this.add.clear();
    this.blood.clear();
    this.holes.clear();
    this.scorch.clear();
    this.tracers.length = 0;
  }
}
