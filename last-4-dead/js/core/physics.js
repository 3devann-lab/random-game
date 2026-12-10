import { clamp } from './util.js';

const CELL = 6;
const OFF = 4096;

export class CollisionWorld {
  constructor() {
    this.boxes = [];
    this.grid = new Map();
    this.stamp = 1;
    this.built = false;
    this._q = [];
    this.hit = { t: 0, nx: 0, ny: 0, nz: 0, box: null };
  }

  addBox(cx, y0, cz, w, h, d, rot = 0, opts = {}) {
    const c = Math.cos(rot), s = Math.sin(rot);
    const hx = w / 2, hz = d / 2;
    const ex = Math.abs(c) * hx + Math.abs(s) * hz;
    const ez = Math.abs(s) * hx + Math.abs(c) * hz;
    const b = {
      cx, cz, y0, y1: y0 + h, hx, hz, rot, c, s,
      minX: cx - ex, maxX: cx + ex, minZ: cz - ez, maxZ: cz + ez,
      solid: opts.solid !== false,
      shoot: opts.shoot !== false,
      sight: opts.sight !== false,
      nav: opts.nav !== false,
      tag: opts.tag || null,
      mark: 0,
      id: this.boxes.length,
      active: true,
    };
    this.boxes.push(b);
    if (this.built) this._insert(b);
    return b;
  }

  build() {
    this.grid.clear();
    for (const b of this.boxes) this._insert(b);
    this.built = true;
  }

  _key(i, j) {
    return (i + OFF) * 8192 + (j + OFF);
  }

  _insert(b) {
    const i0 = Math.floor(b.minX / CELL), i1 = Math.floor(b.maxX / CELL);
    const j0 = Math.floor(b.minZ / CELL), j1 = Math.floor(b.maxZ / CELL);
    for (let i = i0; i <= i1; i++)
      for (let j = j0; j <= j1; j++) {
        const k = this._key(i, j);
        let cell = this.grid.get(k);
        if (!cell) this.grid.set(k, (cell = []));
        cell.push(b);
      }
  }

  remove(b) {
    b.active = false;
  }

  query(minX, minZ, maxX, maxZ, out = this._q) {
    out.length = 0;
    const st = ++this.stamp;
    const i0 = Math.floor(minX / CELL), i1 = Math.floor(maxX / CELL);
    const j0 = Math.floor(minZ / CELL), j1 = Math.floor(maxZ / CELL);
    for (let i = i0; i <= i1; i++)
      for (let j = j0; j <= j1; j++) {
        const cell = this.grid.get(this._key(i, j));
        if (!cell) continue;
        for (let k = 0; k < cell.length; k++) {
          const b = cell[k];
          if (b.mark === st || !b.active) continue;
          b.mark = st;
          if (b.maxX < minX || b.minX > maxX || b.maxZ < minZ || b.minZ > maxZ) continue;
          out.push(b);
        }
      }
    return out;
  }

  resolveCircle(x, z, feetY, r, h, step, res) {
    const list = this.query(x - r - 0.1, z - r - 0.1, x + r + 0.1, z + r + 0.1);
    let hit = false;
    for (let iter = 0; iter < 2; iter++) {
      for (let k = 0; k < list.length; k++) {
        const b = list[k];
        if (!b.solid || b.y1 <= feetY + step || b.y0 >= feetY + h) continue;
        const dx = x - b.cx, dz = z - b.cz;
        const lx = b.c * dx - b.s * dz, lz = b.s * dx + b.c * dz;
        const qx = clamp(lx, -b.hx, b.hx), qz = clamp(lz, -b.hz, b.hz);
        const ox = lx - qx, oz = lz - qz;
        const d2 = ox * ox + oz * oz;
        if (d2 >= r * r) continue;
        let px, pz;
        if (d2 > 1e-9) {
          const d = Math.sqrt(d2);
          px = (ox / d) * (r - d);
          pz = (oz / d) * (r - d);
        } else {
          const penX = b.hx - Math.abs(lx), penZ = b.hz - Math.abs(lz);
          if (penX < penZ) {
            px = (lx >= 0 ? 1 : -1) * (penX + r);
            pz = 0;
          } else {
            px = 0;
            pz = (lz >= 0 ? 1 : -1) * (penZ + r);
          }
        }
        x += b.c * px + b.s * pz;
        z += -b.s * px + b.c * pz;
        hit = true;
      }
    }
    res.x = x;
    res.z = z;
    res.hit = hit;
    return res;
  }

