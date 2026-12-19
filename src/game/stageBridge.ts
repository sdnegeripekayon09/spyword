import { getSeatCoordinates } from './rules';
import type { GamePhase, PublicPlayer } from './types';

interface ThreeVector3 {
  x: number;
  y: number;
  z: number;
  set: (x: number, y: number, z: number) => ThreeVector3;
  copy: (v: ThreeVector3) => ThreeVector3;
  project: (camera: unknown) => ThreeVector3;
}

interface ThreeColor {
  r: number;
  g: number;
  b: number;
  set: (c: number | string) => ThreeColor;
  lerp: (c: ThreeColor, alpha: number) => ThreeColor;
  multiplyScalar: (s: number) => ThreeColor;
}

interface ThreeObject3D {
  name: string;
  visible: boolean;
  position: ThreeVector3;
  rotation: { x: number; y: number; z: number };
  scale: ThreeVector3;
  material?: {
    color?: ThreeColor;
    emissive?: ThreeColor;
    emissiveIntensity?: number;
    opacity?: number;
    transparent?: boolean;
  };
  children: ThreeObject3D[];
  add: (obj: ThreeObject3D) => void;
  remove: (obj: ThreeObject3D) => void;
  getObjectByName: (name: string) => ThreeObject3D | undefined;
  traverse: (cb: (obj: ThreeObject3D) => void) => void;
}

interface ThreeLike {
  Group: new () => ThreeObject3D;
  Mesh: new (geom: unknown, mat: unknown) => ThreeObject3D;
  CylinderGeometry: new (...args: number[]) => unknown;
  SphereGeometry: new (...args: number[]) => unknown;
  TorusGeometry: new (...args: number[]) => unknown;
  RingGeometry: new (...args: number[]) => unknown;
  CircleGeometry: new (...args: number[]) => unknown;
  ConeGeometry: new (...args: (number | boolean)[]) => unknown;
  OctahedronGeometry: new (...args: number[]) => unknown;
  MeshStandardMaterial: new (opts: Record<string, unknown>) => Record<string, unknown>;
  MeshBasicMaterial: new (opts: Record<string, unknown>) => Record<string, unknown>;
  Color: new (c: number | string) => ThreeColor;
  Vector3: new (x?: number, y?: number, z?: number) => ThreeVector3;
  DoubleSide: number;
}

interface SanctumGlobal {
  THREE?: ThreeLike;
  GAME?: {
    scene?: ThreeObject3D & {
      background?: ThreeColor;
      fog?: { color?: ThreeColor; density?: number; near?: number; far?: number };
    };
    camera?: {
      updateMatrixWorld?: () => void;
    };
    renderer?: {
      domElement?: HTMLCanvasElement;
    };
    Simulation?: Record<string, unknown>;
    World?: {
      setTileHighlights?: (list: unknown[]) => void;
    };
    Main?: {
      renderNow?: () => void;
    };
  };
}

export interface StageSyncPayload {
  phase: GamePhase;
  players: PublicPlayer[];
  activeSpeakerId: string | null;
  accusedSpyId: string | null;
  highlightMode?: 'host' | 'player' | 'landing';
}

interface PawnHandle {
  id: string;
  root: ThreeObject3D;
  bodyMesh: ThreeObject3D;
  hatMesh: ThreeObject3D;
  ringMesh: ThreeObject3D;
  headGroup: ThreeObject3D;
  baseX: number;
  baseZ: number;
  color: string;
  alive: boolean;
  isActive: boolean;
  hasSubmitted: boolean;
  labelEl: HTMLDivElement | null;
}

const PHASE_ATMOSPHERE: Record<
  GamePhase,
  { ringHex: number; spotHex: number; hemiTint: number; spotOpacity: number }
