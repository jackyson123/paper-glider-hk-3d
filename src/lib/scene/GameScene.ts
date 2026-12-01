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
} from "./harbour";
import { buildLandmark, isFloating, isSpanning } from "./landmarks";
import { buildGlider, type GliderModel } from "./planes";
import { cardMaterial } from "./paper";
import { PaperSound } from "./audio";

export type ScenePhase = "idle" | "ready" | "flying" | "over";

export type SceneCallbacks = {
  onSnapshot: (snapshot: RunSnapshot | null) => void;
  onEvent: (event: RunEvent) => void;
  onPhase: (phase: ScenePhase) => void;
  onCharge: (charge: number) => void;
};

type GateView = { group: THREE.Group; flags: THREE.Object3D[]; resolved: "hit" | "miss" | null };
type LandmarkView = { pivot: THREE.Group; progress: number; revealed: boolean; spans: boolean; landmarkId: LandmarkId };
type Particle = { mesh: THREE.Mesh; velocity: THREE.Vector3; life: number; spin: THREE.Vector3 };

const LAND_Y = 1.4;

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
  private thermalViews = new Map<number, THREE.Group>();
  private gullViews = new Map<number, { group: THREE.Group; left: THREE.Mesh; right: THREE.Mesh }>();
  private mastViews = new Map<number, THREE.Group>();
  private gustViews = new Map<number, THREE.Group>();
  private particles: Particle[] = [];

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

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.98;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    host.appendChild(this.renderer.domElement);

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

    this.attachInput();
    this.resize();
    this.loop();
  }

  // ---------------------------------------------------------------- lifecycle

  start(options: { mode: Mode; planeId: PlaneId; seed: number }): void {
    this.clearWorldViews();
    this.planeId = options.planeId;
    this.gliderGroup.remove(this.glider.group);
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
    this.clearWorldViews();
    this.sound.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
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

  private loop = (): void => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    const raw = this.clock.getDelta();
    const dt = Math.min(Math.max(raw, 0), 0.05);
    if (this.paused) {
      this.renderer.render(this.scene, this.camera);
      return;
    }
    this.time += dt;
    this.update(dt);
    this.renderer.render(this.scene, this.camera);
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
        const built = buildGate();
        this.scene.add(built.group);
        view = { group: built.group, flags: built.flags, resolved: null };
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
          liveGates.delete(gate.id);
          continue;
        }
        view.group.traverse((child) => {
          const mesh = child as THREE.Mesh;
          if (mesh.isMesh && mesh.material instanceof THREE.MeshStandardMaterial) {
            const ghost = mesh.material.clone();
            ghost.color.set("#B9B2A4");
            mesh.material = ghost;
          }
        });
        view.group.rotation.z = Math.PI * 0.16;
      }
    }
    for (const [id, view] of this.gateViews) {
      if (liveGates.has(id)) continue;
      this.scene.remove(view.group);
      this.gateViews.delete(id);
    }

    // Thermals
    const liveThermals = new Set<number>();
    for (const zone of world.thermals) {
      const z = -(zone.z - travel);
      if (z > 6 || z < -320) continue;
      liveThermals.add(zone.id);
      let view = this.thermalViews.get(zone.id);
      if (!view) {
        const built = buildThermal(zone.radius);
        built.group.position.set(zone.x, Math.max(1, zone.y - 11), z);
        built.group.userData.animate = built.animate;
        this.scene.add(built.group);
        view = built.group;
        this.thermalViews.set(zone.id, view);
      }
      view.position.set(zone.x, Math.max(1, zone.y - 11), z);
      view.rotation.y += dt * 0.25;
      const animate = view.userData.animate as ((time: number) => void) | undefined;
      animate?.(this.time);
    }
    for (const [id, view] of this.thermalViews) {
      if (liveThermals.has(id)) continue;
      this.scene.remove(view);
      this.thermalViews.delete(id);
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
          const built = buildGull();
          this.scene.add(built.group);
          view = built;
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
          view = buildMast(obstacle.height);
          this.scene.add(view);
          this.mastViews.set(obstacle.id, view);
        }
        view.position.set(obstacle.x, 0, z);
      } else {
        liveGusts.add(obstacle.id);
        let view = this.gustViews.get(obstacle.id);
        if (!view) {
          view = buildGust();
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
    }
    for (const [id, view] of this.mastViews) {
      if (liveMasts.has(id)) continue;
      this.scene.remove(view);
      this.mastViews.delete(id);
    }
    for (const [id, view] of this.gustViews) {
      if (liveGusts.has(id)) continue;
      this.scene.remove(view);
      this.gustViews.delete(id);
    }

    // Landmarks
    const liveMarks = new Set<number>();
    for (const mark of world.landmarks) {
      const z = -(mark.z - travel);
      if (z > 10 || z < -220) continue;
      liveMarks.add(mark.id);
      let view = this.landmarkViews.get(mark.id);
      if (!view) {
        const built = buildLandmark(mark.landmarkId);
        const pivot = new THREE.Group();
        const spans = isSpanning(mark.landmarkId);
        const floating = isFloating(mark.landmarkId);
        pivot.add(built.group);
        pivot.position.set(spans ? 0 : mark.x, floating ? 0 : LAND_Y, z);
        pivot.rotation.x = -Math.PI / 2;
        this.scene.add(pivot);
        view = { pivot, progress: 0, revealed: mark.revealed, spans, landmarkId: mark.landmarkId };
        this.landmarkViews.set(mark.id, view);
        if (built.spin.length > 0) {
          pivot.userData.spin = built.spin;
        }
        if (built.bob.length > 0) {
          pivot.userData.bob = built.bob;
        }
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
      const spin = view.pivot.userData.spin as { object: THREE.Object3D; speed: number }[] | undefined;
      if (spin) spin.forEach((item) => (item.object.rotation.z += dt * item.speed));
      const bob = view.pivot.userData.bob as THREE.Object3D[] | undefined;
      if (bob) {
        bob.forEach((item) => {
          item.position.y = Math.sin(this.time * 1.1 + mark.id) * 0.22;
        });
      }
    }
    for (const [id, view] of this.landmarkViews) {
      if (liveMarks.has(id)) continue;
      this.scene.remove(view.pivot);
      this.landmarkViews.delete(id);
    }

    this.updateParticles(dt);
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
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.24), material);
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
    for (const view of this.gateViews.values()) this.scene.remove(view.group);
    for (const view of this.landmarkViews.values()) this.scene.remove(view.pivot);
    for (const view of this.thermalViews.values()) this.scene.remove(view);
    for (const view of this.gullViews.values()) this.scene.remove(view.group);
    for (const view of this.mastViews.values()) this.scene.remove(view);
    for (const view of this.gustViews.values()) this.scene.remove(view);
    this.gateViews.clear();
    this.landmarkViews.clear();
    this.thermalViews.clear();
    this.gullViews.clear();
    this.mastViews.clear();
    this.gustViews.clear();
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
  } {
    return {
      phase: this.phase,
      gates: this.gateViews.size,
      landmarks: this.landmarkViews.size,
      travel: this.engine ? Math.floor(this.engine.travel) : Math.floor(this.attractTravel),
      charge: this.charge,
      calls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
    };
  }

  /** Nudge the carousel of the daily course toward a landmark for tests. */
  get worldTravel(): number {
    return this.engine ? this.engine.travel : this.attractTravel;
  }

  get mode(): Mode | null {
    return this.engine ? this.engine.mode : null;
  }
}


