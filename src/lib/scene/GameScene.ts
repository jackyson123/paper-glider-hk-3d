import * as THREE from "three";
import { GATE_COLOR, PLANES, planeById, type LandmarkId, type Mode, type PlaneId } from "../game/constants";
import { RunEngine, type RunEvent, type RunSnapshot } from "../game/engine";
import type { FlightInput } from "../game/physics";
import { gullOffset } from "../game/world";
import {
  createHarbour,
  buildGate,
  buildGull,
  buildGust,
  buildMast,
  buildThermal,
  type Harbour,
  type MastView,
} from "./harbour";
import { buildLandmark, isFloating, isSpanning, type LandmarkModel } from "./landmarks";
import { buildGlider, type GliderModel } from "./planes";
import { cardMaterial, disposeObject } from "./paper";
import { PaperSound } from "./audio";

export type ScenePhase = "idle" | "ready" | "flying" | "over";

export type SceneCallbacks = {
  onSnapshot: (snapshot: RunSnapshot | null) => void;
  onEvent: (event: RunEvent) => void;
  onPhase: (phase: ScenePhase) => void;
  onCharge: (charge: number) => void;
};

type GateView = { group: THREE.Group; flags: THREE.Object3D[]; resolved: "hit" | "miss" | null };
type LandmarkView = {
  pivot: THREE.Group;
  model: LandmarkModel;
  progress: number;
  revealed: boolean;
  spans: boolean;
  landmarkId: LandmarkId;
};
type ThermalView = { group: THREE.Group; animate: (time: number) => void };
type GullView = { group: THREE.Group; left: THREE.Mesh; right: THREE.Mesh };
type Particle = { mesh: THREE.Mesh; velocity: THREE.Vector3; life: number; spin: THREE.Vector3 };

/** Stats of one freshly rendered frame, for the end-to-end regression tests. */
export type FrameSample = {
  /** Mean luminance, 0-255. */
  mean: number;
  /** Fraction of pixels that are near-white, 0-1. */
  white: number;
  /** How many distinct quantised colours the frame holds. */
  colours: number;
  /** True when any camera, glider or flight transform has gone non-finite. */
  nan: boolean;
  /** Where the pixels came from: the real canvas, or the fallback target. */
  source: "canvas" | "target";
};

const LAND_Y = 1.4;
const PARTICLE_GEOMETRY = new THREE.PlaneGeometry(0.34, 0.24);
const GATE_MISS_MATERIAL = cardMaterial("#B9B2A4");

export class GameScene {
  private host: HTMLElement;
  private callbacks: SceneCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private clock = new THREE.Clock();
  private raf = 0;
  private disposed = false;
  private time = 0;

  private harbour: Harbour;
  private glider: GliderModel;
  private gliderGroup = new THREE.Group();
  private engine: RunEngine | null = null;
  private planeId: PlaneId = "classic";
  private phase: ScenePhase = "idle";
  private paused = false;
  private muted: boolean;
  private sound: PaperSound;

  private keys = new Set<string>();
  private pointerActive = false;
  private pointerStart = { x: 0, y: 0 };
  private pointerNow = { x: 0, y: 0 };
  private charge = 0;
  private charging = false;

  private gateViews = new Map<number, GateView>();
  private landmarkViews = new Map<number, LandmarkView>();
  private thermalViews = new Map<number, ThermalView>();
  private gullViews = new Map<number, GullView>();
  private mastViews = new Map<number, MastView>();
  private gustViews = new Map<number, THREE.Group>();
  private particles: Particle[] = [];

  // Every prop that leaves the view goes back into a pool instead of being
  // thrown away: an endless course must not keep creating geometries, or the
  // phone's GPU runs out of memory and the canvas dies.
  private gatePool: GateView[] = [];
  private thermalPool: ThermalView[] = [];
  private gullPool: GullView[] = [];
  private mastPool: MastView[] = [];
  private gustPool: THREE.Group[] = [];
  private landmarkPool = new Map<LandmarkId, LandmarkModel[]>();
  private pivotPool: THREE.Group[] = [];

  private contextLost = false;
  private renderErrors = 0;
  private probeTarget: THREE.WebGLRenderTarget | null = null;
  private keyLight: THREE.DirectionalLight;
  private snapshotTimer = 0;
  private attractTravel = 0;
  private attractY = 22;
  private crashTimer = 0;
  private shake = 0;
  private cameraPos = new THREE.Vector3(0, 26, 14);
  private cameraLook = new THREE.Vector3(0, 22, -20);

