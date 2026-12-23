import * as THREE from 'three';
import { envMaterial } from './materials';
import { clamp, ease, lerp } from './util';

const PAPER = '#f0e7cf';
const LINE = '#355a69';
const GRID = '#9fb9b5';
const CORAL = '#bc3f34';
const TAU = Math.PI * 2;

function plate(w: number, h: number, diagram: (c: CanvasRenderingContext2D, w: number, h: number) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const c = canvas.getContext('2d')!;
  c.fillStyle = PAPER; c.fillRect(0, 0, w, h);
  // A little actual paper grain, not a glow; deterministic for A/B.
  let n = 37;
  for (let i = 0; i < w * h / 18; i++) {
    n = (Math.imul(n, 1664525) + 1013904223) >>> 0;
    const x = n % w;
    n = (Math.imul(n, 1664525) + 1013904223) >>> 0;
    c.fillStyle = i % 3 ? 'rgba(113,88,60,.065)' : 'rgba(255,255,234,.35)';
    c.fillRect(x, n % h, 2 + (i % 6), 1);
  }
  for (let x = 24; x < w; x += 24) {
    c.strokeStyle = GRID; c.globalAlpha = x % 120 ? .32 : .52; c.lineWidth = 1;
    c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke();
  }
  for (let y = 24; y < h; y += 24) {
    c.strokeStyle = GRID; c.globalAlpha = y % 120 ? .32 : .52; c.lineWidth = 1;
    c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke();
  }
  c.globalAlpha = 1;
  c.strokeStyle = LINE; c.lineWidth = 4; c.strokeRect(14, 14, w - 28, h - 28);
  c.strokeStyle = '#798d8e'; c.lineWidth = 1; c.strokeRect(23, 23, w - 46, h - 46);
  diagram(c, w, h);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.NoColorSpace;
  t.anisotropy = 4;
  return t;
}

function planTexture(radius: number, width: number) {
  return plate(1024, 1024, (c, w, h) => {
    const X = w / 2, Y = h / 2;
    const R = radius / width * w;
    const line = (a: number, b: number, x: number, y: number) => { c.beginPath(); c.moveTo(a, b); c.lineTo(x, y); c.stroke(); };
    c.strokeStyle = '#718d87'; c.lineWidth = 2;
    line(58, Y, w - 58, Y); line(X, 57, X, h - 57);
    c.strokeStyle = LINE; c.lineWidth = 3;
    for (const r of [R - 17, R + 18]) { c.beginPath(); c.arc(X, Y, r, 0, TAU); c.stroke(); }
    c.setLineDash([14, 12]); c.strokeStyle = '#617b79'; c.lineWidth = 2;
    c.beginPath(); c.arc(X, Y, R + 49, 0, TAU); c.stroke();
    c.setLineDash([]);
    c.fillStyle = LINE; c.font = '600 24px monospace';
    c.fillText('O', X + 14, Y + 28); c.fillText('R', X - R / 2 - 15, Y - 15);
    c.fillText('x', w - 74, Y - 13); c.fillText('y', X + 14, 77);
    c.fillRect(X - 4, Y - 4, 8, 8);
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * TAU;
      const b = R + 22, e = b + (i % 3 === 0 ? 13 : 6);
      line(X + Math.cos(a) * b, Y + Math.sin(a) * b, X + Math.cos(a) * e, Y + Math.sin(a) * e);
    }
    // One fixed red seam and a small mark-correction stamp, well outside the circle.
    c.strokeStyle = CORAL; c.lineWidth = 4; c.setLineDash([18, 10]);
    line(27, h - 44, w - 30, h - 44);
    c.setLineDash([]);
    c.save(); c.translate(w - 115, h - 112); c.rotate(-.13);
    c.strokeRect(-65, -27, 130, 54);
    c.fillStyle = CORAL; c.textAlign = 'center'; c.font = 'bold 28px monospace';
    c.fillText('P ∈ (O)', 0, 9); c.restore();
  });
}

