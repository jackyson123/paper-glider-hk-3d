import * as THREE from "three";
import { PAPER, cardMaterial, cutEdge, facadeMaterial, paperBox } from "./paper";
import { landmarkById, type LandmarkId, type LandmarkSpec } from "../game/constants";

/**
 * The twelve pop-up landmarks. Each is built from printed cards and folded
 * volumes, base at y = 0, and is animated only by its hinge (in the scene) or
 * by its own moving part (wheel, ferry).
 */

export type LandmarkModel = {
  group: THREE.Group;
  height: number;
  /** Rotating parts to spin in the scene, with their speed in rad/s. */
  spin: { object: THREE.Object3D; speed: number }[];
  /** Parts that bob on the water. */
  bob: THREE.Object3D[];
};

function slab(w: number, h: number, d: number, colour: string, ink: string = PAPER.ink, opacity = 0.4): THREE.Mesh {
  return paperBox(w, h, d, cardMaterial(colour), { colour: ink, opacity });
}

function tower(
  w: number,
  h: number,
  d: number,
  colour: string,
  ink: string,
  style: "grid" | "stripes" | "round" = "grid",
): THREE.Mesh {
  const material = facadeMaterial(colour, ink, { w, h }, style);
  return paperBox(w, h, d, material, { colour: PAPER.inkSoft, opacity: 0.32 });
}

function pyramid(width: number, height: number, colour: string, sides = 4): THREE.Mesh {
  const geometry = new THREE.ConeGeometry(width, height, sides, 1, false);
  const mesh = new THREE.Mesh(geometry, cardMaterial(colour));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.add(cutEdge(geometry, PAPER.inkSoft, 0.35));
  return mesh;
}

function disc(radius: number, colour: string, thickness = 0.18): THREE.Mesh {
  const geometry = new THREE.CylinderGeometry(radius, radius, thickness, 20);
  const mesh = new THREE.Mesh(geometry, cardMaterial(colour));
  mesh.castShadow = true;
  return mesh;
}

function clockTower(spec: LandmarkSpec): LandmarkModel {
  const group = new THREE.Group();
  const base = slab(7.4, 3.2, 7.4, PAPER.sand);
  base.position.y = 1.6;
  group.add(base);

  const shaft = tower(4.4, 15, 4.4, spec.accent, spec.ink, "grid");
  shaft.position.y = 3.2 + 7.5;
  group.add(shaft);

  const band = slab(4.8, 0.7, 4.8, PAPER.cream, PAPER.inkSoft, 0.25);
  band.position.y = 13.4;
  group.add(band);

  const clockBody = slab(5, 3, 5, PAPER.cream, spec.ink, 0.3);
  clockBody.position.y = 19.6;
  group.add(clockBody);

  for (let i = 0; i < 4; i += 1) {
    const face = disc(1.1, PAPER.paperWhite, 0.16);
    face.rotation.x = Math.PI / 2;
    face.rotation.z = (i * Math.PI) / 2;
    const radius = 2.53;
    face.position.set(Math.sin((i * Math.PI) / 2) * radius, 19.9, Math.cos((i * Math.PI) / 2) * radius);
    face.rotation.y = (i * Math.PI) / 2;
    group.add(face);
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.7, 0.06), cardMaterial(PAPER.ink));
    hand.position.set(face.position.x, 20.15, face.position.z);
    hand.rotation.y = face.rotation.y;
    group.add(hand);
  }

  const roof = pyramid(3.6, 5.2, PAPER.roofRed, 4);
  roof.position.y = 23.8;
  group.add(roof);

  const tip = disc(0.16, PAPER.gold, 1.6);
  tip.position.y = 27.2;
  group.add(tip);

  return { group, height: 28, spin: [], bob: [] };
}

function ifc(spec: LandmarkSpec): LandmarkModel {
  const group = new THREE.Group();
  const podium = slab(9, 4, 9, PAPER.cream);
  podium.position.y = 2;
  group.add(podium);

  const lower = tower(6.4, 20, 6.4, spec.accent, spec.ink, "grid");
  lower.position.y = 14;
  group.add(lower);

  const middle = tower(5.4, 16, 5.4, spec.accent, spec.ink, "grid");
  middle.position.y = 32;
  group.add(middle);

  const crown = tower(4.2, 10, 4.2, PAPER.cream, PAPER.roofBlue, "grid");
  crown.position.y = 45;
  group.add(crown);

  for (let i = 0; i < 4; i += 1) {
    const fin = slab(0.24, 7, 1.5, PAPER.paperWhite, PAPER.roofBlue, 0.3);
    const angle = (i * Math.PI) / 2;
    fin.position.set(Math.sin(angle) * 2.2, 50.6, Math.cos(angle) * 2.2);
    fin.rotation.y = angle;
    group.add(fin);
  }

  const mast = disc(0.12, PAPER.inkSoft, 3);
  mast.position.y = 54.5;
  group.add(mast);

  return { group, height: 55, spin: [], bob: [] };
}