  groundAt(x, z, maxY, r) {
    let g = 0;
    const list = this.query(x - r, z - r, x + r, z + r);
    for (let k = 0; k < list.length; k++) {
      const b = list[k];
      if (!b.solid || b.y1 > maxY || b.y1 <= g) continue;
      const dx = x - b.cx, dz = z - b.cz;
      const lx = b.c * dx - b.s * dz, lz = b.s * dx + b.c * dz;
      if (Math.abs(lx) <= b.hx + r && Math.abs(lz) <= b.hz + r) g = b.y1;
    }
    return g;
  }

  ceilingAt(x, z, minY, r) {
    let c = Infinity;
    const list = this.query(x - r, z - r, x + r, z + r);
    for (let k = 0; k < list.length; k++) {
      const b = list[k];
      if (!b.solid || b.y0 < minY - 0.05 || b.y0 >= c) continue;
      const dx = x - b.cx, dz = z - b.cz;
      const lx = b.c * dx - b.s * dz, lz = b.s * dx + b.c * dz;
      if (Math.abs(lx) <= b.hx + r && Math.abs(lz) <= b.hz + r) c = b.y0;
    }
    return c;
  }

  move(pos, vel, dt, radius, height, step = 0.45) {
    const mx = vel.x * dt, mz = vel.z * dt;
    const dist = Math.hypot(mx, mz);
    const steps = Math.max(1, Math.min(10, Math.ceil(dist / (radius * 0.7))));
    let x = pos.x, z = pos.z;
    const res = this._res || (this._res = { x: 0, z: 0, hit: false });
    let hitWall = false;
    for (let s = 0; s < steps; s++) {
      x += mx / steps;
      z += mz / steps;
      this.resolveCircle(x, z, pos.y, radius, height, step, res);
      x = res.x;
      z = res.z;
      if (res.hit) hitWall = true;
    }
    let y = pos.y + vel.y * dt;
    const ground = this.groundAt(x, z, Math.max(pos.y, y) + step, radius * 0.7);
    let onGround = false;
    if (y <= ground + 0.001) {
      y = ground;
      if (vel.y < 0) vel.y = 0;
      onGround = true;
    }
    if (vel.y > 0) {
      const ceil = this.ceilingAt(x, z, pos.y + height, radius * 0.7);
      if (y + height > ceil) {
        y = Math.max(ground, ceil - height);
        vel.y = 0;
      }
    }
    pos.x = x;
    pos.y = y;
    pos.z = z;
    return { onGround, hitWall, ground };
  }