function elevation(part: 'front' | 'window' | 'door' | 'back') {
  return plate(1024, 320, (c, w, h) => {
    const strip = part === 'front' ? '#42746a' : '#638c90';
    c.fillStyle = '#d5d3b7'; c.fillRect(33, 214, w - 66, 45);
    c.strokeStyle = LINE; c.lineWidth = 4;
    c.beginPath(); c.moveTo(34, 214); c.lineTo(w - 34, 214); c.stroke();
    if (part === 'front') {
      c.fillStyle = '#355a54'; c.fillRect(145, 68, 660, 112);
      c.strokeRect(145, 68, 660, 112);
      c.fillStyle = PAPER; c.font = '34px monospace';
      c.fillText('x² + y² = R²', 190, 135);
      c.beginPath(); c.arc(663, 121, 32, 0, TAU); c.strokeStyle = PAPER; c.stroke();
      c.strokeStyle = LINE; c.strokeRect(837, 76, 82, 95);
      for (let j = 0; j < 4; j++) c.strokeRect(847, 91 + 16 * j, 62, 6);
      c.beginPath(); c.arc(484, 46, 19, 0, TAU); c.stroke();
      c.beginPath(); c.moveTo(484, 34); c.lineTo(484, 46); c.lineTo(496, 51); c.stroke();
    }
    if (part === 'window') {
      for (let i = 0; i < 5; i++) {
        const x = 76 + 178 * i;
        c.fillStyle = i % 2 ? '#9ebbb7' : '#acc4be'; c.fillRect(x, 65, 150, 121);
        c.strokeRect(x, 65, 150, 121); c.strokeRect(x + 72, 65, 7, 121);
        c.fillStyle = '#e7e3c9'; c.fillRect(x - 6, 176, 162, 10);
        c.strokeRect(x - 6, 176, 162, 10);
        c.strokeStyle = 'rgba(49,81,98,.35)'; c.lineWidth = 2;
        c.beginPath(); c.moveTo(x + 13, 161); c.lineTo(x + 50, 93); c.moveTo(x + 31, 170); c.lineTo(x + 85, 74); c.stroke(); c.strokeStyle = LINE; c.lineWidth = 4;
      }
    }
    if (part === 'door') {
      c.fillStyle = '#c0ab90'; c.fillRect(700, 55, 195, 174); c.strokeRect(700, 55, 195, 174);
      c.fillStyle = strip; c.fillRect(720, 78, 155, 53); c.strokeRect(720, 78, 155, 53);
      c.fillStyle = LINE; c.fillRect(848, 157, 21, 8);
      for (let i = 0; i < 5; i++) c.strokeRect(104 + 107 * i, 94, 84, 66);
    }
    if (part === 'back') {
      c.fillStyle = '#c0ab90'; c.fillRect(108, 117, 808, 112); c.strokeRect(108, 117, 808, 112);
      for (let i = 1; i < 12; i++) c.strokeRect(109 + 67 * i, 118, 2, 111);
      c.strokeRect(109, 170, 805, 2);
      c.fillStyle = strip; c.fillRect(322, 67, 356, 21);
    }
    c.fillStyle = CORAL; c.font = '600 20px monospace';
    c.fillText({ front: '01', window: '02', door: '03', back: '04' }[part], w - 67, h - 34);
    c.strokeStyle = CORAL; c.lineWidth = 3; c.setLineDash([19, 10]);
    c.beginPath(); c.moveTo(30, h - 24); c.lineTo(w - 31, h - 24); c.stroke(); c.setLineDash([]);
  });
}