function boc(spec: LandmarkSpec): LandmarkModel {
  const group = new THREE.Group();
  const podium = slab(9.5, 3, 9.5, PAPER.sand);
  podium.position.y = 1.5;
  group.add(podium);

  const levels = [
    { w: 6.4, h: 16, y: 3 },
    { w: 5.4, h: 14, y: 19 },
    { w: 4.4, h: 12, y: 33 },
    { w: 3.2, h: 9, y: 45 },
  ];
  levels.forEach((level, index) => {
    const prisms = tower(level.w, level.h, level.w, spec.accent, spec.ink, index % 2 === 0 ? "grid" : "stripes");
    prisms.position.y = level.y + level.h / 2;
    prisms.position.x = (index % 2 === 0 ? 1 : -1) * 0.7;
    group.add(prisms);
    const brace = new THREE.Mesh(
      new THREE.BoxGeometry(level.w * 1.35, 0.4, 0.4),
      cardMaterial(PAPER.paperWhite),
    );
    brace.position.set(prisms.position.x, level.y + level.h * 0.62, level.w / 2);
    brace.rotation.z = 0.72;
    group.add(brace);
  });

  const mast = disc(0.1, PAPER.inkSoft, 8);
  mast.position.y = 51;
  group.add(mast);

  return { group, height: 52, spin: [], bob: [] };
}

function hkcec(spec: LandmarkSpec): LandmarkModel {
  const group = new THREE.Group();
  const podium = slab(16, 4, 9, PAPER.cream);
  podium.position.y = 2;
  group.add(podium);

  const hall = tower(13, 7, 8, spec.accent, spec.ink, "grid");
  hall.position.y = 7.5;
  group.add(hall);

  // The wing roof: a curved printed shell, open underneath, like a folded card.
  const roofGeometry = new THREE.CylinderGeometry(9, 9, 9.6, 20, 1, true, 0, Math.PI * 0.62);
  roofGeometry.rotateZ(Math.PI / 2);
  const roof = new THREE.Mesh(roofGeometry, cardMaterial(PAPER.paperWhite));
  roof.scale.set(1, 0.42, 1);
  roof.position.set(0, 11.4, 0);
  roof.rotation.y = Math.PI / 2;
  roof.rotation.z = 0.1;
  roof.castShadow = true;
  roof.receiveShadow = true;
  group.add(roof);

  const glass = tower(12, 3, 0.4, PAPER.glass, PAPER.roofBlue, "stripes");
  glass.position.set(0, 7.4, 4.2);
  group.add(glass);

  return { group, height: 16, spin: [], bob: [] };
}

function ferry(spec: LandmarkSpec): LandmarkModel {
  const group = new THREE.Group();
  const hull = slab(9, 2.4, 4.2, "#F6F1E4", spec.ink, 0.4);
  hull.position.y = 1.2;
  group.add(hull);
  const waterline = slab(9.2, 0.6, 4.4, "#2F6A50", PAPER.ink, 0.3);
  waterline.position.y = 0.5;
  group.add(waterline);

  const deck = slab(7, 2.2, 3.4, PAPER.paperWhite, PAPER.inkSoft, 0.3);
  deck.position.y = 3.4;
  group.add(deck);

  const cabin = tower(4.4, 1.8, 2.6, "#F6F1E4", "#2F6A50", "grid");
  cabin.position.y = 5.2;
  group.add(cabin);

  const funnel = slab(0.9, 1.8, 0.9, "#2F6A50", PAPER.ink, 0.2);
  funnel.position.set(-1.2, 6.6, 0);
  group.add(funnel);

  const flagPole = disc(0.05, PAPER.inkSoft, 2.6);
  flagPole.position.set(2.4, 7.4, 0);
  group.add(flagPole);

  const flag = slab(0.9, 0.6, 0.06, "#C9583B");
  flag.position.set(2.9, 8.3, 0);
  group.add(flag);

  return { group, height: 9, spin: [], bob: [group] };
}