  _rayBox(b, ox, oy, oz, dx, dy, dz, maxT) {
    const rx = ox - b.cx, rz = oz - b.cz;
    const lox = b.c * rx - b.s * rz, loz = b.s * rx + b.c * rz;
    const ldx = b.c * dx - b.s * dz, ldz = b.s * dx + b.c * dz;
    let tmin = 0, tmax = maxT, axis = -1, sign = 0;
    if (Math.abs(ldx) < 1e-9) {
      if (lox < -b.hx || lox > b.hx) return -1;
    } else {
      let t1 = (-b.hx - lox) / ldx, t2 = (b.hx - lox) / ldx, sg = -1;
      if (t1 > t2) { const tt = t1; t1 = t2; t2 = tt; sg = 1; }
      if (t1 > tmin) { tmin = t1; axis = 0; sign = sg; }
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) return -1;
    }
    if (Math.abs(dy) < 1e-9) {
      if (oy < b.y0 || oy > b.y1) return -1;
    } else {
      let t1 = (b.y0 - oy) / dy, t2 = (b.y1 - oy) / dy, sg = -1;
      if (t1 > t2) { const tt = t1; t1 = t2; t2 = tt; sg = 1; }
      if (t1 > tmin) { tmin = t1; axis = 1; sign = sg; }
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) return -1;
    }
    if (Math.abs(ldz) < 1e-9) {
      if (loz < -b.hz || loz > b.hz) return -1;
    } else {
      let t1 = (-b.hz - loz) / ldz, t2 = (b.hz - loz) / ldz, sg = -1;
      if (t1 > t2) { const tt = t1; t1 = t2; t2 = tt; sg = 1; }
      if (t1 > tmin) { tmin = t1; axis = 2; sign = sg; }
      if (t2 < tmax) tmax = t2;
      if (tmin > tmax) return -1;
    }
    if (axis < 0) return -1;
    const h = this.hit;
    if (axis === 1) {
      h.nx = 0; h.ny = sign; h.nz = 0;
    } else {
      const nlx = axis === 0 ? sign : 0, nlz = axis === 2 ? sign : 0;
      h.nx = b.c * nlx + b.s * nlz;
      h.ny = 0;
      h.nz = -b.s * nlx + b.c * nlz;
    }
    return tmin;
  }

  raycast(ox, oy, oz, dx, dy, dz, maxDist, mode = 'shoot', ground = true) {
    let best = maxDist, found = false, bnx = 0, bny = 0, bnz = 0, bbox = null;
    if (ground && dy < -1e-6) {
      const tg = -oy / dy;
      if (tg >= 0 && tg < best) {
        best = tg; found = true; bnx = 0; bny = 1; bnz = 0; bbox = null;
      }
    }
    let ci = Math.floor(ox / CELL), cj = Math.floor(oz / CELL);
    const stepX = dx > 0 ? 1 : -1, stepZ = dz > 0 ? 1 : -1;
    const adx = Math.abs(dx), adz = Math.abs(dz);
    const tDX = adx > 1e-9 ? CELL / adx : Infinity;
    const tDZ = adz > 1e-9 ? CELL / adz : Infinity;
    let tMX = adx > 1e-9 ? (dx > 0 ? (ci + 1) * CELL - ox : ox - ci * CELL) / adx : Infinity;
    let tMZ = adz > 1e-9 ? (dz > 0 ? (cj + 1) * CELL - oz : oz - cj * CELL) / adz : Infinity;
    const st = ++this.stamp;
    for (let guard = 0; guard < 400; guard++) {
      const cell = this.grid.get(this._key(ci, cj));
      if (cell) {
        for (let k = 0; k < cell.length; k++) {
          const b = cell[k];
          if (b.mark === st || !b.active) continue;
          b.mark = st;
          if (mode === 'shoot' ? !b.shoot : mode === 'sight' ? !b.sight : !b.solid) continue;
          const t = this._rayBox(b, ox, oy, oz, dx, dy, dz, best);
          if (t >= 0 && t < best) {
            best = t; found = true; bnx = this.hit.nx; bny = this.hit.ny; bnz = this.hit.nz; bbox = b;
          }
        }
      }
      const tn = Math.min(tMX, tMZ);
      if (tn > best || tn > maxDist) break;
      if (tMX < tMZ) { ci += stepX; tMX += tDX; } else { cj += stepZ; tMZ += tDZ; }
    }
    if (!found) return null;
    return { t: best, nx: bnx, ny: bny, nz: bnz, box: bbox, x: ox + dx * best, y: oy + dy * best, z: oz + dz * best };
  }

  los(ax, ay, az, bx, by, bz, mode = 'sight') {
    const dx = bx - ax, dy = by - ay, dz = bz - az;
    const d = Math.hypot(dx, dy, dz);
    if (d < 1e-4) return true;
    return !this.raycast(ax, ay, az, dx / d, dy / d, dz / d, d - 0.05, mode, false);
  }
}

class Heap {
  constructor(cap) {
    this.k = new Float32Array(cap);
    this.v = new Int32Array(cap);
    this.n = 0;
  }
  grow() {
    const k = new Float32Array(this.k.length * 2), v = new Int32Array(this.v.length * 2);
    k.set(this.k);
    v.set(this.v);
    this.k = k;
    this.v = v;
  }
  push(key, val) {
    if (this.n >= this.k.length) this.grow();
    let i = this.n++;
    const K = this.k, V = this.v;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (K[p] <= key) break;
      K[i] = K[p];
      V[i] = V[p];
      i = p;
    }
    K[i] = key;
    V[i] = val;
  }
  pop() {
    const K = this.k, V = this.v;
    const topV = V[0];
    this.topK = K[0];
    const n = --this.n;
    if (n > 0) {
      const key = K[n], val = V[n];
      let i = 0;
      for (;;) {
        let l = i * 2 + 1;
        if (l >= n) break;
        const r = l + 1;
        if (r < n && K[r] < K[l]) l = r;
        if (K[l] >= key) break;
        K[i] = K[l];
        V[i] = V[l];
        i = l;
      }
      K[i] = key;
      V[i] = val;
    }
    return topV;
  }
}