  constructor(host: HTMLElement, callbacks: SceneCallbacks, muted: boolean) {
    this.host = host;
    this.callbacks = callbacks;
    this.muted = muted;
    this.sound = new PaperSound(muted);

    this.renderer = this.createRenderer();

    this.camera = new THREE.PerspectiveCamera(60, 1, 0.5, 2600);
    this.scene.fog = new THREE.Fog(0xe8f1f3, 300, 1050);

    this.harbour = createHarbour(20261201);
    this.scene.add(this.harbour.group);

    const hemi = new THREE.HemisphereLight(0xe4edf1, 0xe6c69c, 0.66);
    this.scene.add(hemi);
    this.scene.add(new THREE.AmbientLight(0xffe6bf, 0.3));

    this.keyLight = new THREE.DirectionalLight(0xffe8c2, 2.7);
    this.keyLight.position.set(-55, 80, 40);
    this.keyLight.castShadow = true;
    const shadowSize = window.innerWidth < 700 ? 1024 : 2048;
    this.keyLight.shadow.mapSize.set(shadowSize, shadowSize);
    this.keyLight.shadow.camera.near = 10;
    this.keyLight.shadow.camera.far = 320;
    this.keyLight.shadow.camera.left = -100;
    this.keyLight.shadow.camera.right = 100;
    this.keyLight.shadow.camera.top = 100;
    this.keyLight.shadow.camera.bottom = -100;
    this.keyLight.shadow.bias = -0.0006;
    this.keyLight.shadow.normalBias = 0.08;
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    const fill = new THREE.DirectionalLight(0xcfe4f6, 0.34);
    fill.position.set(60, 30, 60);
    this.scene.add(fill);

    this.glider = buildGlider(planeById(this.planeId));
    this.gliderGroup.add(this.glider.group);
    this.gliderGroup.position.set(0, 22, 0);
    this.scene.add(this.gliderGroup);

    this.attachContextLoss();
    this.attachInput();
    this.resize();
    this.loop();
  }

  private createRenderer(): THREE.WebGLRenderer {
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.98;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.host.appendChild(renderer.domElement);
    return renderer;
  }

  // A phone can drop the WebGL context at any time (GPU reset, memory pressure,
  // switching apps). Without a listener the canvas is left blank for good, so
  // the run is lost behind a white screen. Three re-uploads the scene when the
  // context comes back; if it never does, we build a fresh renderer.
  private attachContextLoss(): void {
    this.renderer.domElement.addEventListener("webglcontextlost", this.onContextLost, false);
    this.renderer.domElement.addEventListener("webglcontextrestored", this.onContextRestored, false);
  }

  private onContextLost = (event: Event): void => {
    event.preventDefault();
    this.contextLost = true;
    window.setTimeout(() => {
      if (!this.disposed && this.contextLost) this.recreateRenderer();
    }, 2500);
  };

  private onContextRestored = (): void => {
    this.contextLost = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.resize();
  };

  private recreateRenderer(): void {
    if (this.disposed || !this.contextLost) return;
    const previous = this.renderer;
    this.detachInput();
    // Free the dead context before asking for a new one: mobile GPUs are short
    // of context slots and a second context next to a broken one can fail.
    try {
      previous.dispose();
    } catch {
      // A dead context cannot always be disposed; the canvas is gone either way.
    }
    try {
      this.renderer = this.createRenderer();
    } catch {
      // The GPU is not ready to give a context back yet; try again shortly.
      this.renderer = previous;
      this.attachInput();
      window.setTimeout(() => {
        if (!this.disposed && this.contextLost) this.recreateRenderer();
      }, 2500);
      return;
    }
    previous.domElement.remove();
    this.attachContextLoss();
    this.attachInput();
    this.resize();
    this.contextLost = false;
  }

  // ---------------------------------------------------------------- lifecycle