function junk(spec: LandmarkSpec): LandmarkModel {
  const group = new THREE.Group();
  const hull = slab(9.5, 2.2, 3.4, "#8A5A3B", spec.ink, 0.35);
  hull.position.y = 1.2;
  hull.rotation.z = 0.02;
  group.add(hull);

  const deckRoof = slab(3.6, 1.4, 2.8, "#B4794F", PAPER.ink, 0.3);
  deckRoof.position.set(0.4, 2.9, 0);
  group.add(deckRoof);

  const mast1 = disc(0.09, "#6E4A2E", 8);
  mast1.position.set(-1.8, 5.2, 0);
  group.add(mast1);
  const mast2 = disc(0.08, "#6E4A2E", 7);
  mast2.position.set(1.6, 4.8, 0);
  group.add(mast2);

  const sail1 = slab(0.12, 5.4, 3.2, spec.accent, spec.ink, 0.4);
  sail1.position.set(-1.8, 5.6, 0.1);
  group.add(sail1);
  const sail2 = slab(0.12, 4.2, 2.6, spec.accent, spec.ink, 0.4);
  sail2.position.set(1.6, 5.0, 0.1);
  group.add(sail2);

  return { group, height: 9, spin: [], bob: [group] };
}

function peakTower(spec: LandmarkSpec): LandmarkModel {
  const group = new THREE.Group();
  const hill = slab(18, 5, 12, PAPER.hillNear, PAPER.roofGreen, 0.25);
  hill.position.y = 2.5;
  group.add(hill);

  const body = slab(8, 6, 7, spec.accent, spec.ink, 0.35);
  body.position.y = 8;
  group.add(body);

  const bowlGeometry = new THREE.CylinderGeometry(6.2, 3.6, 4.2, 16, 1, false);
  const bowl = new THREE.Mesh(bowlGeometry, cardMaterial(PAPER.paperWhite));
  bowl.position.y = 13.2;
  bowl.castShadow = true;
  group.add(bowl);

  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(6.1, 0.28, 6, 24),
    cardMaterial(PAPER.roofGold),
  );
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 15.2;
  group.add(rim);

  const antenna = disc(0.1, PAPER.inkSoft, 4);
  antenna.position.y = 17.4;
  group.add(antenna);

  return { group, height: 20, spin: [], bob: [] };
}

function xiqu(spec: LandmarkSpec): LandmarkModel {
  const group = new THREE.Group();
  const base = slab(11, 2, 10, PAPER.sand);
  base.position.y = 1;
  group.add(base);

  const body = tower(9, 11, 8.5, spec.accent, spec.ink, "stripes");
  body.position.y = 7.5;
  group.add(body);

  const roof = new THREE.Mesh(
    new THREE.TorusGeometry(5.6, 0.85, 8, 22, Math.PI * 1.35),
    cardMaterial(PAPER.roofRed),
  );
  roof.rotation.x = Math.PI / 2;
  roof.rotation.z = -0.5;
  roof.position.y = 13.2;
  roof.castShadow = true;
  group.add(roof);

  const lantern = disc(1.1, PAPER.roofGold, 1.6);
  lantern.position.y = 15;
  group.add(lantern);

  return { group, height: 17, spin: [], bob: [] };
}

function stonecutters(spec: LandmarkSpec): LandmarkModel {
  const group = new THREE.Group();
  const deckWidth = 108;
  const deck = slab(deckWidth, 1.4, 7, spec.accent, spec.ink, 0.35);
  deck.position.y = 46;
  group.add(deck);

  const rail = slab(deckWidth, 0.5, 0.4, PAPER.paperWhite, PAPER.inkSoft, 0.3);
  rail.position.set(0, 47, 3.3);
  group.add(rail);
  const rail2 = rail.clone();
  rail2.position.z = -3.3;
  group.add(rail2);

  [-34, 34].forEach((x) => {
    const legA = slab(1.2, 48, 1.2, PAPER.paperWhite, spec.ink, 0.3);
    legA.position.set(x, 24, 2.4);
    legA.rotation.x = 0.1;
    group.add(legA);
    const legB = legA.clone();
    legB.position.z = -2.4;
    legB.rotation.x = -0.1;
    group.add(legB);
    const cap = slab(5.4, 2.2, 6, spec.accent, spec.ink, 0.3);
    cap.position.set(x, 47.6, 0);
    group.add(cap);
  });

  const cableMaterial = new THREE.LineBasicMaterial({ color: PAPER.inkSoft, transparent: true, opacity: 0.55 });
  for (let i = -9; i <= 9; i += 1) {
    const x = i * 5.4;
    const towerX = x < 0 ? -34 : 34;
    const points = [new THREE.Vector3(x, 46.6, 0), new THREE.Vector3(towerX, 48.4, 0)];
    const geometry = new THREE.BufferGeometry().setFromPoints(points);
    group.add(new THREE.Line(geometry, cableMaterial));
  }

  return { group, height: 49, spin: [], bob: [] };
}

