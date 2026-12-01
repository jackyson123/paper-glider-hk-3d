import * as THREE from "three";
import { PAPER, cardMaterial, cutEdge, facadeMaterial, waterTexture } from "./paper";
import { hashSeed, mulberry32 } from "../game/rng";
import { TUNING, GATE_COLOR, GATE_INK } from "../game/constants";

/** The printed harbour itself: sky, water, shores, skyline, hills and clouds. */

export const NEAR_Z = 60;
export const FAR_Z = -1200;
export const WATER_EDGE = 46;

function randomFor(seed: number, index: number, salt: number): () => number {
  return mulberry32(hashSeed(seed, index, salt));
}

// A deterministic row of props that follows the flight.
export class Recycler<T extends THREE.Object3D> {
  private items = new Map<number, T>();
  private free: T[] = [];

  constructor(
    private readonly parent: THREE.Object3D,
    private readonly spacing: number,
    private readonly ahead: number,
    private readonly behind: number,
    private readonly make: (index: number) => T | null,
    private readonly skip?: (index: number) => boolean,
  ) {}

  update(travel: number): void {
    const first = Math.floor((travel - this.behind) / this.spacing);
    const last = Math.floor((travel + this.ahead) / this.spacing);
    for (const [index, item] of this.items) {
      if (index < first - 1 || index > last + 1) {
        this.parent.remove(item);
        this.items.delete(index);
        this.free.push(item);
      }
    }
    for (let index = first; index <= last; index += 1) {
      if (this.items.has(index)) continue;
      if (this.skip?.(index)) continue;
      let item: T | null;
      if (this.free.length > 0) {
        item = this.free.pop() ?? null;
      } else {
        item = this.make(index);
      }
      if (!item) continue;
      item.position.z = -(index * this.spacing - travel);
      this.parent.add(item);
      this.items.set(index, item);
    }
    for (const [index, item] of this.items) {
      item.position.z = -(index * this.spacing - travel);
    }
  }
}

export function createSky(): THREE.Group {
  const group = new THREE.Group();
  const texture = (() => {
    const canvas = document.createElement("canvas");
    canvas.width = 32;
    canvas.height = 512;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    const gradient = ctx.createLinearGradient(0, 0, 0, 512);
    gradient.addColorStop(0, "#9CC8E4");
    gradient.addColorStop(0.3, "#BEDDEE");
    gradient.addColorStop(0.56, "#DDEDF5");
    gradient.addColorStop(0.78, "#F8E8CE");
    gradient.addColorStop(1, "#F6DFC0");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 32, 512);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  })();

  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(900, 24, 16),
    new THREE.MeshBasicMaterial({ map: texture, side: THREE.BackSide, fog: false, depthWrite: false }),
  );
  dome.renderOrder = -10;
  group.add(dome);

  const sun = new THREE.Mesh(
    new THREE.CircleGeometry(26, 28),
    new THREE.MeshBasicMaterial({ color: "#FFF6DF", fog: false, transparent: true, opacity: 0.95 }),
  );
  sun.position.set(-210, 150, -640);
  group.add(sun);

  const halo = new THREE.Mesh(
    new THREE.RingGeometry(30, 44, 32),
    new THREE.MeshBasicMaterial({ color: "#FFEFCB", fog: false, transparent: true, opacity: 0.35, side: THREE.DoubleSide }),
  );
  halo.position.copy(sun.position);
  halo.position.z += 2;
  group.add(halo);

  return group;
}

