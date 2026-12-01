import * as THREE from "three";
import { PAPER, cardMaterial, cutEdge, paperTile } from "./paper";
import type { PlaneId, PlaneSpec } from "../game/constants";

/**
 * The three folded aircraft, built from thin printed cards.
 * Local space: nose toward -Z, right wing toward +X, up +Y.
 */

type Part = { mesh: THREE.Mesh; material: THREE.MeshStandardMaterial };

function flatWing(points: [number, number][], thickness: number, material: THREE.MeshStandardMaterial): THREE.Mesh {
  const shape = new THREE.Shape();
  points.forEach(([x, z], index) => {
    if (index === 0) shape.moveTo(x, -z);
    else shape.lineTo(x, -z);
  });
  shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false });
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, 0, 0);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function fin(points: [number, number][], thickness: number, material: THREE.MeshStandardMaterial): THREE.Mesh {
  const shape = new THREE.Shape();
  points.forEach(([z, y], index) => {
    if (index === 0) shape.moveTo(-z, y);
    else shape.lineTo(-z, y);
  });
  shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false });
  geometry.translate(0, 0, -thickness / 2);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = true;
  return mesh;
}

function crease(points: [number, number][], colour: string, y = 0.035): THREE.Line {
  const geometry = new THREE.BufferGeometry().setFromPoints(
    points.map(([x, z]) => new THREE.Vector3(x, y, z)),
  );
  return new THREE.Line(geometry, new THREE.LineBasicMaterial({ color: colour, transparent: true, opacity: 0.8 }));
}

export type GliderModel = {
  group: THREE.Group;
  left: THREE.Group;
  right: THREE.Group;
  fin: THREE.Object3D;
  update: (time: number, bank: number, speed: number, stalled: boolean) => void;
};