/** Native geometry-skill scenery. Four local hinge axes: no mutation of match walls or collision. */
export class ProofNet {
  readonly group = new THREE.Group();
  private readonly hinges: THREE.Group[];
  private readonly orbit: THREE.Mesh;
  private readonly rim: THREE.Mesh;
  private readonly guide: THREE.Mesh;
  constructor(radius: number) {
    const width = 7.8;
    const H = 2.35;
    const half = width / 2;
    const unlit = (o: Parameters<typeof envMaterial>[0]) => envMaterial({ ...o, unlit: true, paint: 0 });
    this.group.name = 'FUSION: deployed classroom proof';
    this.group.visible = false;
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(150, 150).rotateX(-Math.PI / 2), unlit({ color: [0.089, 0.17, 0.198] }));
    ground.position.y = -.17;
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(width, .115, width), unlit({ color: [0.23, 0.35, 0.36] }));
    plinth.position.y = -.048;
    const paper = new THREE.Mesh(new THREE.PlaneGeometry(width, width).rotateX(-Math.PI / 2), unlit({ map: planTexture(radius, width) }));
    paper.position.y = .012;
    this.group.add(ground, plinth, paper);
    const red = unlit({ color: [.73, .23, .18] });
    const dark = unlit({ color: [.23, .30, .31] });
    const halo = unlit({ color: [.92, .48, .16] });
    const slab = new THREE.BoxGeometry(width - .037, H - .028, .082);
    const plateGeo = new THREE.PlaneGeometry(width - .048, H - .04);
    const rail = new THREE.BoxGeometry(width, .053, .092);
    const specs = [
      ['front', 0, -half, Math.PI], ['window', -half, 0, -Math.PI / 2],
      ['door', half, 0, Math.PI / 2], ['back', 0, half, 0],
    ] as const;
    this.hinges = specs.map(([name, x, z, yaw]) => {
      const anchor = new THREE.Group();
      anchor.position.set(x, .035, z); anchor.rotation.y = yaw;
      this.group.add(anchor);
      const hinge = new THREE.Group(); anchor.add(hinge);
      const wall = new THREE.Mesh(slab, dark); wall.position.y = H / 2;
      hinge.add(wall);
      const mat = unlit({ map: elevation(name) });
      const inner = new THREE.Mesh(plateGeo, mat);
      inner.rotateY(Math.PI); inner.position.set(0, H / 2, -.042); hinge.add(inner);
      const outer = new THREE.Mesh(plateGeo, mat);
      outer.position.set(0, H / 2, .043); hinge.add(outer);
      const crease = new THREE.Mesh(rail, red); crease.position.set(0, .008, 0); anchor.add(crease);
      const edge = new THREE.Mesh(rail, dark); edge.position.y = H - .019; hinge.add(edge);
      for (const p of [-3.2, 0, 3.2]) {
        const tab = new THREE.Mesh(new THREE.BoxGeometry(.18, .075, .19), dark);
        tab.position.set(p, .043, .006); anchor.add(tab);
      }
      return hinge;
    });
    const disk = new THREE.RingGeometry(radius - .037, radius + .037, 128).rotateX(-Math.PI / 2);
    this.orbit = new THREE.Mesh(disk, red); this.orbit.position.y = .025; this.group.add(this.orbit);
    this.rim = new THREE.Mesh(new THREE.RingGeometry(radius + .11, radius + .135, 128).rotateX(-Math.PI / 2), halo);
    this.rim.position.y = .023; this.group.add(this.rim);
    this.guide = new THREE.Mesh(new THREE.BoxGeometry(.021, .015, radius), red);
    this.group.add(this.guide);
  }
  set(t: number, angle: number, r: number) {
    this.group.visible = true;
    const spread = (a: number, b: number) => clamp((t - a) / (b - a));
    const shut = ease.inCubic(spread(4.78, 5.05));
    for (let i = 0; i < this.hinges.length; i++) {
      const open = ease.outCubic(spread(1.96 + i * .123, 2.50 + i * .123));
      const flex = Math.sin(Math.PI * open) * .16;
      this.hinges[i].rotation.x = (open * Math.PI / 2 + flex) * (1 - shut);
    }
    this.orbit.geometry.setDrawRange(0, Math.max(6, 6 * Math.floor(128 * spread(2.06, 3.43))));
    this.rim.visible = t > 2.36 && t < 5.01;
    const guideRad = lerp(.2, r, ease.outCubic(spread(2.03, 2.25)));
    this.guide.position.set(Math.cos(angle) * guideRad * .5, .037, -Math.sin(angle) * guideRad * .5);
    this.guide.rotation.y = angle + Math.PI / 2;
    this.guide.scale.z = guideRad / r;
  }
}