> = {
  lobby: { ringHex: 0x38bdf8, spotHex: 0xffd54f, hemiTint: 0xffffff, spotOpacity: 0.14 },
  reveal: { ringHex: 0xf59e0b, spotHex: 0xffe082, hemiTint: 0xfff8e1, spotOpacity: 0.24 },
  clue: { ringHex: 0xfbbf24, spotHex: 0xffe066, hemiTint: 0xfffdf5, spotOpacity: 0.28 },
  investigation: { ringHex: 0x60a5fa, spotHex: 0x93c5fd, hemiTint: 0xdbeafe, spotOpacity: 0.22 },
  discussion: { ringHex: 0xf59e0b, spotHex: 0xffcf56, hemiTint: 0xfff3d6, spotOpacity: 0.2 },
  voting: { ringHex: 0xef4444, spotHex: 0xfca5a5, hemiTint: 0xffedd5, spotOpacity: 0.24 },
  spy_guess: { ringHex: 0xf59e0b, spotHex: 0xfde047, hemiTint: 0xfef9c3, spotOpacity: 0.3 },
  debrief: { ringHex: 0x22c55e, spotHex: 0xffe57f, hemiTint: 0xffffff, spotOpacity: 0.26 },
};

export class ClassroomStageBridge {
  private stageGroup: ThreeObject3D | null = null;
  private daisRing: ThreeObject3D | null = null;
  private spotlightCone: ThreeObject3D | null = null;
  private spotlightBase: ThreeObject3D | null = null;
  private pawns = new Map<string, PawnHandle>();
  private labelsLayer: HTMLDivElement | null = null;
  private rafId: number | null = null;
  private currentPhase: GamePhase = 'lobby';
  private activeSpeakerId: string | null = null;
  private accusedSpyId: string | null = null;
  private lastTickMs = 0;
  private targetRingColor: ThreeColor | null = null;
  private targetSpotColor: ThreeColor | null = null;
  private started = false;
  private spotX = 0;
  private spotZ = 0;
  private spotTargetOpacity = 0;
  private projVec: ThreeVector3 | null = null;