const NB = [
  [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
  [1, 1, 1.4142], [1, -1, 1.4142], [-1, 1, 1.4142], [-1, -1, 1.4142],
];

export class NavGrid {
  constructor(minX, minZ, maxX, maxZ, cell = 1) {
    this.minX = minX;
    this.minZ = minZ;
    this.cell = cell;
    this.w = Math.ceil((maxX - minX) / cell);
    this.h = Math.ceil((maxZ - minZ) / cell);
    this.n = this.w * this.h;
    this.blocked = new Uint8Array(this.n);
    this.heap = new Heap(this.n * 3);
    this.walkable = [];
  }

  build(world, agentR = 0.3) {
    const { w, h, cell } = this;
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const x = this.minX + (i + 0.5) * cell, z = this.minZ + (j + 0.5) * cell;
        const list = world.query(x - agentR, z - agentR, x + agentR, z + agentR);
        let bl = 0;
        for (const b of list) {
          if (!b.nav || !b.solid || b.y1 < 0.5 || b.y0 > 1.2) continue;
          const dx = x - b.cx, dz = z - b.cz;
          const lx = b.c * dx - b.s * dz, lz = b.s * dx + b.c * dz;
          if (Math.abs(lx) <= b.hx + agentR && Math.abs(lz) <= b.hz + agentR) {
            bl = 1;
            break;
          }
        }
        this.blocked[j * w + i] = bl;
        if (!bl) this.walkable.push(j * w + i);
      }
  }

  idx(x, z) {
    const i = Math.floor((x - this.minX) / this.cell), j = Math.floor((z - this.minZ) / this.cell);
    if (i < 0 || j < 0 || i >= this.w || j >= this.h) return -1;
    return j * this.w + i;
  }

  cx(idx) {
    return this.minX + ((idx % this.w) + 0.5) * this.cell;
  }
  cz(idx) {
    return this.minZ + (Math.floor(idx / this.w) + 0.5) * this.cell;
  }

  isFree(x, z) {
    const i = this.idx(x, z);
    return i >= 0 && !this.blocked[i];
  }

  newField() {
    return new Float32Array(this.n).fill(Infinity);
  }

  compute(field, sources, maxCost = Infinity) {
    field.fill(Infinity);
    const heap = this.heap;
    heap.n = 0;
    const { w, h, blocked } = this;
    for (const s of sources) {
      const i = this.idx(s.x, s.z);
      if (i < 0) continue;
      field[i] = 0;
      heap.push(0, i);
    }
    while (heap.n > 0) {
      const i = heap.pop();
      const d = heap.topK;
      if (d > field[i]) continue;
      if (d > maxCost) break;
      const x = i % w, y = (i - x) / w;
      for (let k = 0; k < 8; k++) {
        const nx = x + NB[k][0], ny = y + NB[k][1];
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const ni = ny * w + nx;
        if (blocked[ni]) continue;
        if (k >= 4 && (blocked[y * w + nx] || blocked[ny * w + x])) continue;
        const nd = d + NB[k][2];
        if (nd < field[ni]) {
          field[ni] = nd;
          heap.push(nd, ni);
        }
      }
    }
  }

  dist(field, x, z) {
    const i = this.idx(x, z);
    return i < 0 ? Infinity : field[i];
  }

  dir(field, x, z, out) {
    const i = this.idx(x, z);
    if (i < 0) return false;
    const { w, h, blocked } = this;
    const cx = i % w, cy = (i - cx) / w;
    let best = field[i], bi = -1;
    for (let k = 0; k < 8; k++) {
      const nx = cx + NB[k][0], ny = cy + NB[k][1];
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const ni = ny * w + nx;
      if (blocked[ni]) continue;
      if (k >= 4 && (blocked[cy * w + nx] || blocked[ny * w + cx])) continue;
      if (field[ni] < best) {
        best = field[ni];
        bi = ni;
      }
    }
    if (bi < 0) return false;
    let dx = this.cx(bi) - x, dz = this.cz(bi) - z;
    const ni2 = bi;
    const bx = ni2 % w, by = (ni2 - bx) / w;
    let best2 = best, bi2 = -1;
    for (let k = 0; k < 8; k++) {
      const nx = bx + NB[k][0], ny = by + NB[k][1];
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const nn = ny * w + nx;
      if (blocked[nn]) continue;
      if (k >= 4 && (blocked[by * w + nx] || blocked[ny * w + bx])) continue;
      if (field[nn] < best2) {
        best2 = field[nn];
        bi2 = nn;
      }
    }
    if (bi2 >= 0) {
      dx = dx * 0.5 + (this.cx(bi2) - x) * 0.5;
      dz = dz * 0.5 + (this.cz(bi2) - z) * 0.5;
    }
    const l = Math.hypot(dx, dz) || 1;
    out.x = dx / l;
    out.z = dz / l;
    return true;
  }

  randomWalkable(rnd = Math.random) {
    return this.walkable[Math.floor(rnd() * this.walkable.length)];
  }
}
