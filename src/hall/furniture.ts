import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { seatSpots, topSize } from '../../shared/layout.ts';
import type { Piece, Settings } from '../../shared/schema.ts';

export type Look = Pick<Settings, 'linen' | 'accent' | 'centerpiece' | 'chairCovers'>;

const HEIGHT = 2.5;

const matte = (color: THREE.ColorRepresentation, roughness = 0.85) =>
  new THREE.MeshStandardMaterial({ color, roughness });
const glow = () => new THREE.MeshBasicMaterial({ color: '#ffc66b', toneMapped: false });

function mesh(geometry: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  return m;
}

const box = (w: number, h: number, d: number, x = 0, y = 0, z = 0) =>
  new THREE.BoxGeometry(w, h, d).translate(x, y, z);

const share = <G extends THREE.BufferGeometry>(g: G): G => {
  g.userData.shared = true;
  return g;
};

/** Seats face +z, with the back of the chair behind the sitter. */
const chair = share(mergeGeometries([
  box(1.4, 0.12, 1.3, 0, 1.45, 0),
  box(1.4, 0.75, 0.1, 0, 2.5, -0.68),
  ...[-0.62, 0.62].flatMap((x) => [
    box(0.09, 2.9, 0.09, x, 1.45, -0.68),
    box(0.09, 1.45, 0.09, x, 0.72, 0.58),
  ]),
]));
const coveredChair = share(mergeGeometries([
  box(1.5, 1.55, 1.4, 0, 0.78, 0),
  box(1.5, 1.75, 0.22, 0, 2.2, -0.62),
]));
const sash = share(box(1.58, 0.36, 0.34, 0, 2, -0.62));
const plate = share(new THREE.CylinderGeometry(0.42, 0.34, 0.05, 28));
const napkin = share(box(0.3, 0.05, 0.62));
const glass = share(new THREE.CylinderGeometry(0.11, 0.08, 0.42, 12));

function instances(
  geometry: THREE.BufferGeometry, material: THREE.Material, places: THREE.Matrix4[], shadow = true,
): THREE.InstancedMesh {
  const m = new THREE.InstancedMesh(geometry, material, places.length);
  places.forEach((p, i) => m.setMatrixAt(i, p));
  m.castShadow = shadow;
  m.receiveShadow = true;
  return m;
}

/** A cloth that hangs to the floor in soft folds. `outline` gives the table edge at t in 0..1. */
function cloth(outline: (t: number) => [number, number], drop: number): THREE.BufferGeometry {
  const around = 160;
  const down = 6;
  const points: number[] = [0, 0, 0];
  const faces: number[] = [];
  for (let r = 0; r <= down; r++) {
    for (let i = 0; i < around; i++) {
      const [x, z] = outline(i / around);
      const fall = r / down;
      const fold = 1 + fall * (0.035 + 0.045 * Math.sin((i / around) * Math.PI * 2 * 20));
      points.push(x * fold, -fall * drop, z * fold);
    }
  }
  const at = (r: number, i: number) => 1 + r * around + (i % around);
  for (let i = 0; i < around; i++) {
    faces.push(0, at(0, i), at(0, i + 1));
    for (let r = 0; r < down; r++) {
      faces.push(at(r, i), at(r + 1, i), at(r + 1, i + 1), at(r, i), at(r + 1, i + 1), at(r, i + 1));
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  g.setIndex(faces);
  // Without shared corners the top stays flat and the edge stays crisp.
  const crisp = g.toNonIndexed();
  crisp.computeVertexNormals();
  g.dispose();
  return crisp;
}

const circle = (r: number) => (t: number): [number, number] =>
  [Math.sin(t * Math.PI * 2) * r, Math.cos(t * Math.PI * 2) * r];

const rectangle = (w: number, d: number) => (t: number): [number, number] => {
  const around = 2 * (w + d);
  let at = t * around;
  if (at < w) return [at - w / 2, d / 2];
  at -= w;
  if (at < d) return [w / 2, d / 2 - at];
  at -= d;
  if (at < w) return [w / 2 - at, -d / 2];
  return [-w / 2, at - w - d / 2];
};

function drapedTable(w: number, d: number, round: boolean, color: string): THREE.Mesh {
  const shape = round ? circle(w / 2) : rectangle(w, d);
  const material = new THREE.MeshStandardMaterial({ color, roughness: 0.9, side: THREE.DoubleSide });
  return mesh(cloth(shape, HEIGHT - 0.05), material, 0, HEIGHT, 0);
}

function centerpiece(look: Look, x = 0): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, HEIGHT, 0);
  if (look.centerpiece === 'candles') {
    const wax = matte('#f6f0de', 0.5);
    for (const [cx, cz, h] of [[-0.28, 0.12, 0.95], [0.22, 0.24, 0.65], [0.06, -0.26, 1.25]] as const) {
      g.add(mesh(new THREE.CylinderGeometry(0.09, 0.09, h, 12), wax, cx, h / 2, cz));
      const flame = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), glow());
      flame.scale.y = 2;
      flame.position.set(cx, h + 0.2, cz);
      g.add(flame);
    }
    g.add(mesh(new THREE.TorusGeometry(0.5, 0.12, 8, 28).rotateX(Math.PI / 2), matte('#3f6b45'), 0, 0.1, 0));
  } else if (look.centerpiece === 'flowers') {
    g.add(mesh(new THREE.CylinderGeometry(0.24, 0.17, 0.75, 16), matte('#dfe5da', 0.3), 0, 0.37, 0));
    g.add(mesh(new THREE.IcosahedronGeometry(0.46, 1), matte('#3f6b45'), 0, 0.95, 0));
    const petals = [matte('#fbf6ea'), matte('#f0c98f')];
    for (let i = 0; i < 16; i++) {
      const a = i * 2.4;
      const up = i / 15;
      const r = 0.5 * Math.sqrt(1 - up * up * 0.8);
      g.add(mesh(new THREE.IcosahedronGeometry(0.15, 1), petals[i % 2]!, Math.sin(a) * r, 0.92 + up * 0.52, Math.cos(a) * r));
    }
  }
  return g;
}