  public mount(labelsLayer: HTMLDivElement | null): boolean {
    this.labelsLayer = labelsLayer;
    const win = window as unknown as SanctumGlobal;
    const THREE = win.THREE;
    const scene = win.GAME?.scene;
    if (!THREE || !scene || this.started) return Boolean(this.started);

    this.started = true;

    this.hideLegacyOverlay(win);

    // Disable old puzzle click picking so canvas stays strictly for stage viewing
    if (win.GAME?.Simulation) {
      win.GAME.Simulation.handlePick = () => {};
      win.GAME.Simulation.useAstralAid = () => {};
      win.GAME.Simulation.requestHint = () => {};
    }

    const group = new THREE.Group();
    group.name = 'SaksiBayanganStageRoot';
    scene.add(group);
    this.stageGroup = group;

    // Central sunlit discussion dais ring resting cleanly above y=0 sandstone tiles
    const daisGeom = new THREE.RingGeometry(1.75, 2.02, 48);
    const daisMat = new THREE.MeshBasicMaterial({
      color: PHASE_ATMOSPHERE.lobby.ringHex,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const dais = new THREE.Mesh(daisGeom, daisMat);
    dais.rotation.x = -Math.PI / 2;
    dais.position.set(0, 0.045, 0);
    dais.name = 'StageDaisRing';
    group.add(dais);
    this.daisRing = dais;

    // Moving golden spotlight cone for active speaker / accused spy
    const coneGeom = new THREE.ConeGeometry(1.3, 6.6, 28, 1, true);
    const coneMat = new THREE.MeshBasicMaterial({
      color: PHASE_ATMOSPHERE.clue.spotHex,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const cone = new THREE.Mesh(coneGeom, coneMat);
    cone.position.set(0, 3.32, 0);
    cone.name = 'StageSpotlightCone';
    cone.visible = false;
    group.add(cone);
    this.spotlightCone = cone;

    const spotDiscGeom = new THREE.RingGeometry(0.66, 0.92, 32);
    const spotDiscMat = new THREE.MeshBasicMaterial({
      color: 0xffe066,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const spotDisc = new THREE.Mesh(spotDiscGeom, spotDiscMat);
    spotDisc.rotation.x = -Math.PI / 2;
    spotDisc.position.set(0, 0.06, 0);
    spotDisc.visible = false;
    group.add(spotDisc);
    this.spotlightBase = spotDisc;

    this.targetRingColor = new THREE.Color(PHASE_ATMOSPHERE.lobby.ringHex);
    this.targetSpotColor = new THREE.Color(PHASE_ATMOSPHERE.lobby.spotHex);
    this.projVec = new THREE.Vector3(0, 0, 0);

    this.lastTickMs = performance.now();
    this.startLoop();
    win.GAME?.Main?.renderNow?.();
    return true;
  }

  public sync(payload: StageSyncPayload): void {
    const win = window as unknown as SanctumGlobal;
    const THREE = win.THREE;
    if (!this.stageGroup || !THREE) return;

    this.currentPhase = payload.phase;
    this.activeSpeakerId = payload.activeSpeakerId;
    this.accusedSpyId = payload.accusedSpyId;

    const atmo = PHASE_ATMOSPHERE[payload.phase] ?? PHASE_ATMOSPHERE.lobby;
    if (this.targetRingColor) this.targetRingColor.set(atmo.ringHex);
    if (this.targetSpotColor) this.targetSpotColor.set(atmo.spotHex);

    this.hideLegacyOverlay(win);

    const presentIds = new Set<string>();
    const total = Math.max(1, payload.players.length);

    payload.players.forEach((player, index) => {
      presentIds.add(player.id);
      const seat = getSeatCoordinates(index, total);
      let handle = this.pawns.get(player.id);
      if (!handle) {
        handle = this.createPawn(THREE, player, seat.x, seat.z, seat.angle);
        this.pawns.set(player.id, handle);
        this.stageGroup?.add(handle.root);
      }

      handle.baseX = seat.x;
      handle.baseZ = seat.z;
      if (payload.phase === 'lobby') {
        handle.root.position.x = seat.x;
        handle.root.position.z = seat.z;
      }
      handle.root.rotation.y = Math.atan2(-seat.x, -seat.z);
      handle.alive = player.alive;
      handle.color = player.avatarColor;
      handle.isActive =
        (payload.phase === 'clue' && payload.activeSpeakerId === player.id) ||
        (payload.phase === 'spy_guess' && payload.accusedSpyId === player.id);
      handle.hasSubmitted =
        (payload.phase === 'clue' && player.hasSubmittedClue) ||
        (payload.phase === 'voting' && player.hasVoted);

      // Update material state cleanly (deepened slightly so bright sunlit rig keeps rich painted colors)
      if (handle.bodyMesh.material?.color) {
        handle.bodyMesh.material.color.set(player.alive ? player.avatarColor : '#64748b');
        if (player.alive) handle.bodyMesh.material.color.multiplyScalar(0.62);
      }
      if (handle.hatMesh.material?.color) {
        handle.hatMesh.material.color.set(player.alive ? player.avatarColor : '#475569');
        if (player.alive) handle.hatMesh.material.color.multiplyScalar(0.55);
      }
      if (handle.ringMesh.material) {
        if (handle.ringMesh.material.color) {
          handle.ringMesh.material.color.set(
            handle.isActive ? 0xffd54f : handle.hasSubmitted ? 0x22c55e : player.avatarColor
          );
        }
        handle.ringMesh.material.opacity = !player.alive ? 0.2 : handle.isActive ? 0.92 : 0.68;
      }
      handle.headGroup.visible = player.alive;

      if (handle.labelEl) {
        const badge = !player.alive
          ? ' · Gugur'
          : handle.isActive
          ? ' · Bicara'
          : handle.hasSubmitted
          ? ' · Siap'
          : '';
        handle.labelEl.textContent = `${player.name}${badge}`;
        handle.labelEl.dataset.active = handle.isActive ? '1' : '0';
        handle.labelEl.dataset.alive = player.alive ? '1' : '0';
      }
    });

    // Remove departed players
    for (const [id, handle] of this.pawns.entries()) {
      if (!presentIds.has(id)) {
        this.stageGroup.remove(handle.root);
        if (handle.labelEl && handle.labelEl.parentElement) {
          handle.labelEl.parentElement.removeChild(handle.labelEl);
        }
        this.pawns.delete(id);
      }
    }

    // Spotlight positioning target
    const focusId =
      payload.phase === 'clue'
        ? payload.activeSpeakerId
        : payload.phase === 'spy_guess'
        ? payload.accusedSpyId
        : null;
    const focusHandle = focusId ? this.pawns.get(focusId) : undefined;
    if (focusHandle) {
      this.spotTargetOpacity = atmo.spotOpacity;
      if (this.spotlightCone) this.spotlightCone.visible = true;
      if (this.spotlightBase) this.spotlightBase.visible = true;
    } else if (payload.phase === 'voting' || payload.phase === 'reveal') {
      this.spotTargetOpacity = atmo.spotOpacity * 0.55;
      if (this.spotlightCone) this.spotlightCone.visible = true;
      if (this.spotlightBase) this.spotlightBase.visible = true;
    } else {
      this.spotTargetOpacity = 0;
    }

    // Keep floating DOM labels immediately locked to the snapped pawn positions before repainting
    const camera = win.GAME?.camera;
    if (camera) {
      camera.updateMatrixWorld?.();
      const vw = window.innerWidth || 1280;
      const vh = window.innerHeight || 720;
      this.pawns.forEach((p) => this.projectPawnLabel(p, camera, vw, vh));
    }

    // Ensure WebGL repaints promptly when players join/move or phase shifts (especially on software WebGL)
    win.GAME?.Main?.renderNow?.();
  }

  private createPawn(
    THREE: ThreeLike,
    player: PublicPlayer,
    x: number,
    z: number,
    angle: number
  ): PawnHandle {
    const root = new THREE.Group();
    root.name = `StudentPawn_${player.id}`;
    root.position.set(x, 0.02, z);
    root.scale.set(1.18, 1.24, 1.18);
    root.rotation.y = Math.atan2(-x, -z) || angle;

    // 1. Contact shadow disc grounded at y=0.015
    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.62, 24),
      new THREE.MeshBasicMaterial({
        color: 0x1a1510,
        transparent: true,
        opacity: 0.36,
        depthWrite: false,
      })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.set(0, 0.012, 0);
    root.add(shadow);

    // 2. Player seat indicator ring
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.56, 0.72, 28),
      new THREE.MeshBasicMaterial({
        color: player.avatarColor,
        transparent: true,
        opacity: 0.65,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(0, 0.026, 0);
    root.add(ring);

    // 3. Beveled stone pedestal base
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(0.46, 0.52, 0.2, 20),
      new THREE.MeshStandardMaterial({
        color: 0xefe3c8,
        roughness: 0.8,
        metalness: 0.08,
      })
    );
    base.position.set(0, 0.1, 0);
    root.add(base);

    // 4. Composite pawn torso / cloak
    const bodyColor = new THREE.Color(player.avatarColor).multiplyScalar(0.62);
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.38, 0.68, 18),
      new THREE.MeshStandardMaterial({
        color: bodyColor,
        roughness: 0.64,
        metalness: 0.05,
      })
    );
    body.position.set(0, 0.52, 0);
    root.add(body);

    // 5. Brass collar trim ring
    const collar = new THREE.Mesh(
      new THREE.TorusGeometry(0.25, 0.05, 10, 20),
      new THREE.MeshStandardMaterial({
        color: 0xe5a93b,
        roughness: 0.28,
        metalness: 0.75,
      })
    );
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, 0.86, 0);
    root.add(collar);

    // 6. Head + detective beret/crest group
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 1.12, 0);

    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.27, 18, 16),
      new THREE.MeshStandardMaterial({
        color: 0xeed0b0,
        roughness: 0.72,
        metalness: 0.02,
      })
    );
    headGroup.add(head);