export function buildGlider(plane: PlaneSpec): GliderModel {
  const group = new THREE.Group();
  const bodyMaterial = cardMaterial(plane.accent);
  const accentMaterial = cardMaterial(plane.ink);
  const stampMaterial = cardMaterial("#C9583B");

  const left = new THREE.Group();
  const right = new THREE.Group();

  const addEdge = (mesh: THREE.Mesh) => {
    const lines = cutEdge(mesh.geometry, PAPER.inkSoft, 0.5);
    mesh.add(lines);
  };

  if (plane.id === "classic") {
    const body = flatWing(
      [
        [0, -2.4],
        [0.34, -1.6],
        [0.3, 1.5],
        [-0.3, 1.5],
        [-0.34, -1.6],
      ],
      0.09,
      bodyMaterial,
    );
    addEdge(body);
    group.add(body);

    const wingRight = flatWing(
      [
        [0.06, -1.5],
        [2.5, 1.25],
        [2.42, 1.62],
        [0.06, 0.85],
      ],
      0.07,
      bodyMaterial,
    );
    addEdge(wingRight);
    right.add(wingRight);

    const wingLeft = flatWing(
      [
        [-0.06, -1.5],
        [-0.06, 0.85],
        [-2.42, 1.62],
        [-2.5, 1.25],
      ],
      0.07,
      bodyMaterial,
    );
    addEdge(wingLeft);
    left.add(wingLeft);

    const tail = fin(
      [
        [1.1, 0],
        [1.55, 0.95],
        [1.45, 1.45],
        [1.05, 1.42],
        [1.05, 0.02],
      ],
      0.06,
      bodyMaterial,
    );
    group.add(tail);

    group.add(crease([[0, -2.3], [0, 1.45]] as [number, number][], PAPER.inkSoft, 0.05));
    group.add(crease([[0.06, -1.4], [2.4, 1.3]] as [number, number][], PAPER.inkSoft, 0.04));
    group.add(crease([[-0.06, -1.4], [-2.4, 1.3]] as [number, number][], PAPER.inkSoft, 0.04));

    const stamp = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.012, 0.42), stampMaterial);
    stamp.position.set(1.35, 0.075, 0.86);
    stamp.rotation.y = -0.5;
    group.add(stamp);

    const stripeR = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.02, 1.1), accentMaterial);
    stripeR.position.set(1.75, 0.07, 0.72);
    stripeR.rotation.y = 0.35;
    right.add(stripeR);
    const stripeL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.02, 1.1), accentMaterial);
    stripeL.position.set(-1.75, 0.07, 0.72);
    stripeL.rotation.y = -0.35;
    left.add(stripeL);

    const canopy = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.8, 3), accentMaterial);
    canopy.rotation.x = -Math.PI / 2;
    canopy.position.set(0, 0.13, -0.7);
    group.add(canopy);
  } else if (plane.id === "dart") {
    const body = flatWing(
      [
        [0, -2.8],
        [0.42, -0.8],
        [0.36, 1.7],
        [-0.36, 1.7],
        [-0.42, -0.8],
      ],
      0.08,
      bodyMaterial,
    );
    addEdge(body);
    group.add(body);

    const wingRight = flatWing(
      [
        [0.04, -0.9],
        [1.85, 1.5],
        [1.72, 1.78],
        [0.04, 1.1],
      ],
      0.06,
      bodyMaterial,
    );
    addEdge(wingRight);
    right.add(wingRight);

    const wingLeft = flatWing(
      [
        [-0.04, -0.9],
        [-0.04, 1.1],
        [-1.72, 1.78],
        [-1.85, 1.5],
      ],
      0.06,
      bodyMaterial,
    );
    addEdge(wingLeft);
    left.add(wingLeft);

    const finMesh = fin(
      [
        [0.6, 0],
        [1.6, 1.15],
        [1.55, 1.75],
        [0.95, 1.7],
        [0.65, 0.02],
      ],
      0.055,
      accentMaterial,
    );
    group.add(finMesh);

    group.add(crease([[0, -2.7], [0, 1.65]] as [number, number][], PAPER.inkSoft, 0.045));
    group.add(crease([[0.04, -0.8], [1.7, 1.6]] as [number, number][], PAPER.inkSoft, 0.035));
    group.add(crease([[-0.04, -0.8], [-1.7, 1.6]] as [number, number][], PAPER.inkSoft, 0.035));

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.012, 0.16), accentMaterial);
    stripe.position.set(0, 0.055, -1.6);
    group.add(stripe);

    const tipR = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.018, 0.8), accentMaterial);
    tipR.position.set(1.2, 0.06, 1.1);
    right.add(tipR);
    const tipL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.018, 0.8), accentMaterial);
    tipL.position.set(-1.2, 0.06, 1.1);
    left.add(tipL);

    const canopy = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.8, 3), accentMaterial);
    canopy.rotation.x = -Math.PI / 2;
    canopy.position.set(0, 0.11, -0.9);
    group.add(canopy);
  } else {
    const body = flatWing(
      [
        [0, -2.2],
        [0.3, -1.3],
        [0.26, 1.4],
        [-0.26, 1.4],
        [-0.3, -1.3],
      ],
      0.1,
      bodyMaterial,
    );
    addEdge(body);
    group.add(body);

    const wingRight = flatWing(
      [
        [0.06, -1.4],
        [3.1, -0.2],
        [3.1, 0.7],
        [0.06, 0.95],
      ],
      0.06,
      bodyMaterial,
    );
    addEdge(wingRight);
    right.add(wingRight);

    const tipRight = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.5, 1.5), accentMaterial);
    tipRight.position.set(3.1, 0.24, 0.24);
    tipRight.rotation.z = -0.35;
    right.add(tipRight);

    const wingLeft = flatWing(
      [
        [-0.06, -1.4],
        [-0.06, 0.95],
        [-3.1, 0.7],
        [-3.1, -0.2],
      ],
      0.06,
      bodyMaterial,
    );
    addEdge(wingLeft);
    left.add(wingLeft);

    const tipLeft = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.5, 1.5), accentMaterial);
    tipLeft.position.set(-3.1, 0.24, 0.24);
    tipLeft.rotation.z = 0.35;
    left.add(tipLeft);

    const tail = fin(
      [
        [1.0, 0],
        [1.5, 0.8],
        [1.42, 1.15],
        [1.0, 1.15],
      ],
      0.055,
      accentMaterial,
    );
    group.add(tail);

    group.add(crease([[0, -2.1], [0, 1.35]] as [number, number][], PAPER.inkSoft, 0.055));
    group.add(crease([[0.06, -1.35], [3.0, 0.2]] as [number, number][], PAPER.inkSoft, 0.035));
    group.add(crease([[-0.06, -1.35], [-3.0, 0.2]] as [number, number][], PAPER.inkSoft, 0.035));

    const roundel = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.014, 14), accentMaterial);
    roundel.position.set(-1.7, 0.075, 0.15);
    group.add(roundel);
  }

  // The keel: a vertical card under the spine, so the paper plane reads as a
  // folded three-dimensional dart and not a flat arrow from behind.
  const keelShape = new THREE.Shape();
  keelShape.moveTo(-2.0, 0);
  keelShape.lineTo(-0.2, 0.05);
  keelShape.lineTo(1.5, 0.9);
  keelShape.lineTo(1.5, 1.05);
  keelShape.lineTo(-0.1, 0.42);
  keelShape.lineTo(-2.0, 0.3);
  keelShape.closePath();
  const keelGeometry = new THREE.ExtrudeGeometry(keelShape, { depth: 0.07, bevelEnabled: false });
  keelGeometry.rotateY(Math.PI / 2);
  keelGeometry.translate(-0.035, -0.05, 0);
  const keel = new THREE.Mesh(keelGeometry, bodyMaterial);
  keel.castShadow = false;
  group.add(keel);

  left.position.set(0, 0.02, 0);
  right.position.set(0, 0.02, 0);
  group.add(left, right);

  // A little nose weight so the paper reads as folded, not moulded.
  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.6), accentMaterial);
  nose.position.set(0, 0.02, -2.0);
  group.add(nose);

  group.scale.setScalar(0.98);
  group.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.isMesh) {
      // The paper is small and high; a hard cast shadow on the water reads as
      // a smudge, so the glider is lit but does not cast one.
      mesh.castShadow = false;
      mesh.receiveShadow = false;
    }
  });

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(1, 18),
    new THREE.MeshBasicMaterial({ color: PAPER.shadow, transparent: true, opacity: 0.18, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.renderOrder = -1;

  return {
    group,
    left,
    right,
    fin: group,
    update: (time, bank, speed, stalled) => {
      const flutter = Math.sin(time * (stalled ? 11 : 5.2)) * (stalled ? 0.16 : 0.035);
      const lift = Math.min(0.22, speed * 0.006);
      left.rotation.z = -lift + flutter + bank * 0.12;
      right.rotation.z = lift - flutter + bank * 0.12;
      left.rotation.x = Math.sin(time * 2.1) * 0.012;
      right.rotation.x = Math.sin(time * 2.1 + 0.6) * 0.012;
    },
  };
}

export function gliderPaperTexture(plane: PlaneSpec): THREE.Texture {
  return paperTile(plane.accent);
}

export type { PlaneId, Part };
