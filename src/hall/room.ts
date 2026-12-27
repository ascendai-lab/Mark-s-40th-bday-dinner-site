import * as THREE from 'three';
import type { Settings } from '../../shared/schema.ts';

type Paint = (c: CanvasRenderingContext2D, size: number) => void;

function texture(size: number, paint: Paint, repeatX: number, repeatY: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  paint(canvas.getContext('2d')!, size);
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** The same speckles every time, so the floor does not shimmer when the room is rebuilt. */
function dice(seed: number): () => number {
  let n = seed;
  return () => ((n = (n * 16807) % 2147483647) - 1) / 2147483646;
}

/** One-foot vinyl tiles, four to a repeat. They double as a measuring grid. */
const tiles: Paint = (c, size) => {
  const roll = dice(41);
  const cell = size / 2;
  for (let i = 0; i < 4; i++) {
    const x = (i % 2) * cell;
    const y = Math.floor(i / 2) * cell;
    c.fillStyle = (i % 2) ^ Math.floor(i / 2) ? '#c5c0b2' : '#d3cfc3';
    c.fillRect(x, y, cell, cell);
  }
  for (let i = 0; i < 260; i++) {
    c.fillStyle = roll() > 0.5 ? 'rgba(110,104,90,0.2)' : 'rgba(255,255,255,0.32)';
    c.fillRect(roll() * size, roll() * size, 1 + roll() * 5, 1 + roll() * 2);
  }
  c.strokeStyle = 'rgba(80,76,64,0.35)';
  c.strokeRect(0, 0, cell, cell);
  c.strokeRect(cell, cell, cell, cell);
};

/** Drop ceiling: 2 by 4 foot panels, with one light in each repeat. */
const panels: Paint = (c, size) => {
  c.fillStyle = '#e4e4dc';
  c.fillRect(0, 0, size, size);
  c.fillStyle = '#fffdf2';
  c.fillRect(size / 4, 0, size / 4, size / 2);
  c.strokeStyle = '#b9bbb0';
  c.lineWidth = 3;
  for (let i = 0; i <= 4; i++) c.strokeRect((i * size) / 4, 0, 0.1, size);
  for (let i = 0; i <= 2; i++) c.strokeRect(0, (i * size) / 2, size, 0.1);
};

/**
 * Walls are drawn only from the inside. From outside the room the near ones vanish,
 * which leaves an open dollhouse view from any angle.
 */
export function buildRoom(s: Settings): THREE.Group {
  const { hallWidth: w, hallLength: l, hallHeight: h } = s;
  const room = new THREE.Group();

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(w, l).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ map: texture(256, tiles, w / 2, l / 2), roughness: 0.55 }),
  );
  floor.receiveShadow = true;

  const ceiling = new THREE.Mesh(
    new THREE.PlaneGeometry(w, l).rotateX(Math.PI / 2),
    new THREE.MeshStandardMaterial({ map: texture(256, panels, w / 8, l / 8), roughness: 1 }),
  );
  ceiling.position.y = h;
  room.add(floor, ceiling);

  const upper = new THREE.Color(s.walls);
  const lower = upper.clone().multiplyScalar(0.62);
  const wainscot = 3.2;
  const wall = (width: number, x: number, z: number, turn: number) => {
    const g = new THREE.Group();
    const strip = (from: number, to: number, color: THREE.ColorRepresentation, out = 0) => {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(width, to - from),
        new THREE.MeshStandardMaterial({ color, roughness: 0.92 }),
      );
      m.position.set(0, (from + to) / 2, out);
      m.receiveShadow = true;
      g.add(m);
    };
    strip(0, wainscot, lower);
    strip(wainscot, h, upper);
    strip(wainscot - 0.12, wainscot + 0.12, '#f4f2ea', 0.05);
    strip(0, 0.4, '#3a3f3a', 0.05);
    g.position.set(x, 0, z);
    g.rotation.y = turn;
    room.add(g);
  };
  wall(w, 0, -l / 2, 0);
  wall(w, 0, l / 2, Math.PI);
  wall(l, -w / 2, 0, Math.PI / 2);
  wall(l, w / 2, 0, -Math.PI / 2);
  return room;
}

/** Strands of warm bulbs swagged across the short side of the room. */
export function buildStringLights(s: Settings): THREE.Group {
  const { hallWidth: w, hallLength: l, hallHeight: h } = s;
  const group = new THREE.Group();
  group.name = 'string-lights';
  const strands = Math.max(3, Math.round(l / 9));
  const perStrand = Math.max(8, Math.round(w / 1.6));
  const bulbs = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.13, 8, 6),
    new THREE.MeshBasicMaterial({ color: '#ffd896', toneMapped: false }),
    strands * perStrand,
  );
  const at = new THREE.Matrix4();
  for (let i = 0; i < strands; i++) {
    const z = ((i + 0.5) / strands - 0.5) * l;
    const height = (t: number) => h - 0.5 - 1.7 * (1 - (2 * t - 1) ** 2);
    const wire: THREE.Vector3[] = [];
    for (let j = 0; j < perStrand; j++) {
      const t = j / (perStrand - 1);
      const x = (t - 0.5) * (w - 0.4);
      bulbs.setMatrixAt(i * perStrand + j, at.makeTranslation(x, height(t) - 0.16, z));
      wire.push(new THREE.Vector3(x, height(t), z));
    }
    group.add(new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(wire),
      new THREE.LineBasicMaterial({ color: '#4a5049' }),
    ));
  }
  group.add(bulbs);
  return group;
}