    const hatColor = new THREE.Color(player.avatarColor).multiplyScalar(0.55);
    const hat = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.3, 0.14, 16),
      new THREE.MeshStandardMaterial({
        color: hatColor,
        roughness: 0.68,
        metalness: 0.04,
      })
    );
    hat.position.set(0, 0.2, 0);
    headGroup.add(hat);

    const crest = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.08, 0),
      new THREE.MeshStandardMaterial({
        color: 0xffc83b,
        roughness: 0.24,
        metalness: 0.78,
      })
    );
    crest.position.set(0, 0.33, 0);
    headGroup.add(crest);

    root.add(headGroup);

    // Floating crisp DOM nameplate projected directly via transform (zero React re-renders)
    let labelEl: HTMLDivElement | null = null;
    if (this.labelsLayer) {
      labelEl = document.createElement('div');
      labelEl.className = 'sb-pawn-label';
      labelEl.textContent = player.name;
      labelEl.style.position = 'absolute';
      labelEl.style.left = '0';
      labelEl.style.top = '0';
      labelEl.style.padding = '2px 8px';
      labelEl.style.borderRadius = '6px';
      labelEl.style.fontSize = '11px';
      labelEl.style.fontWeight = '700';
      labelEl.style.fontFamily = 'var(--font-display)';
      labelEl.style.whiteSpace = 'nowrap';
      labelEl.style.pointerEvents = 'none';
      labelEl.style.transform = 'translate(-9999px, -9999px)';
      labelEl.style.border = '1px solid rgba(255, 248, 232, 0.35)';
      labelEl.style.background = 'rgba(26, 34, 46, 0.9)';
      labelEl.style.color = '#f8f5ef';
      labelEl.style.boxShadow = '0 2px 8px rgba(0, 0, 0, 0.28)';
      this.labelsLayer.appendChild(labelEl);
    }

    return {
      id: player.id,
      root,
      bodyMesh: body,
      hatMesh: hat,
      ringMesh: ring,
      headGroup,
      baseX: x,
      baseZ: z,
      color: player.avatarColor,
      alive: player.alive,
      isActive: false,
      hasSubmitted: false,
      labelEl,
    };
  }

  private projectPawnLabel(p: PawnHandle, camera: unknown, vw: number, vh: number): void {
    if (!p.labelEl || !this.projVec) return;
    this.projVec.set(p.root.position.x, p.root.position.y + 2.22, p.root.position.z);
    this.projVec.project(camera);
    const behind = this.projVec.z > 1 || this.projVec.z < -1;
    if (behind) {
      p.labelEl.style.transform = 'translate(-9999px, -9999px)';
    } else {
      const sx = (this.projVec.x * 0.5 + 0.5) * vw;
      const sy = (-this.projVec.y * 0.5 + 0.5) * vh;
      p.labelEl.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px) translate(-50%, -100%)`;
      p.labelEl.style.background =
        p.isActive ? '#c97f17' : !p.alive ? 'rgba(51, 65, 85, 0.72)' : 'rgba(26, 34, 46, 0.9)';
      p.labelEl.style.color = !p.alive ? '#cbd5e1' : '#f8f5ef';
      p.labelEl.style.borderColor = p.isActive ? '#fef08a' : 'rgba(255, 248, 232, 0.35)';
    }
  }

  private startLoop(): void {
    const tick = (nowMs: number) => {
      this.rafId = requestAnimationFrame(tick);
      const dt = Math.min(0.05, Math.max(0.001, (nowMs - this.lastTickMs) * 0.001));
      this.lastTickMs = nowMs;
      const damp = 1 - Math.exp(-8 * dt);
      const elapsed = nowMs * 0.001;

      const win = window as unknown as SanctumGlobal;
      const camera = win.GAME?.camera;
      this.hideLegacyOverlay(win);

      // Smoothly move dais color
      if (this.daisRing?.material?.color && this.targetRingColor) {
        this.daisRing.material.color.lerp(this.targetRingColor, damp * 0.7);
      }

      // Smoothly move spotlight onto active speaker / accused spy / center
      const focusId =
        this.currentPhase === 'clue'
          ? this.activeSpeakerId
          : this.currentPhase === 'spy_guess'
          ? this.accusedSpyId
          : null;
      const focusPawn = focusId ? this.pawns.get(focusId) : undefined;
      const goalSpotX = focusPawn ? focusPawn.baseX : 0;
      const goalSpotZ = focusPawn ? focusPawn.baseZ : 0;
      this.spotX += (goalSpotX - this.spotX) * damp;
      this.spotZ += (goalSpotZ - this.spotZ) * damp;

      if (this.spotlightCone && this.spotlightBase) {
        this.spotlightCone.position.set(this.spotX, 3.32, this.spotZ);
        this.spotlightBase.position.set(this.spotX, 0.06, this.spotZ);
        if (this.spotlightCone.material) {
          if (this.spotlightCone.material.color && this.targetSpotColor) {
            this.spotlightCone.material.color.lerp(this.targetSpotColor, damp);
          }
          const curOp = this.spotlightCone.material.opacity ?? 0;
          const nextOp = curOp + (this.spotTargetOpacity - curOp) * damp;
          this.spotlightCone.material.opacity = nextOp;
          if (this.spotlightBase.material) {
            this.spotlightBase.material.opacity = nextOp * 2.2;
          }
          const show = nextOp > 0.01;
          this.spotlightCone.visible = show;
          this.spotlightBase.visible = show;
        }
      }

      const vw = window.innerWidth || 1280;
      const vh = window.innerHeight || 720;

      // Update each pawn position/bobbing & project DOM nameplates
      this.pawns.forEach((p, idxKey) => {
        const seed = idxKey.charCodeAt(idxKey.length - 1) * 0.37;
        p.root.position.x += (p.baseX - p.root.position.x) * damp;
        p.root.position.z += (p.baseZ - p.root.position.z) * damp;
        const bob = p.isActive ? Math.abs(Math.sin(elapsed * 4.2)) * 0.16 : p.alive ? Math.sin(elapsed * 1.8 + seed) * 0.025 : 0;
        p.root.position.y = 0.02 + bob;

        if (camera) {
          this.projectPawnLabel(p, camera, vw, vh);
        }
      });
    };

    this.rafId = requestAnimationFrame(tick);
  }

  private hideLegacyOverlay(win: SanctumGlobal): void {
    const scene = win.GAME?.scene;
    if (scene) {
      const oldUnits = scene.getObjectByName('UnitsRoot');
      if (oldUnits && oldUnits.visible) oldUnits.visible = false;
      const oldHover = scene.getObjectByName('TileHoverRing');
      if (oldHover && oldHover.visible) oldHover.visible = false;
    }
    if (win.GAME?.World?.setTileHighlights) {
      win.GAME.World.setTileHighlights([]);
    }
  }

  public setLabelsVisible(visible: boolean): void {
    if (this.labelsLayer) {
      this.labelsLayer.style.display = visible ? 'block' : 'none';
    }
  }

  public dispose(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.pawns.forEach((p) => {
      if (p.labelEl && p.labelEl.parentElement) {
        p.labelEl.parentElement.removeChild(p.labelEl);
      }
    });
    this.pawns.clear();
    const win = window as unknown as SanctumGlobal;
    if (this.stageGroup && win.GAME?.scene) {
      win.GAME.scene.remove(this.stageGroup);
    }
    this.stageGroup = null;
    this.started = false;
  }
}