function observationWheel(spec: LandmarkSpec): LandmarkModel {
  const group = new THREE.Group();
  const base = slab(12, 2, 8, PAPER.sand);
  base.position.y = 1;
  group.add(base);

  [-4.4, 4.4].forEach((x) => {
    const leg = slab(1, 13, 1, PAPER.paperWhite, spec.ink, 0.3);
    leg.position.set(x, 7.5, 0);
    leg.rotation.z = x > 0 ? -0.24 : 0.24;
    group.add(leg);
  });

  const wheel = new THREE.Group();
  wheel.position.set(0, 16, 0);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(9, 0.3, 6, 30), cardMaterial(spec.accent));
  rim.castShadow = true;
  wheel.add(rim);
  const rimIn = new THREE.Mesh(new THREE.TorusGeometry(7.4, 0.16, 5, 26), cardMaterial(spec.ink));
  wheel.add(rimIn);

  for (let i = 0; i < 12; i += 1) {
    const angle = (i / 12) * Math.PI * 2;
    const spoke = slab(8.6, 0.16, 0.16, PAPER.paperWhite, PAPER.inkSoft, 0.2);
    spoke.position.set(Math.cos(angle) * 4.3, Math.sin(angle) * 4.3, 0);
    spoke.rotation.z = angle;
    wheel.add(spoke);
    const cabin = slab(1.5, 1.5, 1.3, i % 3 === 0 ? PAPER.roofRed : PAPER.glass, PAPER.inkSoft, 0.3);
    cabin.position.set(Math.cos(angle) * 9.4, Math.sin(angle) * 9.4, 0);
    wheel.add(cabin);
  }
  group.add(wheel);

  return { group, height: 26, spin: [{ object: wheel, speed: 0.18 }], bob: [] };
}

function peakTram(spec: LandmarkSpec): LandmarkModel {
  const group = new THREE.Group();
  const slope = slab(18, 0.8, 4, PAPER.hillNear, PAPER.roofGreen, 0.3);
  slope.position.y = 3;
  slope.rotation.z = 0.36;
  group.add(slope);

  const tram = new THREE.Group();
  const body = slab(7, 2.6, 3, spec.accent, spec.ink, 0.4);
  tram.add(body);
  const roof = slab(7.2, 0.4, 3.2, PAPER.paperWhite, PAPER.inkSoft, 0.3);
  roof.position.y = 1.5;
  tram.add(roof);
  for (let i = 0; i < 4; i += 1) {
    const window = slab(1.1, 1.1, 0.1, PAPER.glass, PAPER.roofBlue, 0.3);
    window.position.set(-2.4 + i * 1.6, 0.3, 1.55);
    tram.add(window);
  }
  tram.position.set(0, 5.4, 0);
  tram.rotation.z = 0.36;
  group.add(tram);

  return { group, height: 9, spin: [], bob: [] };
}

function coliseum(spec: LandmarkSpec): LandmarkModel {
  const group = new THREE.Group();
  const base = slab(18, 2, 14, PAPER.sand);
  base.position.y = 1;
  group.add(base);

  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(7.6, 8.6, 16, 4, 1, false),
    facadeMaterial(spec.accent, spec.ink, { w: 15, h: 16 }, "grid"),
  );
  body.rotation.y = Math.PI / 4;
  body.position.y = 10;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  const roofBand = new THREE.Mesh(
    new THREE.CylinderGeometry(7.9, 7.9, 1.4, 4, 1, false),
    cardMaterial(PAPER.roofRed),
  );
  roofBand.rotation.y = Math.PI / 4;
  roofBand.position.y = 18.4;
  group.add(roofBand);

  const crown = pyramid(3.2, 3.4, PAPER.paperWhite, 4);
  crown.position.y = 20.6;
  group.add(crown);

  return { group, height: 22, spin: [], bob: [] };
}

const BUILDERS: Record<LandmarkId, (spec: LandmarkSpec) => LandmarkModel> = {
  clocktower: clockTower,
  ifc,
  boc,
  hkcec,
  ferry,
  junk,
  peaktower: peakTower,
  xiqu,
  bridge: stonecutters,
  wheel: observationWheel,
  peaktram: peakTram,
  coliseum,
};

export function buildLandmark(id: LandmarkId): LandmarkModel {
  const spec = landmarkById(id);
  const model = BUILDERS[id](spec);
  model.group.name = `landmark-${id}`;
  model.group.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
    }
  });
  return model;
}

/** True for the models that float instead of standing on land. */
export function isFloating(id: LandmarkId): boolean {
  return id === "ferry" || id === "junk";
}

/** True for the model that spans the harbour. */
export function isSpanning(id: LandmarkId): boolean {
  return id === "bridge";
}