export function createWater(): { mesh: THREE.Group; update: (travel: number) => void } {
  const texture = waterTexture().clone();
  texture.needsUpdate = true;
  texture.repeat.set(26, 130);
  const material = new THREE.MeshStandardMaterial({
    map: texture,
    color: 0xffffff,
    roughness: 1,
    metalness: 0,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2600, 6200), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(0, 0, -2600);
  mesh.receiveShadow = true;

  const group = new THREE.Group();
  group.add(mesh);

  // Wide printed current bands: the harbour reads as layers of paper, not a flat fill.
  const bandMaterial = cardMaterial(PAPER.waterDeep, { opacity: 0.35 });
  for (let i = 0; i < 7; i += 1) {
    const band = new THREE.Mesh(new THREE.PlaneGeometry(50 + (i % 3) * 40, 900), bandMaterial);
    band.rotation.x = -Math.PI / 2;
    band.position.set(-90 + i * 30, 0.03, -100 - i * 260);
    group.add(band);
  }

  return {
    mesh: group,
    update: (travel) => {
      texture.offset.y = -(travel / 6200) * 130;
      texture.offset.x = Math.sin(travel * 0.002) * 0.004;
    },
  };
}

/** Ground print for the two shores: paving, lawns and little printed trees. */
function shoreTexture(): THREE.Texture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas");
  ctx.fillStyle = "#EBD3A4";
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = "rgba(150,112,70,0.45)";
  ctx.lineWidth = 2;
  for (let i = 0; i < 8; i += 1) {
    ctx.beginPath();
    ctx.moveTo(0, i * 32 + 8);
    ctx.lineTo(256, i * 32 + 14);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i * 36 + 12, 0);
    ctx.lineTo(i * 36 + 18, 256);
    ctx.stroke();
  }
  ctx.fillStyle = "rgba(110,154,120,0.6)";
  for (let i = 0; i < 14; i += 1) {
    ctx.beginPath();
    ctx.arc(Math.random() * 256, Math.random() * 256, 4 + Math.random() * 7, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = "rgba(201,88,59,0.25)";
  for (let i = 0; i < 8; i += 1) {
    ctx.fillRect(Math.random() * 250, Math.random() * 250, 10, 6);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function createShore(side: -1 | 1): THREE.Group {
  const group = new THREE.Group();
  const texture = shoreTexture();
  texture.repeat.set(6, 60);
  const material = new THREE.MeshStandardMaterial({ map: texture, roughness: 1, metalness: 0 });
  const length = 4200;
  const board = new THREE.Mesh(new THREE.BoxGeometry(240, 1.4, length), material);
  board.position.set(side * (WATER_EDGE + 120), 0.7, -length / 2 + 120);
  board.receiveShadow = true;
  group.add(board);

  // The cut sea wall: a pale edge and a dark line, exactly as a cut card would show.
  const wall = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.4, length), cardMaterial(PAPER.paperWhite));
  wall.position.set(side * WATER_EDGE, 0.2, -length / 2 + 120);
  wall.receiveShadow = true;
  wall.castShadow = true;
  group.add(wall);

  const inkLine = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.22, length), cardMaterial(PAPER.inkSoft));
  inkLine.position.set(side * (WATER_EDGE - 0.3), 1.42, -length / 2 + 120);
  group.add(inkLine);

  return group;
}

function paperCloud(random: () => number): THREE.Object3D {
  const group = new THREE.Group();
  const width = 16 + random() * 22;
  const puffs = 3 + Math.floor(random() * 3);
  for (let i = 0; i < puffs; i += 1) {
    const radius = width * (0.16 + random() * 0.16);
    const geometry = new THREE.SphereGeometry(radius, 12, 8);
    const mesh = new THREE.Mesh(geometry, cardMaterial(PAPER.paperWhite));
    mesh.scale.y = 0.5;
    mesh.position.set((i - puffs / 2) * width * 0.22, random() * 2, random() * 2);
    group.add(mesh);
  }
  const under = new THREE.Mesh(new THREE.SphereGeometry(width * 0.22, 10, 6), cardMaterial("#EAF3F9"));
  under.scale.set(2.6, 0.32, 1);
  under.position.set(0, -1.1, -1.4);
  group.add(under);
  return group;
}