function settings(piece: Piece, look: Look): THREE.Object3D[] {
  const spots = seatSpots(piece);
  if (!spots.length) return [];
  const m = (x: number, y: number, z: number, turn: number) =>
    new THREE.Matrix4().makeRotationY(turn).setPosition(x, y, z);
  // Everything on the table sits in front of the person, toward the middle.
  const reach = (s: (typeof spots)[number], ahead: number, side = 0) => ({
    x: s.x + Math.sin(s.turn) * ahead + Math.cos(s.turn) * side,
    z: s.z + Math.cos(s.turn) * ahead - Math.sin(s.turn) * side,
  });
  const place = (geometry: THREE.BufferGeometry, material: THREE.Material, ahead: number, side: number, y: number) =>
    instances(geometry, material, spots.map((s) => {
      const p = reach(s, ahead, side);
      return m(p.x, y, p.z, s.turn);
    }), false);

  const chairs = spots.map((s) => m(s.x, 0, s.z, s.turn));
  return [
    ...(look.chairCovers
      ? [instances(coveredChair, matte(look.linen), chairs), instances(sash, matte(look.accent), chairs)]
      : [instances(chair, matte('#5b554b', 0.6), chairs)]),
    place(plate, matte('#ffffff', 0.25), 1.12, 0, HEIGHT + 0.04),
    place(napkin, matte(look.accent), 1.12, 0, HEIGHT + 0.09),
    place(glass, matte('#cfe0dc', 0.1), 1.62, 0.42, HEIGHT + 0.22),
  ];
}

