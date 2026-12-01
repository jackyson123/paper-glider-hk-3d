import * as THREE from "three";

/** The palette of the paper harbour. */
export const PAPER = {
  cream: "#FBF7EE",
  card: "#F7EFE0",
  sand: "#EFE1C6",
  skyTop: "#AFD4EA",
  skyMid: "#DDEEF6",
  skyLow: "#FAEBD3",
  water: "#A6CADC",
  waterDeep: "#7FAFC6",
  waterInk: "#6E9CB0",
  hillNear: "#A9C7B4",
  hillMid: "#BFD6C8",
  hillFar: "#D3E3DB",
  roofRed: "#C9583B",
  roofBlue: "#6E93A8",
  roofGreen: "#5D8A72",
  roofGold: "#D8A54B",
  glass: "#A9C6D6",
  ink: "#4A3A2A",
  inkSoft: "#6B5844",
  shadow: "#B08A5E",
  gold: "#E8B75E",
  goldDeep: "#B47A32",
  paperWhite: "#FFFDF7",
} as const;

const textureCache = new Map<string, THREE.Texture>();
const materialCache = new Map<string, THREE.MeshStandardMaterial>();

function canvasOf(width: number, height: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2D canvas context unavailable");
  return { canvas, ctx };
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  const value = parseInt(clean.length === 3 ? clean.replace(/(.)/g, "$1$1") : clean, 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

function shade(hex: string, amount: number): string {
  const [r, g, b] = hexToRgb(hex);
  const mix = (channel: number) =>
    Math.round(amount >= 0 ? channel + (255 - channel) * amount : channel * (1 + amount));
  return `rgb(${mix(r)},${mix(g)},${mix(b)})`;
}

/** Quiet paper fibre: a few hundred short strokes, barely there but never flat. */
function drawFibre(ctx: CanvasRenderingContext2D, size: number, colour: string, strength = 0.05) {
  ctx.save();
  ctx.strokeStyle = colour;
  ctx.lineWidth = 0.6;
  for (let i = 0; i < size * 2.4; i += 1) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const len = 2 + Math.random() * 6;
    const angle = Math.random() * Math.PI;
    ctx.globalAlpha = strength * (0.4 + Math.random() * 0.8);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(angle) * len, y + Math.sin(angle) * len);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * A printed paper tile: flat ink, a little fibre, and a crisp fold crease.
 * Cached by colour so hundreds of meshes share a handful of textures.
 */
export function paperTile(colour: string): THREE.Texture {
  const key = `tile:${colour}`;
  const cached = textureCache.get(key);
  if (cached) return cached;
  const { canvas, ctx } = canvasOf(128, 128);
  ctx.fillStyle = colour;
  ctx.fillRect(0, 0, 128, 128);
  drawFibre(ctx, 128, shade(colour, -0.35), 0.06);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  textureCache.set(key, texture);
  return texture;
}

/** A printed facade: paper base with a grid of windows in the world's ink. */
export function facadeTile(colour: string, ink: string, style: "grid" | "stripes" | "round" = "grid"): THREE.Texture {
  const key = `facade:${colour}:${ink}:${style}`;
  const cached = textureCache.get(key);
  if (cached) return cached;
  const { canvas, ctx } = canvasOf(128, 128);
  ctx.fillStyle = colour;
  ctx.fillRect(0, 0, 128, 128);
  drawFibre(ctx, 128, shade(colour, -0.4), 0.07);

  ctx.fillStyle = ink;
  ctx.globalAlpha = 0.72;
  if (style === "grid") {
    for (let row = 0; row < 4; row += 1) {
      for (let col = 0; col < 3; col += 1) {
        ctx.fillRect(14 + col * 38, 16 + row * 30, 22, 15);
      }
    }
  } else if (style === "stripes") {
    for (let col = 0; col < 4; col += 1) ctx.fillRect(10 + col * 30, 0, 8, 128);
  } else {
    for (let row = 0; row < 3; row += 1) {
      for (let col = 0; col < 3; col += 1) {
        ctx.beginPath();
        ctx.arc(24 + col * 40, 26 + row * 40, 8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.globalAlpha = 0.5;
  ctx.strokeStyle = shade(colour, -0.3);
  ctx.lineWidth = 3;
  for (let row = 1; row < 4; row += 1) {
    ctx.beginPath();
    ctx.moveTo(0, row * 32);
    ctx.lineTo(128, row * 32);
    ctx.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  textureCache.set(key, texture);
  return texture;
}

/** Matte card: no gloss, no metal, both faces printed, warm wrap. */
export function cardMaterial(colour: string, options?: { map?: THREE.Texture; opacity?: number }): THREE.MeshStandardMaterial {
  const key = `mat:${colour}:${options?.map ? options.map.uuid : "plain"}:${options?.opacity ?? 1}`;
  if (!options?.map) {
    const cached = materialCache.get(key);
    if (cached) return cached;
  }
  const material = new THREE.MeshStandardMaterial({
    color: options?.map ? 0xffffff : colour,
    map: options?.map ?? null,
    roughness: 1,
    metalness: 0,
    flatShading: false,
    side: THREE.DoubleSide,
    transparent: (options?.opacity ?? 1) < 1,
    opacity: options?.opacity ?? 1,
  });
  if (!options?.map && (options?.opacity ?? 1) === 1) materialCache.set(key, material);
  return material;
}

/** A facade material that reads as printed card, with the windows in scale. */
export function facadeMaterial(
  colour: string,
  ink: string,
  size: { w: number; h: number },
  style: "grid" | "stripes" | "round" = "grid",
): THREE.MeshStandardMaterial {
  const texture = facadeTile(colour, ink, style).clone();
  texture.needsUpdate = true;
  texture.repeat.set(Math.max(1, Math.round(size.w / 3.4)), Math.max(1, Math.round(size.h / 3.4)));
  return new THREE.MeshStandardMaterial({
    map: texture,
    roughness: 1,
    metalness: 0,
    side: THREE.DoubleSide,
  });
}

/** The dark cut edge that says "this is a cut piece of card". */
export function cutEdge(geometry: THREE.BufferGeometry, colour: string = PAPER.ink, opacity = 0.5): THREE.LineSegments {
  const edges = new THREE.EdgesGeometry(geometry, 35);
  const lines = new THREE.LineSegments(
    edges,
    new THREE.LineBasicMaterial({ color: colour, transparent: true, opacity }),
  );
  return lines;
}

export function shapeFrom(points: [number, number][]): THREE.Shape {
  const shape = new THREE.Shape();
  points.forEach(([x, y], index) => {
    if (index === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  });
  shape.closePath();
  return shape;
}

/** A flat cut card with real thickness. */
export function cutCard(points: [number, number][], depth: number, material: THREE.Material): THREE.Mesh {
  const geometry = new THREE.ExtrudeGeometry(shapeFrom(points), {
    depth,
    bevelEnabled: false,
    curveSegments: 4,
  });
  geometry.translate(0, 0, -depth / 2);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** A box printed as card, with a cut edge its own size. */
export function paperBox(
  w: number,
  h: number,
  d: number,
  material: THREE.Material,
  edge: { colour: string; opacity: number } | null = { colour: PAPER.ink, opacity: 0.35 },
): THREE.Mesh {
  const geometry = new THREE.BoxGeometry(w, h, d);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  if (edge) {
    const lines = cutEdge(geometry, edge.colour, edge.opacity);
    mesh.add(lines);
  }
  return mesh;
}

/** Sky gradient for the backdrop sphere. */
export function skyTexture(): THREE.Texture {
  const key = "sky";
  const cached = textureCache.get(key);
  if (cached) return cached;
  const { canvas, ctx } = canvasOf(64, 512);
  const gradient = ctx.createLinearGradient(0, 0, 0, 512);
  gradient.addColorStop(0, PAPER.skyTop);
  gradient.addColorStop(0.42, PAPER.skyMid);
  gradient.addColorStop(0.72, PAPER.skyLow);
  gradient.addColorStop(1, "#F7E9D2");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 512);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  textureCache.set(key, texture);
  return texture;
}

/** Printed water: long wave rows and a couple of fold creases across the sheet. */
export function waterTexture(): THREE.Texture {
  const key = "water";
  const cached = textureCache.get(key);
  if (cached) return cached;
  const { canvas, ctx } = canvasOf(512, 512);
  ctx.fillStyle = PAPER.water;
  ctx.fillRect(0, 0, 512, 512);
  drawFibre(ctx, 512, "#7BA6B9", 0.05);

  ctx.strokeStyle = PAPER.waterInk;
  ctx.lineCap = "round";
  for (let row = 0; row < 26; row += 1) {
    const y = row * 20 + (row % 2 === 0 ? 3 : 9);
    ctx.globalAlpha = 0.2 + (row % 3) * 0.06;
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let x = -20; x < 540; x += 26) {
      const lift = Math.sin((x + row * 37) * 0.07) * 3;
      if (x === -20) ctx.moveTo(x, y + lift);
      else ctx.lineTo(x, y + lift);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 0.2;
  ctx.strokeStyle = "#6E9AAE";
  ctx.lineWidth = 2;
  for (let i = 0; i < 4; i += 1) {
    ctx.beginPath();
    ctx.moveTo(0, i * 128 + 30);
    ctx.lineTo(512, i * 128 + 50);
    ctx.stroke();
  }
  ctx.globalAlpha = 0.12;
  ctx.fillStyle = "#F3FAFD";
  for (let i = 0; i < 90; i += 1) {
    ctx.beginPath();
    ctx.ellipse(Math.random() * 512, Math.random() * 512, 12 + Math.random() * 22, 2, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  textureCache.set(key, texture);
  return texture;
}

export function disposeObject(object: THREE.Object3D): void {
  object.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    const material = mesh.material as THREE.Material | THREE.Material[] | undefined;
    if (Array.isArray(material)) material.forEach((item) => item.dispose());
    else if (material) material.dispose();
  });
}