function skylineBuilding(random: () => number, side: -1 | 1): THREE.Object3D {
  const group = new THREE.Group();
  const palette = [
    { body: "#F6E9CE", ink: "#3E6478" },
    { body: "#E9DCBE", ink: "#3F6E58" },
    { body: "#F0D6BE", ink: "#9C3F2A" },
    { body: "#D3E1E5", ink: "#37505F" },
    { body: "#F3E2CC", ink: "#8A5A2A" },
    { body: "#DFE8D2", ink: "#3F6E52" },
    { body: "#EFCFC0", ink: "#8C4433" },
  ];
  const count = 2 + Math.floor(random() * 3);
  for (let i = 0; i < count; i += 1) {
    const tone = palette[Math.floor(random() * palette.length)];
    const w = 4.5 + random() * 6;
    const h = 4 + random() * 22;
    const d = 4.5 + random() * 5;
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      facadeMaterial(tone.body, tone.ink, { w, h }, "grid"),
    );
    const along = side * (58 + random() * 40);
    mesh.position.set(along, h / 2 + 1.4, (i - count / 2) * 7 + random() * 3);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    mesh.add(cutEdge(mesh.geometry, PAPER.inkSoft, 0.28));

    const cap = new THREE.Mesh(new THREE.BoxGeometry(w * 1.06, 0.7, d * 1.06), cardMaterial(tone.ink));
    cap.position.set(mesh.position.x, h + 1.75, mesh.position.z);
    cap.castShadow = true;
    group.add(cap);

    if (h > 14 && random() < 0.55) {
      const mast = new THREE.Mesh(new THREE.BoxGeometry(0.18, 3.6, 0.18), cardMaterial(PAPER.inkSoft));
      mast.position.set(mesh.position.x, h + 3.9, mesh.position.z);
      group.add(mast);
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.22, 6, 5), cardMaterial(PAPER.roofRed));
      beacon.position.set(mesh.position.x, h + 5.7, mesh.position.z);
      group.add(beacon);
    } else if (random() < 0.5) {
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 1.3, 8), cardMaterial(PAPER.paperWhite));
      tank.position.set(mesh.position.x + side * 1.2, h + 2.1, mesh.position.z);
      tank.castShadow = true;
      group.add(tank);
    }
  }
  return group;
}

/** A little paper tree: trunk plus three stacked leafy cards. */
const treeParts = {
  trunkGeometry: new THREE.BoxGeometry(0.34, 2.2, 0.34),
  crowns: [0, 1, 2].map((i) => new THREE.ConeGeometry(1.7 - i * 0.35, 1.8, 7)),
  trunkMaterial: cardMaterial("#A9744A"),
  leafMaterials: [cardMaterial("#6E9A78"), cardMaterial("#5C8A72")],
};

function paperTree(random: () => number): THREE.Object3D {
  const group = new THREE.Group();
  const trunk = new THREE.Mesh(treeParts.trunkGeometry, treeParts.trunkMaterial);
  trunk.position.y = 1.1;
  group.add(trunk);
  const leaf = treeParts.leafMaterials[random() < 0.5 ? 0 : 1];
  treeParts.crowns.forEach((geometry, i) => {
    const crown = new THREE.Mesh(geometry, leaf);
    crown.position.y = 2.2 + i * 1.05;
    crown.castShadow = true;
    group.add(crown);
  });
  return group;
}

/** A small harbour boat far out on the water. */
function paperBoat(random: () => number): THREE.Object3D {
  const group = new THREE.Group();
  const hull = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1, 1.8), cardMaterial("#F2E7D2"));
  hull.position.y = 0.6;
  group.add(hull);
  const trim = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.26, 1.9), cardMaterial(PAPER.roofGreen));
  trim.position.y = 0.22;
  group.add(trim);
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.1, 1.3), cardMaterial(PAPER.paperWhite));
  cabin.position.set(-0.5, 1.6, 0);
  group.add(cabin);
  const flag = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.55, 0.06), cardMaterial(PAPER.roofRed));
  flag.position.set(1.4, 2.4, 0);
  group.add(flag);
  group.rotation.y = random() * 0.6 - 0.3;
  return group;
}