export function buildPiece(piece: Piece, look: Look): THREE.Group {
  const g = new THREE.Group();
  const { w, d } = topSize(piece);

  switch (piece.kind) {
    case 'round':
      g.add(drapedTable(w, d, true, look.linen), centerpiece(look), ...settings(piece, look));
      break;

    case 'banquet':
    case 'head': {
      g.add(drapedTable(w, d, false, look.linen));
      g.add(mesh(box(w + 0.08, 0.03, 0.75), matte(look.accent), 0, HEIGHT + 0.02, piece.kind === 'head' ? 0.45 : 0));
      const spots = w > 10 ? [-w / 3, 0, w / 3] : [-w / 4, w / 4];
      g.add(...spots.map((x) => {
        const c = centerpiece(look, x);
        c.scale.setScalar(0.72);
        if (piece.kind === 'head') c.position.z = 0.55;
        return c;
      }));
      g.add(...settings(piece, look));
      break;
    }

    case 'buffet': {
      g.add(drapedTable(w, d, false, look.accent));
      const steel = new THREE.MeshStandardMaterial({ color: '#d5dadb', roughness: 0.25, metalness: 0.75 });
      for (let i = 0; i < 5; i++) {
        const x = (i - 2) * 2.7 + 0.6;
        g.add(mesh(box(2, 0.45, 1.3), steel, x, HEIGHT + 0.25, 0));
        g.add(mesh(new THREE.CylinderGeometry(0.62, 0.62, 1.9, 20, 1, false, 0, Math.PI).rotateZ(Math.PI / 2), steel, x, HEIGHT + 0.48, 0));
      }
      g.add(mesh(new THREE.CylinderGeometry(0.45, 0.4, 0.8, 24), matte('#ffffff', 0.3), -w / 2 + 0.7, HEIGHT + 0.4, 0));
      break;
    }

    case 'cake': {
      g.add(drapedTable(w, d, true, look.linen));
      const icing = matte('#fbf7ec', 0.6);
      const ribbon = matte(look.accent, 0.5);
      let y = HEIGHT;
      for (const [r, h] of [[0.95, 0.75], [0.66, 0.7], [0.4, 0.62]] as const) {
        g.add(mesh(new THREE.CylinderGeometry(r, r, h, 40), icing, 0, y + h / 2, 0));
        g.add(mesh(new THREE.CylinderGeometry(r + 0.015, r + 0.015, 0.13, 40), ribbon, 0, y + 0.08, 0));
        y += h;
      }
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const x = Math.sin(a) * 0.26;
        const z = Math.cos(a) * 0.26;
        g.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.34, 6), matte('#f3d9a4'), x, y + 0.17, z));
        const flame = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 6), glow());
        flame.scale.y = 1.9;
        flame.position.set(x, y + 0.43, z);
        g.add(flame);
      }
      break;
    }

    case 'gifts': {
      g.add(drapedTable(w, d, false, look.linen));
      const wraps = [look.accent, '#e9b660', '#f4f1e8', look.accent];
      const sizes = [[1.3, 0.9, 1.1, -2, 0], [1, 1.3, 0.9, -0.55, 0.2], [1.6, 0.55, 1.2, 1.1, -0.1], [0.8, 0.7, 0.8, 2.35, 0.35]] as const;
      sizes.forEach(([bw, bh, bd, x, z], i) => {
        g.add(mesh(box(bw, bh, bd), matte(wraps[i]!), x, HEIGHT + bh / 2, z));
        g.add(mesh(box(0.14, bh + 0.02, bd + 0.02), matte(i % 2 ? '#fff8e6' : '#e9b660'), x, HEIGHT + bh / 2, z));
      });
      break;
    }

    case 'podium': {
      const wood = matte('#6e4a2f', 0.55);
      g.add(mesh(box(1.7, 3.5, 1.3), wood, 0, 1.75, 0));
      const top = mesh(box(2, 0.12, 1.6), wood, 0, 3.65, 0);
      top.rotation.x = -0.22;
      const mic = mesh(new THREE.CylinderGeometry(0.025, 0.025, 1, 8), matte('#1c1f1d', 0.4), 0, 4.1, 0.3);
      mic.rotation.x = -0.4;
      g.add(top, mic, mesh(new THREE.SphereGeometry(0.1, 12, 10), matte('#1c1f1d', 0.4), 0, 4.6, 0.1));
      break;
    }

    case 'backdrop': {
      const folds = new THREE.PlaneGeometry(w, 8.4, 160, 1);
      const p = folds.attributes.position!;
      for (let i = 0; i < p.count; i++) p.setZ(i, 0.14 * Math.sin(p.getX(i) * 7));
      folds.computeVertexNormals();
      g.add(mesh(folds, new THREE.MeshStandardMaterial({ color: look.accent, roughness: 0.75, side: THREE.DoubleSide }), 0, 4.2, 0));
      const pole = matte('#c9a566', 0.35);
      for (const x of [-w / 2, w / 2]) g.add(mesh(new THREE.CylinderGeometry(0.07, 0.07, 8.7, 10), pole, x, 4.35, 0));
      g.add(mesh(new THREE.CylinderGeometry(0.07, 0.07, w + 0.3, 10).rotateZ(Math.PI / 2), pole, 0, 8.6, 0));
      const leaf = [matte('#3f6b45'), matte('#567f52'), matte('#fbf6ea')];
      for (let i = 0; i < 44; i++) {
        const t = i / 43;
        const x = (t - 0.5) * w;
        const y = 8.5 - 0.9 * (1 - (2 * t - 1) ** 2) + 0.14 * Math.sin(i * 2.3);
        g.add(mesh(new THREE.IcosahedronGeometry(0.24 + 0.09 * Math.sin(i * 1.7), 1), leaf[i % 5 === 0 ? 2 : i % 2]!, x, y, 0.3 + 0.08 * Math.cos(i)));
      }
      g.add(forty(look.linen));
      break;
    }

    case 'plant':
      g.add(mesh(new THREE.CylinderGeometry(0.62, 0.45, 1.3, 20), matte(look.linen, 0.5), 0, 0.65, 0));
      g.add(mesh(new THREE.CylinderGeometry(0.07, 0.09, 3, 8), matte('#6b4b33'), 0, 2.6, 0));
      for (let i = 0; i < 9; i++) {
        const a = i * 2.4;
        g.add(mesh(new THREE.IcosahedronGeometry(0.62, 1), matte(i % 2 ? '#3f6b45' : '#4d7a50'), Math.sin(a) * 0.5, 3.4 + i * 0.24, Math.cos(a) * 0.5));
      }
      break;

    case 'door': {
      const leaf = matte('#8c2f22', 0.5);
      g.add(mesh(box(w + 0.5, 7.4, 0.2), matte('#ece9de'), 0, 3.7, 0));
      for (const x of [-w / 4, w / 4]) {
        g.add(mesh(box(w / 2 - 0.08, 7, 0.26), leaf, x, 3.5, 0.02));
        g.add(mesh(box(0.7, 2, 0.3), matte('#bfd2d6', 0.1), x, 5, 0.02));
      }
      g.add(mesh(box(w - 0.6, 0.12, 0.44), matte('#c4c8c6', 0.3), 0, 3.2, 0.04));
      break;
    }

    case 'kitchen': {
      const steel = new THREE.MeshStandardMaterial({ color: '#c9cfce', roughness: 0.3, metalness: 0.6 });
      g.add(mesh(box(w + 0.4, 4.2, 0.2), matte('#ece9de'), 0, 5.1, 0));
      g.add(mesh(box(w, 3.8, 0.24), matte('#39423e'), 0, 5.1, 0.01));
      g.add(mesh(box(w, 0.8, 0.28), steel, 0, 6.6, 0.02));
      g.add(mesh(box(w + 0.4, 0.14, 1.3), steel, 0, 3.1, 0.6));
      break;
    }
  }
  return g;
}

