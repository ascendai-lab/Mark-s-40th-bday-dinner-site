import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { pieceName, isTable, topSize } from '../../shared/layout.ts';
import type { Piece, Settings } from '../../shared/schema.ts';
import { buildPiece, label, type Look } from './furniture.ts';
import { buildRoom, buildStringLights } from './room.ts';

export type View = 'angle' | 'above' | 'door';

export interface HallData {
  pieces: Piece[];
  settings: Settings;
  /** Names by table id, one entry per chair. */
  names: Map<string, (string | undefined)[]>;
}

export interface HallEvents {
  onSelect(id: string | null): void;
  onMove(id: string, x: number, z: number): void;
}

const SNAP = 0.5;
const snap = (v: number) => Math.round(v / SNAP) * SNAP;

/** The 3D room. Draws only when something changes, so it does not drain a phone. */
export class HallScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(42, 1, 0.1, 600);
  private controls: OrbitControls;
  private room = new THREE.Group();
  private furniture = new THREE.Group();
  private ring: THREE.Mesh;
  private built = new Map<string, { group: THREE.Group; key: string }>();
  private roomKey = '';
  private data: HallData | null = null;
  private selected: string | null = null;
  private evening = false;
  private daylight = new THREE.Group();
  private candlelight = new THREE.Group();
  private queued = 0;
  private resize: ResizeObserver;
  private view: View = 'angle';

  constructor(private canvas: HTMLCanvasElement, private events: HallEvents) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.maxPolarAngle = Math.PI / 2 - 0.02;
    this.controls.minDistance = 4;
    this.controls.maxDistance = 400;
    this.controls.addEventListener('change', this.draw);

    this.ring = new THREE.Mesh(
      new THREE.RingGeometry(0.95, 1, 64).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: '#e88b2e', toneMapped: false }),
    );
    this.ring.position.y = 0.04;
    this.ring.visible = false;
    this.scene.add(this.room, this.furniture, this.ring, this.daylight, this.candlelight);

    canvas.addEventListener('pointerdown', this.press);
    this.resize = new ResizeObserver(this.fit);
    this.resize.observe(canvas.parentElement!);
  }

  update(data: HallData): void {
    const first = this.data === null;
    this.data = data;
    const s = data.settings;
    const roomKey = JSON.stringify([s.hallWidth, s.hallLength, s.hallHeight, s.walls, s.stringLights]);
    if (roomKey !== this.roomKey) {
      this.roomKey = roomKey;
      dispose(this.room);
      this.room.clear();
      this.room.add(buildRoom(s));
      if (s.stringLights) this.room.add(buildStringLights(s));
      this.light();
    }

    const look: Look = {
      linen: s.linen, accent: s.accent, centerpiece: s.centerpiece, chairCovers: s.chairCovers,
    };
    const present = new Set(data.pieces.map((p) => p.id));
    for (const [id, { group }] of this.built) {
      if (present.has(id)) continue;
      dispose(group);
      this.furniture.remove(group);
      this.built.delete(id);
    }
    for (const piece of data.pieces) {
      const names = data.names.get(piece.id) ?? [];
      const key = JSON.stringify([piece.kind, piece.label, piece.seats, look, names]);
      let entry = this.built.get(piece.id);
      if (entry?.key !== key) {
        if (entry) {
          dispose(entry.group);
          this.furniture.remove(entry.group);
        }
        const group = buildPiece(piece, look);
        group.userData.id = piece.id;
        if (isTable(piece)) {
          const seated = names.filter(Boolean).length;
          const tag = label(pieceName(piece), `${seated} of ${piece.seats}`);
          tag.position.y = 5.6;
          group.add(tag);
        }
        entry = { group, key };
        this.built.set(piece.id, entry);
        this.furniture.add(group);
      }
      entry.group.position.set(piece.x, 0, piece.z);
      entry.group.rotation.y = (piece.turn * Math.PI) / 180;
    }
    this.placeRing();
    if (first) this.setView(this.view);
    else this.showExtras();
    this.draw();
  }

  select(id: string | null): void {
    this.selected = id;
    this.placeRing();
    this.draw();
  }

  setEvening(on: boolean): void {
    this.evening = on;
    this.light();
    this.draw();
  }

  setView(view: View): void {
    this.view = view;
    if (!this.data) return;
    const { hallWidth: w, hallLength: l } = this.data.settings;
    const aspect = this.camera.aspect;
    const half = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    this.controls.enableRotate = view !== 'above';
    this.showExtras();
    if (view === 'above') {
      const height = Math.max((l * 1.1) / 2 / half, (w * 1.12) / 2 / (half * aspect));
      this.camera.position.set(0, height, 0.01);
      this.controls.target.set(0, 0, 0);
    } else if (view === 'door') {
      const door = this.data.pieces.find((p) => p.kind === 'door');
      this.camera.position.set((door?.x ?? 0) * 0.85, 5.5, (door?.z ?? l / 2) * 0.93);
      this.controls.target.set(0, 3.6, -l * 0.2);
    } else {
      this.controls.target.set(0, 0, 0);
      this.stepBackUntilRoomFits();
    }
    this.controls.update();
    this.draw();
  }

  /** Table tags crowd the view at eye level, and strung lights hide the plan from above. */
  private showExtras(): void {
    this.furniture.traverse((o) => {
      if (o instanceof THREE.Sprite) o.visible = this.view !== 'door';
    });
    const lights = this.room.getObjectByName('string-lights');
    if (lights) lights.visible = this.view !== 'above';
  }

  private stepBackUntilRoomFits(): void {
    const { hallWidth: w, hallLength: l, hallHeight: h } = this.data!.settings;
    const corners = [-w / 2, w / 2].flatMap((x) =>
      [-l / 2, l / 2].flatMap((z) => [0, h].map((y) => new THREE.Vector3(x, y, z))));
    const direction = new THREE.Vector3(0.5, 0.72, 0.86).normalize();
    for (let distance = 20; distance < 600; distance *= 1.04) {
      this.camera.position.copy(direction).multiplyScalar(distance);
      this.camera.lookAt(this.controls.target);
      this.camera.updateMatrixWorld();
      const fits = corners.every((c) => {
        const p = c.clone().project(this.camera);
        return p.z < 1 && Math.abs(p.x) < 0.96 && Math.abs(p.y) < 0.96;
      });
      if (fits) return;
    }
  }

  destroy(): void {
    cancelAnimationFrame(this.queued);
    this.resize.disconnect();
    this.canvas.removeEventListener('pointerdown', this.press);
    this.controls.dispose();
    dispose(this.scene);
    this.renderer.dispose();
  }

  private draw = (): void => {
    if (this.queued) return;
    this.queued = requestAnimationFrame(() => {
      this.queued = 0;
      this.renderer.render(this.scene, this.camera);
    });
  };

  private fit = (): void => {
    const { clientWidth: w, clientHeight: h } = this.canvas.parentElement!;
    if (!w || !h) return;
    const turned = this.camera.aspect > 1 !== w / h > 1;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (turned) this.setView(this.view);
    this.draw();
  };

  private light(): void {
    for (const g of [this.daylight, this.candlelight]) {
      g.traverse((o) => o instanceof THREE.Light && o.dispose());
      g.clear();
    }
    if (!this.data) return;
    const { hallWidth: w, hallLength: l, hallHeight: h, stringLights } = this.data.settings;
    this.scene.background = new THREE.Color(this.evening ? '#07130f' : '#c9d4c8');
    this.renderer.toneMappingExposure = this.evening ? 1.05 : 1;

    const sun = new THREE.DirectionalLight(this.evening ? '#ffcf99' : '#fffaf0', this.evening ? 0.35 : 2.1);
    sun.position.set(w * 0.35, Math.max(w, l) * 0.9, l * 0.25);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.05;
    const reach = Math.hypot(w, l) / 2 + 2;
    Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 400 });
    this.daylight.add(
      new THREE.HemisphereLight(this.evening ? '#a87c50' : '#ffffff', this.evening ? '#20140a' : '#9da79a', this.evening ? 0.6 : 1.9),
      sun,
    );
    if (this.evening) {
      for (const [x, z] of [[-0.25, -0.28], [0.25, -0.28], [-0.25, 0.22], [0.25, 0.22]] as const) {
        const glow = new THREE.PointLight('#ffca8c', stringLights ? 170 : 90, Math.max(w, l), 1.7);
        glow.position.set(w * x, h - 3.5, l * z);
        this.candlelight.add(glow);
      }
    }
  }

  private placeRing(): void {
    const piece = this.data?.pieces.find((p) => p.id === this.selected);
    this.ring.visible = piece !== undefined;
    if (!piece) return;
    const { w, d } = topSize(piece);
    const r = isTable(piece) ? Math.hypot(w, piece.kind === 'round' ? 0 : d) / 2 + 1.9 : Math.hypot(w, d) / 2 + 0.6;
    this.ring.scale.set(r, 1, r);
    this.ring.position.set(piece.x, 0.04, piece.z);
  }

  private ray(e: PointerEvent): THREE.Raycaster {
    const box = this.canvas.getBoundingClientRect();
    const ray = new THREE.Raycaster();
    ray.setFromCamera(
      new THREE.Vector2(((e.clientX - box.left) / box.width) * 2 - 1, 1 - ((e.clientY - box.top) / box.height) * 2),
      this.camera,
    );
    return ray;
  }

  private press = (e: PointerEvent): void => {
    if (e.button !== 0 || !e.isPrimary || !this.data) return;
    const hit = this.ray(e)
      .intersectObjects(this.furniture.children, true)
      .find((h) => !(h.object instanceof THREE.Sprite));
    let node: THREE.Object3D | null = hit?.object ?? null;
    while (node && node.userData.id === undefined) node = node.parent;
    const start = { x: e.clientX, y: e.clientY };

    if (!node) {
      // A tap on the floor clears the selection. A drag turns the room and keeps it.
      const release = (up: PointerEvent) => {
        if (Math.hypot(up.clientX - start.x, up.clientY - start.y) < 5) this.events.onSelect(null);
      };
      this.canvas.addEventListener('pointerup', release, { once: true });
      return;
    }

    const id = node.userData.id as string;
    const group = node;
    const floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), -hit!.point.y);
    const grab = hit!.point.clone().sub(group.position);
    const origin = group.position.clone();
    const { hallWidth, hallLength } = this.data.settings;
    let moved = false;
    this.events.onSelect(id);
    this.controls.enabled = false;
    this.canvas.setPointerCapture(e.pointerId);

    const drag = (m: PointerEvent) => {
      if (m.pointerId !== e.pointerId) return;
      if (!moved && Math.hypot(m.clientX - start.x, m.clientY - start.y) < 5) return;
      const at = this.ray(m).ray.intersectPlane(floor, new THREE.Vector3());
      if (!at) return;
      moved = true;
      group.position.x = THREE.MathUtils.clamp(snap(at.x - grab.x), -hallWidth / 2, hallWidth / 2);
      group.position.z = THREE.MathUtils.clamp(snap(at.z - grab.z), -hallLength / 2, hallLength / 2);
      this.ring.position.set(group.position.x, 0.04, group.position.z);
      this.draw();
    };
    const drop = (up: PointerEvent) => {
      if (up.pointerId !== e.pointerId) return;
      this.canvas.removeEventListener('pointermove', drag);
      this.canvas.removeEventListener('pointerup', drop);
      this.canvas.removeEventListener('pointercancel', drop);
      this.controls.enabled = true;
      if (!moved) return;
      if (up.type === 'pointercancel') {
        group.position.copy(origin);
        this.placeRing();
        this.draw();
      } else {
        this.events.onMove(id, group.position.x, group.position.z);
      }
    };
    this.canvas.addEventListener('pointermove', drag);
    this.canvas.addEventListener('pointerup', drop);
    this.canvas.addEventListener('pointercancel', drop);
  };
}

function dispose(root: THREE.Object3D): void {
  root.traverse((o) => {
    if (o instanceof THREE.InstancedMesh) o.dispose();
    if (o instanceof THREE.Mesh || o instanceof THREE.Sprite || o instanceof THREE.Line) {
      if (!(o instanceof THREE.Sprite) && !o.geometry.userData.shared) o.geometry.dispose();
      for (const m of [o.material].flat() as THREE.Material[]) {
        if ('map' in m && m.map instanceof THREE.Texture && !m.map.userData.shared) m.map.dispose();
        m.dispose();
      }
    }
  });
}