function hillLayer(random: () => number, side: -1 | 1): THREE.Object3D {
  const group = new THREE.Group();
  const tone = random() < 0.5 ? PAPER.hillMid : PAPER.hillFar;
  const baseY = 1.4;
  const layers = 2 + Math.floor(random() * 2);
  for (let layer = 0; layer < layers; layer += 1) {
    const width = 70 + random() * 90;
    const height = 30 + random() * 46 - layer * 6;
    const points: [number, number][] = [
      [-width / 2, 0],
      [-width * 0.33, height * 0.52],
      [-width * 0.16, height * 0.72],
      [0, height],
      [width * 0.2, height * 0.68],
      [width * 0.38, height * 0.4],
      [width / 2, 0],
    ];
    const shape = new THREE.Shape();
    points.forEach(([x, y], i) => (i === 0 ? shape.moveTo(x, y) : shape.lineTo(x, y)));
    shape.closePath();
    const geometry = new THREE.ExtrudeGeometry(shape, { depth: 2.2, bevelEnabled: false });
    const mesh = new THREE.Mesh(geometry, cardMaterial(layer === 0 ? tone : PAPER.hillFar));
    mesh.position.set(side * (140 + layer * 55 + random() * 20), baseY + layer * 4, -layer * 18);
    mesh.rotation.y = side * 0.12;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.add(cutEdge(geometry, PAPER.roofGreen, 0.22));
    group.add(mesh);
  }
  return group;
}

function waveStrip(random: () => number): THREE.Object3D {
  const group = new THREE.Group();
  const count = 1 + Math.floor(random() * 3);
  for (let i = 0; i < count; i += 1) {
    const length = 7 + random() * 20;
    const geometry = new THREE.PlaneGeometry(length, 0.7 + random() * 0.7);
    const mesh = new THREE.Mesh(geometry, cardMaterial(PAPER.paperWhite, { opacity: 0.55 }));
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set((random() * 2 - 1) * 44, 0.1 + i * 0.02, (random() * 2 - 1) * 6);
    mesh.rotation.z = (random() * 2 - 1) * 0.25;
    group.add(mesh);
  }
  return group;
}

export type Harbour = {
  group: THREE.Group;
  update: (travel: number, cameraZ?: number, cameraX?: number) => void;
  water: THREE.Object3D;
};

export function createHarbour(seed: number): Harbour {
  const group = new THREE.Group();
  const sky = createSky();
  group.add(sky);

  const water = createWater();
  group.add(water.mesh);

  group.add(createShore(-1), createShore(1));

  // Both sides use their own recycler so each keeps its own rhythm.
  const hillLeft = new Recycler<THREE.Object3D>(group, 120, 860, 200, (index) => hillLayer(randomFor(seed, index, 21), -1));
  const hillRight = new Recycler<THREE.Object3D>(group, 150, 860, 200, (index) => hillLayer(randomFor(seed, index, 22), 1));

  const skylineLeft = new Recycler<THREE.Object3D>(group, 24, 620, 120, (index) =>
    skylineBuilding(randomFor(seed, index, 31), -1),
  );
  const skylineRight = new Recycler<THREE.Object3D>(group, 26, 620, 120, (index) =>
    skylineBuilding(randomFor(seed, index, 32), 1),
  );

  const clouds = new Recycler<THREE.Object3D>(group, 52, 780, 160, (index) => {
    const random = randomFor(seed, index, 41);
    const cloud = paperCloud(random);
    cloud.position.set((random() * 2 - 1) * 240, 58 + random() * 34, 0);
    return cloud;
  });

  const waves = new Recycler<THREE.Object3D>(group, 13, 320, 40, (index) => waveStrip(randomFor(seed, index, 51)));

  const treesLeft = new Recycler<THREE.Object3D>(
    group,
    9,
    420,
    60,
    (index) => {
      const random = randomFor(seed, index, 61);
      random();
      const tree = paperTree(random);
      tree.position.set(-1 * (48.5 + random() * 6), 1.4, (random() - 0.5) * 6);
      return tree;
    },
    (index) => randomFor(seed, index, 61)() < 0.35,
  );
  const treesRight = new Recycler<THREE.Object3D>(
    group,
    9,
    420,
    60,
    (index) => {
      const random = randomFor(seed, index, 62);
      random();
      const tree = paperTree(random);
      tree.position.set(48.5 + random() * 6, 1.4, (random() - 0.5) * 6);
      return tree;
    },
    (index) => randomFor(seed, index, 62)() < 0.35,
  );

  const boats = new Recycler<THREE.Object3D>(group, 110, 520, 120, (index) => {
    const random = randomFor(seed, index, 71);
    const boat = paperBoat(random);
    boat.position.set((random() * 2 - 1) * 30, 0, 0);
    return boat;
  });

  const backdrop = new THREE.Group();
  for (let layer = 0; layer < 3; layer += 1) {
    const random = randomFor(seed, layer, 81);
    const height = 96 - layer * 22;
    const points: [number, number][] = [[-760, 0]];
    const steps = 12;
    for (let i = 0; i <= steps; i += 1) {
      const x = -760 + (1520 * i) / steps;
      points.push([x, height * (0.35 + random() * 0.65)]);
    }
    points.push([760, 0]);
    const shape = new THREE.Shape();
    points.forEach(([x, y], i) => (i === 0 ? shape.moveTo(x, y) : shape.lineTo(x, y)));
    shape.closePath();
    const geometry = new THREE.ExtrudeGeometry(shape, { depth: 2, bevelEnabled: false });
    const ridge = new THREE.Mesh(geometry, cardMaterial(layer === 0 ? "#B9CFC2" : layer === 1 ? "#CBDDD2" : "#DCE9E1"));
    ridge.position.set(0, 0, -720 - layer * 90);
    ridge.castShadow = false;
    backdrop.add(ridge);
  }
  group.add(backdrop);


  return {
    group,
    update: (travel, cameraZ = 0, cameraX = 0) => {
      backdrop.position.set(cameraX * 0.35, 0, cameraZ);
      hillLeft.update(travel);
      hillRight.update(travel);
      skylineLeft.update(travel);
      skylineRight.update(travel);
      clouds.update(travel);
      waves.update(travel);
      treesLeft.update(travel);
      treesRight.update(travel);
      boats.update(travel);
      water.update(travel);
      sky.position.set(0, 0, 0);
    },
    water: water.mesh,
  };
}