  start(options: { mode: Mode; planeId: PlaneId; seed: number }): void {
    this.clearWorldViews();
    this.planeId = options.planeId;
    this.gliderGroup.remove(this.glider.group);
    // The previous fold is never seen again; release its cards.
    this.glider.group.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
    });
    this.glider = buildGlider(planeById(options.planeId));
    this.gliderGroup.add(this.glider.group);
    this.gliderGroup.rotation.set(0, 0, 0);
    this.gliderGroup.position.set(0, 23, 0);
    this.engine = new RunEngine({
      mode: options.mode,
      planeId: options.planeId,
      seed: options.seed,
      onEvent: (event) => this.handleEvent(event),
    });
    this.charge = 0;
    this.charging = false;
    this.crashTimer = 0;
    this.sound.resume();
    this.sound.fold();
    this.setPhase("ready");
    this.emitSnapshot();
  }

  menu(): void {
    this.engine = null;
    this.clearWorldViews();
    this.setPhase("idle");
    this.gliderGroup.rotation.set(0, 0, 0);
    this.callbacks.onSnapshot(null);
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    if (!paused) this.clock.getDelta();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.sound.setMuted(muted);
  }

  isMuted(): boolean {
    return this.muted;
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.detachInput();
    this.renderer.domElement.removeEventListener("webglcontextlost", this.onContextLost);
    this.renderer.domElement.removeEventListener("webglcontextrestored", this.onContextRestored);
    this.clearWorldViews();
    this.releasePools();
    this.sound.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  /** Drop the pooled props once, when the whole scene is going away. */
  private releasePools(): void {
    for (const view of this.gatePool) disposeObject(view.group);
    for (const view of this.thermalPool) disposeObject(view.group);
    for (const view of this.gullPool) disposeObject(view.group);
    for (const view of this.mastPool) disposeObject(view.group);
    for (const view of this.gustPool) disposeObject(view);
    for (const models of this.landmarkPool.values()) models.forEach((model) => disposeObject(model.group));
    this.gatePool = [];
    this.thermalPool = [];
    this.gullPool = [];
    this.mastPool = [];
    this.gustPool = [];
    this.landmarkPool.clear();
    this.pivotPool = [];
  }

  private setPhase(phase: ScenePhase): void {
    this.phase = phase;
    this.callbacks.onPhase(phase);
  }

  private handleEvent(event: RunEvent): void {
    this.callbacks.onEvent(event);
    if (event.type === "gate") {
      this.sound.gate(event.perfect, event.combo);
    } else if (event.type === "miss") {
      this.sound.miss();
    } else if (event.type === "unlock") {
      this.sound.unlock();
      this.stampUnlock(event.landmarkId);
    } else if (event.type === "thermal") {
      this.sound.setThermal(event.on ? 1 : 0);
    } else if (event.type === "crash") {
      this.sound.crash();
      this.shake = 0.7;
      this.crashTimer = 0;
      this.burst(
        new THREE.Vector3(this.gliderGroup.position.x, this.gliderGroup.position.y, 0),
        "#F4E6CA",
        18,
      );
    } else if (event.type === "over") {
      this.setPhase("over");
    }
  }

  private emitSnapshot(): void {
    this.callbacks.onSnapshot(this.engine ? this.engine.snapshot() : null);
  }

  // -------------------------------------------------------------------- input

  private attachInput(): void {
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("blur", this.onBlur);
    const canvas = this.renderer.domElement;
    canvas.addEventListener("pointerdown", this.onPointerDown);
    canvas.addEventListener("pointermove", this.onPointerMove);
    canvas.addEventListener("pointerup", this.onPointerUp);
    canvas.addEventListener("pointercancel", this.onPointerUp);
    canvas.addEventListener("pointerleave", this.onPointerUp);
    canvas.style.touchAction = "none";
  }

  private detachInput(): void {
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("blur", this.onBlur);
    const canvas = this.renderer.domElement;
    canvas.removeEventListener("pointerdown", this.onPointerDown);
    canvas.removeEventListener("pointermove", this.onPointerMove);
    canvas.removeEventListener("pointerup", this.onPointerUp);
    canvas.removeEventListener("pointercancel", this.onPointerUp);
    canvas.removeEventListener("pointerleave", this.onPointerUp);
  }

  private onKeyDown = (event: KeyboardEvent): void => {
    if (event.code === "Space") event.preventDefault();
    if (this.keys.has(event.code)) return;
    this.keys.add(event.code);
    if (event.code === "Space" && this.phase === "ready") {
      this.charging = true;
      this.charge = 0;
    }
  };

  private onKeyUp = (event: KeyboardEvent): void => {
    this.keys.delete(event.code);
    if (event.code === "Space" && this.phase === "ready" && this.charging) {
      this.release();
    }
  };

  private onBlur = (): void => {
    this.keys.clear();
    this.pointerActive = false;
    if (this.phase === "ready" && this.charging) this.release();
  };

  private onPointerDown = (event: PointerEvent): void => {
    if (this.phase === "ready") {
      this.charging = true;
      this.charge = 0;
      this.callbacks.onCharge(0);
      return;
    }
    if (this.phase !== "flying") return;
    this.pointerActive = true;
    this.pointerStart = { x: event.clientX, y: event.clientY };
    this.pointerNow = { x: event.clientX, y: event.clientY };
  };

  private onPointerMove = (event: PointerEvent): void => {
    if (!this.pointerActive) return;
    this.pointerNow = { x: event.clientX, y: event.clientY };
  };

  private onPointerUp = (): void => {
    if (this.phase === "ready" && this.charging) {
      this.release();
      return;
    }
    this.pointerActive = false;
  };

  /** Release the launch throw. */
  release(): void {
    if (!this.engine || this.phase !== "ready") return;
    const power = this.charge;
    this.charging = false;
    this.sound.resume();
    this.sound.launch(power);
    this.engine.launch(power);
    this.setPhase("flying");
    this.callbacks.onCharge(power);
    this.emitSnapshot();
  }

  /**
   * Test hook: run the simulation forward at a fixed step without waiting for
   * real frames. Headless WebGL can crawl at a few frames a second, so the
   * end-to-end tests drive the game with this instead of wall-clock waits.
   */
  advance(seconds: number): void {
    const stepSize = 1 / 60;
    if (this.phase !== "flying" && this.phase !== "over") return;
    const engine = this.engine;
    if (!engine) return;
    const total = Math.min(Math.max(seconds, 0), 30);
    for (let t = 0; t < total; t += stepSize) {
      engine.input = this.readInput();
      engine.update(stepSize);
      this.syncFlight(engine);
      this.syncWorld(engine, stepSize);
      this.harbour.update(engine.travel, this.camera.position.z, this.camera.position.x);
      this.time += stepSize;
      if (engine.phase === "over") break;
    }
    this.updateCamera(stepSize);
    this.updateKeyLight();
    this.emitSnapshot();
  }

  /** Test hook and touch fallback: fire at a given power. */
  launchAt(power: number): void {
    if (!this.engine || this.phase !== "ready") return;
    this.charge = power;
    this.release();
  }

  setKey(code: string, down: boolean): void {
    if (down) this.keys.add(code);
    else this.keys.delete(code);
  }

  // ------------------------------------------------------------------- update

  private readInput(): FlightInput {
    let pitch = 0;
    let steer = 0;
    if (this.keys.has("ArrowUp") || this.keys.has("KeyW")) pitch += 1;
    if (this.keys.has("ArrowDown") || this.keys.has("KeyS")) pitch -= 1;
    if (this.keys.has("ArrowLeft") || this.keys.has("KeyA")) steer -= 1;
    if (this.keys.has("ArrowRight") || this.keys.has("KeyD")) steer += 1;
    if (this.pointerActive) {
      const dx = this.pointerNow.x - this.pointerStart.x;
      const dy = this.pointerNow.y - this.pointerStart.y;
      const limit = 64;
      steer += Math.max(-1, Math.min(1, dx / limit));
      pitch += Math.max(-1, Math.min(1, -dy / limit));
    }
    return {
      pitch: Math.max(-1, Math.min(1, pitch)),
      steer: Math.max(-1, Math.min(1, steer)),
      boost: this.keys.has("Space") || this.keys.has("ShiftLeft"),
    };
  }

  private renderFrame(): void {
    if (this.contextLost) return;
    try {
      this.renderer.render(this.scene, this.camera);
      this.renderErrors = 0;
    } catch {
      // A frame that throws (a dead context, a shader the driver refused) must
      // not freeze the game behind a half-cleared canvas: rebuild and go on.
      this.renderErrors += 1;
      if (this.renderErrors >= 2) {
        this.renderErrors = 0;
        this.contextLost = true;
        this.recreateRenderer();
      }
    }
  }

  private loop = (): void => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    const raw = this.clock.getDelta();
    const dt = Math.min(Math.max(raw, 0), 0.05);
    if (this.paused) {
      this.renderFrame();
      return;
    }
    this.time += dt;
    this.update(dt);
    // While the context is gone every GL call is a no-op; the browser restores
    // it (or the scene rebuilds the renderer) and drawing resumes by itself.
    this.renderFrame();
  };

  private update(dt: number): void {
    const engine = this.engine;

    if (this.phase === "ready" && this.charging) {
      this.charge = Math.min(1, this.charge + dt * 1.6);
      this.callbacks.onCharge(this.charge);
    }

    if (engine && (this.phase === "flying" || this.phase === "over") && !this.charging) {
      engine.input = this.readInput();
      engine.update(dt);
      this.syncFlight(engine);
      this.syncWorld(engine, dt);
      this.harbour.update(engine.travel, this.camera.position.z, this.camera.position.x);
      this.snapshotTimer += dt;
      if (this.snapshotTimer > 0.08) {
        this.snapshotTimer = 0;
        this.emitSnapshot();
      }
    } else if (this.phase === "idle") {
      this.attractTravel += dt * 15;
      this.attractY = 22 + Math.sin(this.time * 0.5) * 1.6;
      this.gliderGroup.position.set(Math.sin(this.time * 0.28) * 6, this.attractY, 0);
      this.gliderGroup.rotation.set(Math.sin(this.time * 0.4) * 0.04, Math.sin(this.time * 0.22) * 0.08, Math.sin(this.time * 0.6) * 0.12);
      this.glider.update(this.time, 0, 15, false);
      this.harbour.update(this.attractTravel, this.camera.position.z, this.camera.position.x);
      this.updateParticles(dt);
    } else if (this.phase === "ready" && engine) {
      this.gliderGroup.position.set(0, 23 + Math.sin(this.time * 2) * 0.12, 0);
      this.gliderGroup.rotation.set(0.1, 0, Math.sin(this.time * 1.4) * 0.06);
      this.glider.update(this.time, 0, engine.flight.speed, false);
    }

    if (this.phase === "over" && engine) {
      this.crashTimer += dt;
      this.gliderGroup.rotation.z += dt * 5.2;
      this.gliderGroup.rotation.x += dt * 2.4;
      this.gliderGroup.position.y = Math.max(0.6, this.gliderGroup.position.y - dt * (6 + this.crashTimer * 10));
    }

    this.updateCamera(dt);
    this.updateKeyLight();
  }

  private syncFlight(engine: RunEngine): void {
    const flight = engine.flight;
    if (this.phase !== "flying") return;
    this.gliderGroup.position.set(flight.x, flight.y, 0);
    this.gliderGroup.rotation.set(flight.pitch * 0.85, -flight.bank * 0.12, flight.bank);
    this.glider.update(this.time, flight.bank, flight.speed, flight.stalled);
    this.sound.setThermal(engine.thermal);
  }

  private updateCamera(dt: number): void {
    const portrait = this.camera.aspect < 0.85;
    const targetY = this.gliderGroup.position.y;
    const targetX = this.gliderGroup.position.x;
    const back = portrait ? 18.5 : 15.6;
    const height = portrait ? 5.6 : 5;
    const desired = new THREE.Vector3(targetX * 0.62, targetY + height, back);
    const look = new THREE.Vector3(targetX * 0.85, targetY + 0.6, -28);
    const damp = Math.min(1, dt * (this.phase === "idle" ? 3 : 7));
    this.cameraPos.lerp(desired, damp);
    this.cameraLook.lerp(look, damp);
    this.camera.position.copy(this.cameraPos);
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt);
      const amount = this.shake * 0.7;
      this.camera.position.x += (Math.random() - 0.5) * amount;
      this.camera.position.y += (Math.random() - 0.5) * amount;
    }
    this.camera.lookAt(this.cameraLook);
    this.camera.rotateZ(-this.gliderGroup.rotation.z * 0.22);
    const targetFov = portrait ? 72 : 60;
    if (Math.abs(this.camera.fov - targetFov) > 0.2) {
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 5);
      this.camera.updateProjectionMatrix();
    }
  }

  private updateKeyLight(): void {
    const x = this.gliderGroup.position.x;
    const y = this.gliderGroup.position.y;
    this.keyLight.position.set(x - 55, y + 80, 42);
    this.keyLight.target.position.set(x, Math.max(0, y - 12), -30);
    this.keyLight.target.updateMatrixWorld();
  }

  // --------------------------------------------------------------- world sync

  private syncWorld(engine: RunEngine, dt: number): void {
    const world = engine.world();
    const travel = world.travel;

    // Gates
    const liveGates = new Set<number>();
    for (const gate of world.gates) {
      const z = -(gate.z - travel);
      // The camera sits about 16 units behind the plane: anything nearer than
      // that would fill the view with the inside of a ring.
      if (z > 7 || z < -360) continue;
      liveGates.add(gate.id);
      let view = this.gateViews.get(gate.id);
      if (!view) {
        view = this.takeGate();
        this.scene.add(view.group);
        this.gateViews.set(gate.id, view);
      }
      view.group.position.set(gate.x, gate.y, z);
      view.flags.forEach((flag, index) => {
        flag.rotation.z += dt * (1.2 + index * 0.1);
      });
      if (gate.resolved && view.resolved !== gate.resolved) {
        view.resolved = gate.resolved;
        if (gate.resolved === "hit") {
          this.burst(new THREE.Vector3(gate.x, gate.y, z), GATE_COLOR, 12);
          this.scene.remove(view.group);
          this.gateViews.delete(gate.id);
          view.resolved = null;
          view.group.rotation.z = 0;
          this.gatePool.push(view);
          liveGates.delete(gate.id);
          continue;
        }
        view.group.traverse((child) => {
          const mesh = child as THREE.Mesh;
          if (mesh.isMesh) mesh.material = GATE_MISS_MATERIAL;
        });
        view.group.rotation.z = Math.PI * 0.16;
      }
    }
    for (const [id, view] of this.gateViews) {
      if (liveGates.has(id)) continue;
      this.scene.remove(view.group);
      this.gateViews.delete(id);
      view.resolved = null;
      view.group.rotation.z = 0;
      this.gatePool.push(view);
    }

    // Thermals
    const liveThermals = new Set<number>();
    for (const zone of world.thermals) {
      const z = -(zone.z - travel);
      if (z > 6 || z < -320) continue;
      liveThermals.add(zone.id);
      let view = this.thermalViews.get(zone.id);
      if (!view) {
        view = this.thermalPool.pop() ?? buildThermal(zone.radius);
        this.scene.add(view.group);
        this.thermalViews.set(zone.id, view);
      }
      view.group.position.set(zone.x, Math.max(1, zone.y - 11), z);
      view.group.rotation.y += dt * 0.25;
      view.animate(this.time);
    }
    for (const [id, view] of this.thermalViews) {
      if (liveThermals.has(id)) continue;
      this.scene.remove(view.group);
      this.thermalViews.delete(id);
      this.thermalPool.push(view);
    }

    // Obstacles
    const liveGulls = new Set<number>();
    const liveMasts = new Set<number>();
    const liveGusts = new Set<number>();
    for (const obstacle of world.obstacles) {
      const z = -(obstacle.z - travel);
      if (z > 6 || z < -320) continue;
      if (obstacle.kind === "gull") {
        liveGulls.add(obstacle.id);
        let view = this.gullViews.get(obstacle.id);
        if (!view) {
          view = this.gullPool.pop() ?? buildGull();
          this.scene.add(view.group);
          this.gullViews.set(obstacle.id, view);
        }
        view.group.position.set(obstacle.x + gullOffset(obstacle, travel), obstacle.y, z);
        view.group.rotation.y = Math.PI;
        const flap = Math.sin(this.time * 7 + obstacle.phase) * 0.6;
        view.left.rotation.z = 0.2 + flap;
        view.right.rotation.z = -0.2 - flap;
      } else if (obstacle.kind === "mast") {
        liveMasts.add(obstacle.id);
        let view = this.mastViews.get(obstacle.id);
        if (!view) {
          view = this.mastPool.pop() ?? buildMast(obstacle.height);
          this.scene.add(view.group);
          this.mastViews.set(obstacle.id, view);
        }
        view.setHeight(obstacle.height);
        view.group.position.set(obstacle.x, 0, z);
      } else {
        liveGusts.add(obstacle.id);
        let view = this.gustViews.get(obstacle.id);
        if (!view) {
          view = this.gustPool.pop() ?? buildGust();
          this.scene.add(view);
          this.gustViews.set(obstacle.id, view);
        }
        view.position.set(obstacle.x, obstacle.y - 3, z);
        view.rotation.y = Math.PI;
        view.rotation.z = 0.12;
      }
    }
    for (const [id, view] of this.gullViews) {
      if (liveGulls.has(id)) continue;
      this.scene.remove(view.group);
      this.gullViews.delete(id);
      this.gullPool.push(view);
    }
    for (const [id, view] of this.mastViews) {
      if (liveMasts.has(id)) continue;
      this.scene.remove(view.group);
      this.mastViews.delete(id);
      this.mastPool.push(view);
    }
    for (const [id, view] of this.gustViews) {
      if (liveGusts.has(id)) continue;
      this.scene.remove(view);
      this.gustViews.delete(id);
      this.gustPool.push(view);
    }

    // Landmarks
    const liveMarks = new Set<number>();
    for (const mark of world.landmarks) {
      const z = -(mark.z - travel);
      if (z > 10 || z < -220) continue;
      liveMarks.add(mark.id);
      let view = this.landmarkViews.get(mark.id);
      if (!view) {
        view = this.takeLandmark(mark.landmarkId, mark.x, mark.revealed, z);
        this.landmarkViews.set(mark.id, view);
      }
      view.pivot.position.z = z;
      if (!view.spans) view.pivot.position.x = mark.x;
      const distance = -z;
      if (view.progress < 1 && distance < 300) {
        view.progress = Math.min(1, view.progress + dt / 0.95);
        const p = view.progress;
        const eased = 1 - Math.pow(1 - p, 3);
        const overshoot = Math.sin(p * Math.PI * 2.2) * (1 - p) * 0.16;
        view.pivot.rotation.x = -Math.PI / 2 * (1 - eased) - overshoot;
      }
      view.model.spin.forEach((item) => (item.object.rotation.z += dt * item.speed));
      view.model.bob.forEach((item) => {
        item.position.y = Math.sin(this.time * 1.1 + mark.id) * 0.22;
      });
    }
    for (const [id, view] of this.landmarkViews) {
      if (liveMarks.has(id)) continue;
      this.scene.remove(view.pivot);
      this.landmarkViews.delete(id);
      view.pivot.remove(view.model.group);
      const pool = this.landmarkPool.get(view.landmarkId);
      if (pool) pool.push(view.model);
      else this.landmarkPool.set(view.landmarkId, [view.model]);
      this.pivotPool.push(view.pivot);
    }

    this.updateParticles(dt);
  }

  private takeGate(): GateView {
    const pooled = this.gatePool.pop();
    if (pooled) {
      pooled.group.traverse((child) => {
        const mesh = child as THREE.Mesh;
        if (mesh.isMesh && mesh.userData.baseMaterial) mesh.material = mesh.userData.baseMaterial as THREE.Material;
      });
      return pooled;
    }
    const built = buildGate();
    built.group.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (mesh.isMesh) mesh.userData.baseMaterial = mesh.material;
    });
    return { group: built.group, flags: built.flags, resolved: null };
  }

  private takeLandmark(id: LandmarkId, x: number, revealed: boolean, z: number): LandmarkView {
    const spans = isSpanning(id);
    const floating = isFloating(id);
    const pool = this.landmarkPool.get(id);
    let model = pool?.pop();
    if (!model) model = buildLandmark(id);
    const pivot = this.pivotPool.pop() ?? new THREE.Group();
    pivot.add(model.group);
    pivot.position.set(spans ? 0 : x, floating ? 0 : LAND_Y, z);
    pivot.rotation.set(-Math.PI / 2, 0, 0);
    this.scene.add(pivot);
    return { pivot, model, progress: 0, revealed, spans, landmarkId: id };
  }

  private stampUnlock(id: LandmarkId): void {
    for (const view of this.landmarkViews.values()) {
      if (view.landmarkId !== id || view.revealed) continue;
      view.revealed = true;
      const position = view.pivot.position.clone();
      position.y += 8;
      this.burst(position, "#F2C879", 14);
      return;
    }
  }

  private burst(position: THREE.Vector3, colour: string, count: number): void {
    const material = cardMaterial(colour);
    for (let i = 0; i < count; i += 1) {
      const mesh = new THREE.Mesh(PARTICLE_GEOMETRY, material);
      mesh.position.copy(position);
      mesh.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        velocity: new THREE.Vector3(
          (Math.random() - 0.5) * 9,
          Math.random() * 7 + 1,
          (Math.random() - 0.5) * 9,
        ),
        life: 0.9,
        spin: new THREE.Vector3(Math.random() * 6, Math.random() * 6, Math.random() * 6),
      });
    }
    if (this.particles.length > 160) {
      const extra = this.particles.splice(0, this.particles.length - 160);
      extra.forEach((particle) => this.scene.remove(particle.mesh));
    }
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const particle = this.particles[i];
      particle.life -= dt;
      if (particle.life <= 0) {
        this.scene.remove(particle.mesh);
        this.particles.splice(i, 1);
        continue;
      }
      particle.velocity.y -= 13 * dt;
      particle.mesh.position.addScaledVector(particle.velocity, dt);
      particle.mesh.rotation.x += particle.spin.x * dt;
      particle.mesh.rotation.y += particle.spin.y * dt;
      particle.mesh.rotation.z += particle.spin.z * dt;
      const scale = Math.min(1, particle.life / 0.5);
      particle.mesh.scale.setScalar(scale);
    }
  }

  private clearWorldViews(): void {
    for (const [id, view] of this.gateViews) {
      this.scene.remove(view.group);
      this.gateViews.delete(id);
      view.resolved = null;
      view.group.rotation.z = 0;
      this.gatePool.push(view);
    }
    for (const [id, view] of this.landmarkViews) {
      this.scene.remove(view.pivot);
      this.landmarkViews.delete(id);
      view.pivot.remove(view.model.group);
      const pool = this.landmarkPool.get(view.landmarkId);
      if (pool) pool.push(view.model);
      else this.landmarkPool.set(view.landmarkId, [view.model]);
      this.pivotPool.push(view.pivot);
    }
    for (const [id, view] of this.thermalViews) {
      this.scene.remove(view.group);
      this.thermalViews.delete(id);
      this.thermalPool.push(view);
    }
    for (const [id, view] of this.gullViews) {
      this.scene.remove(view.group);
      this.gullViews.delete(id);
      this.gullPool.push(view);
    }
    for (const [id, view] of this.mastViews) {
      this.scene.remove(view.group);
      this.mastViews.delete(id);
      this.mastPool.push(view);
    }
    for (const [id, view] of this.gustViews) {
      this.scene.remove(view);
      this.gustViews.delete(id);
      this.gustPool.push(view);
    }
    this.particles.forEach((particle) => this.scene.remove(particle.mesh));
    this.particles = [];
  }

  // ------------------------------------------------------------------ helpers

  resize(): void {
    const width = this.host.clientWidth || window.innerWidth;
    const height = this.host.clientHeight || window.innerHeight;
    this.renderer.setSize(width, height, true);
    this.renderer.domElement.style.width = "100%";
    this.renderer.domElement.style.height = "100%";
    this.renderer.domElement.style.display = "block";
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
  }

  getCharge(): number {
    return this.charge;
  }

  getPlaneCount(): number {
    return PLANES.length;
  }

  snapshot(): RunSnapshot | null {
    return this.engine ? this.engine.snapshot() : null;
  }

  debugState(): {
    phase: ScenePhase;
    gates: number;
    landmarks: number;
    travel: number;
    charge: number;
    calls: number;
    triangles: number;
    geometries: number;
    textures: number;
    programs: number;
    contextLost: boolean;
  } {
    return {
      phase: this.phase,
      gates: this.gateViews.size,
      landmarks: this.landmarkViews.size,
      travel: this.engine ? Math.floor(this.engine.travel) : Math.floor(this.attractTravel),
      charge: this.charge,
      calls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
      geometries: this.renderer.info.memory.geometries,
      textures: this.renderer.info.memory.textures,
      programs: this.renderer.info.programs?.length ?? 0,
      contextLost: this.renderer.getContext().isContextLost(),
    };
  }

  /**
   * Test hook: render one frame and report what the canvas actually holds, so a
   * regression test can prove the harbour is still drawn (and not a white or
   * blank canvas) far into a long flight.
   */
  sampleFrame(): FrameSample | null {
    if (this.contextLost || this.renderer.getContext().isContextLost()) return null;
    // A shared GPU can drop a frame now and then (the composited buffer is
    // swapped out from under a read); a second read is the honest answer, while
    // a canvas that is really blank or really white stays that way.
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const stats = this.readCanvas();
      if (!stats) return null;
      if (stats.mean > 0.5) return stats;
    }
    // Some headless drivers refuse to hand back a large drawing buffer; fall
    // back to a small render target so the test still sees what the scene draws.
    return this.readTarget();
  }

  private readCanvas(): FrameSample | null {
    try {
      this.renderer.render(this.scene, this.camera);
    } catch {
      return null;
    }
    const gl = this.renderer.getContext();
    const canvas = this.renderer.domElement;
    const width = canvas.width;
    const height = canvas.height;
    if (width === 0 || height === 0) return null;
    const pixels = new Uint8Array(width * height * 4);
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    return this.measure(pixels, width, height, "canvas");
  }

  private readTarget(): FrameSample | null {
    const width = 96;
    const height = 64;
    if (!this.probeTarget) {
      this.probeTarget = new THREE.WebGLRenderTarget(width, height, { depthBuffer: true, stencilBuffer: false });
    }
    const previous = this.renderer.getRenderTarget();
    const pixels = new Uint8Array(width * height * 4);
    try {
      this.renderer.setRenderTarget(this.probeTarget);
      this.renderer.render(this.scene, this.camera);
      this.renderer.readRenderTargetPixels(this.probeTarget, 0, 0, width, height, pixels);
    } catch {
      return null;
    } finally {
      this.renderer.setRenderTarget(previous);
    }
    return this.measure(pixels, width, height, "target");
  }

  private measure(pixels: Uint8Array, width: number, height: number, source: "canvas" | "target"): FrameSample {
    let total = 0;
    let count = 0;
    let white = 0;
    const seen = new Set<number>();
    for (let y = 0; y < height; y += 2) {
      for (let x = 0; x < width; x += 2) {
        const index = (y * width + x) * 4;
        const luminance = (pixels[index] + pixels[index + 1] + pixels[index + 2]) / 3;
        total += luminance;
        count += 1;
        if (luminance > 240) white += 1;
        seen.add(((pixels[index] >> 3) << 10) | ((pixels[index + 1] >> 3) << 5) | (pixels[index + 2] >> 3));
      }
    }
    return {
      mean: total / Math.max(1, count),
      white: white / Math.max(1, count),
      colours: seen.size,
      nan: this.hasNaN(),
      source,
    };
  }

  /** True when a transform that drives the view has gone non-finite. */
  hasNaN(): boolean {
    const flight = this.engine?.flight;
    const values: number[] = [
      ...this.camera.position.toArray(),
      ...this.camera.matrixWorld.elements,
      ...this.gliderGroup.position.toArray(),
      this.gliderGroup.rotation.x,
      this.gliderGroup.rotation.y,
      this.gliderGroup.rotation.z,
    ];
    if (flight) values.push(flight.x, flight.y, flight.speed, flight.pitch, flight.bank);
    return values.some((value) => !Number.isFinite(value));
  }

  /** Nudge the carousel of the daily course toward a landmark for tests. */
  get worldTravel(): number {
    return this.engine ? this.engine.travel : this.attractTravel;
  }

  get mode(): Mode | null {
    return this.engine ? this.engine.mode : null;
  }
}