/** The number on the backdrop, drawn in the invitation's own typeface. */
function forty(color: string): THREE.Mesh {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const c = canvas.getContext('2d')!;
  c.font = "400 520px 'Libre Caslon Condensed Variable', Georgia, serif";
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = color;
  c.fillText('40', 256, 285, 500);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(4.6, 4.6),
    new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.6 }),
  );
  m.position.set(0, 4.9, 0.28);
  return m;
}

export function label(title: string, detail: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  const c = canvas.getContext('2d')!;
  const font = "600 44px 'Hanken Grotesk Variable', sans-serif";
  const small = "500 32px 'Hanken Grotesk Variable', sans-serif";
  c.font = font;
  const wide = c.measureText(title).width;
  c.font = small;
  const width = Math.ceil(Math.max(wide, c.measureText(detail).width) + 48);
  canvas.width = width;
  canvas.height = 116;
  c.fillStyle = '#0f211a';
  c.beginPath();
  c.roundRect(0, 0, width, 116, 14);
  c.fill();
  c.textAlign = 'center';
  c.fillStyle = '#f7f9f4';
  c.font = font;
  c.fillText(title, width / 2, 52);
  c.fillStyle = '#c3cfc0';
  c.font = small;
  c.fillText(detail, width / 2, 94);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false, toneMapped: false }));
  sprite.scale.set((width / 116) * 1.7, 1.7, 1);
  sprite.renderOrder = 5;
  return sprite;
}