/** A golden wind ring, built from card: rim, inner ink line, four paper flags. */
export function buildGate(): { group: THREE.Group; flags: THREE.Object3D[] } {
  const group = new THREE.Group();
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(TUNING.gateRadius, 0.24, 8, 34),
    cardMaterial(GATE_COLOR),
  );
  group.add(rim);

  const inner = new THREE.Mesh(
    new THREE.TorusGeometry(TUNING.gateRadius - 0.42, 0.06, 6, 30),
    cardMaterial(GATE_INK),
  );
  group.add(inner);

  const flags: THREE.Object3D[] = [];
  for (let i = 0; i < 4; i += 1) {
    const angle = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const flag = new THREE.Mesh(
      new THREE.ConeGeometry(0.42, 1.3, 3),
      cardMaterial(i % 2 === 0 ? "#E0573D" : PAPER.paperWhite),
    );
    flag.position.set(Math.cos(angle) * (TUNING.gateRadius + 0.4), Math.sin(angle) * (TUNING.gateRadius + 0.4), 0);
    flag.rotation.z = angle - Math.PI / 2;
    group.add(flag);
    flags.push(flag);
  }

  return { group, flags };
}

/** A flock hazard: paper gull with flapping wings. */
export function buildGull(): { group: THREE.Group; left: THREE.Mesh; right: THREE.Mesh } {
  const group = new THREE.Group();
  const body = new THREE.Mesh(new THREE.ConeGeometry(0.42, 2.2, 6), cardMaterial(PAPER.paperWhite));
  body.rotation.x = Math.PI / 2;
  group.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 6), cardMaterial(PAPER.paperWhite));
  head.position.z = -1.2;
  group.add(head);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.4, 5), cardMaterial(PAPER.roofGold));
  beak.rotation.x = -Math.PI / 2;
  beak.position.z = -1.55;
  group.add(beak);

  const wingGeometry = new THREE.PlaneGeometry(2.6, 0.9, 2, 1);
  const wingMaterial = cardMaterial("#F6F2E6");
  const left = new THREE.Mesh(wingGeometry, wingMaterial);
  left.position.set(-1.25, 0.12, 0);
  left.rotation.z = 0.2;
  const right = new THREE.Mesh(wingGeometry, wingMaterial);
  right.position.set(1.25, 0.12, 0);
  right.rotation.z = -0.2;
  left.castShadow = true;
  right.castShadow = true;
  group.add(left, right);

  return { group, left, right };
}

/** A ferry mast: hull plus a pole you do not want to meet. */
export type MastView = { group: THREE.Group; setHeight: (height: number) => void };

export function buildMast(height: number): MastView {
  const group = new THREE.Group();
  const hull = new THREE.Mesh(new THREE.BoxGeometry(7, 1.6, 3.2), cardMaterial("#F0E8D6"));
  hull.position.y = 0.8;
  hull.castShadow = true;
  group.add(hull);

  const trim = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.34, 3.4), cardMaterial(PAPER.roofGreen));
  trim.position.y = 0.35;
  group.add(trim);

  // One unit tall, scaled to the mast's height, so a recycled mast can be
  // any height without building new geometry.
  const pole = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1, 0.55), cardMaterial(PAPER.inkSoft));
  pole.castShadow = true;
  group.add(pole);

  const bars: THREE.Mesh[] = [];
  for (let i = 0; i < 3; i += 1) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.22, 0.22), cardMaterial(PAPER.gold));
    bars.push(bar);
    group.add(bar);
  }

  const flag = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.8, 0.08), cardMaterial("#E0573D"));
  group.add(flag);

  const setHeight = (next: number) => {
    pole.scale.y = next;
    pole.position.y = next / 2;
    bars.forEach((bar, index) => {
      bar.position.y = next * (0.55 + index * 0.14);
    });
    flag.position.set(0.85, next - 0.6, 0);
  };
  setHeight(height);

  return { group, setHeight };
}

/** A thermal: warm chevrons climbing a soft column, read at a glance. */
export function buildThermal(radius: number): { group: THREE.Group; animate: (time: number) => void } {
  const group = new THREE.Group();
  const arrows: THREE.Mesh[] = [];
  const shape = new THREE.Shape();
  shape.moveTo(-0.85, 0.3);
  shape.lineTo(0, -0.2);
  shape.lineTo(0.85, 0.3);
  shape.lineTo(0.85, 0.55);
  shape.lineTo(0, 0.05);
  shape.lineTo(-0.85, 0.55);
  shape.closePath();
  const geometry = new THREE.ShapeGeometry(shape);

  for (let i = 0; i < 5; i += 1) {
    const arrow = new THREE.Mesh(geometry, cardMaterial(i % 2 === 0 ? "#F2CE96" : "#E8B878", { opacity: 0.75 }));
    arrow.position.set((i % 2 === 0 ? -1 : 1) * radius * 0.22, i * 3.2, 0);
    arrow.scale.setScalar(0.72);
    arrow.rotation.z = Math.PI + (i % 2 === 0 ? -0.12 : 0.12);
    group.add(arrow);
    arrows.push(arrow);
  }

  const base = new THREE.Mesh(
    new THREE.CircleGeometry(radius * 0.75, 22),
    new THREE.MeshBasicMaterial({ color: "#F4D9A8", transparent: true, opacity: 0.22, depthWrite: false }),
  );
  base.rotation.x = -Math.PI / 2;
  base.position.y = 0.06;
  group.add(base);

  return {
    group,
    animate: (time) => {
      arrows.forEach((arrow, index) => {
        const offset = (time * 2.4 + index * 3.2) % 16;
        arrow.position.y = offset;
        const fade = 1 - offset / 16;
        arrow.scale.setScalar(0.5 + fade * 0.6);
      });
    },
  };
}

/** Gust zone: a few pale paper chevrons, the print a draught would make. */
export function buildGust(): THREE.Group {
  const group = new THREE.Group();
  const material = cardMaterial("#F7FCFE", { opacity: 0.8 });
  for (let i = 0; i < 4; i += 1) {
    const shape = new THREE.Shape();
    shape.moveTo(-1.1, 0.35);
    shape.lineTo(0, -0.25);
    shape.lineTo(1.1, 0.35);
    shape.lineTo(1.1, 0.62);
    shape.lineTo(0, 0.05);
    shape.lineTo(-1.1, 0.62);
    shape.closePath();
    const chevron = new THREE.Mesh(new THREE.ShapeGeometry(shape), material);
    chevron.position.set((i - 1.5) * 1.9, i * 1.6 - 2, 0);
    chevron.rotation.z = -0.18;
    group.add(chevron);
  }
  return group;
}
