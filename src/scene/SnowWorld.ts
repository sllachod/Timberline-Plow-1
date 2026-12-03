import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { CozyAudioEngine } from '../audio/synth';
import {
  applyCarCollisionPenalty,
  applyDestructionPenalty,
  applyUfoBeamPulse,
  buildEndlessStage,
  buildRadarSnapshot,
  buildStage,
  canAffordUpgrade,
  CELL_SIZE,
  computeCollisionVehicleDamage,
  computeDaylightCycle,
  computeDynamicWeather,
  computeEffectiveGrip,
  computeInfiniteDaylightElapsed,
  computeSpatialListenerFromCamera,
  computeStarRating,
  computeStats,
  createInitialCombo,
  createInitialUpgrades,
  damageCabinObstacle,
  type DaylightCycleState,
  type DynamicWeatherState,
  generateRescueChunk,
  getDestructionProgress,
  getPropSpanishLabel,
  getStageCatalog,
  getStageProgress,
  getUpgradeCost,
  getVehicleDef,
  HALF_WORLD,
  isOnBlackIce,
  RESCUE_CHUNK_LENGTH,
  type RescueChunkData,
  RESCUE_ROAD_HALF_WIDTH,
  resolveObstacleCollisions,
  STAGE_METADATA,
  stepCombo,
  stepEndlessSnowRegrowth,
  stepStuckMeter,
  stepUfoPhysics,
  stepVehiclePhysics,
  sweepBlackIcePatches,
  sweepSnowCells,
  UPGRADE_DEFS,
} from '../game/logic';
import type {
  ActiveRescueHud,
  ComboState,
  GameMode,
  GameOutcome,
  GamePhase,
  HudSnapshot,
  IcePatchDef,
  InfiniteDefeatReason,
  LightPhaseId,
  RescueMissionDef,
  StageDef,
  StageRecord,
  StageSummaryItem,
  UpgradeKey,
  UpgradeLevels,
  VehicleId,
  WeatherKind,
} from '../game/types';
import {
  createBlackIceMesh,
  createBoulder,
  createCabin,
  createCrawlerPlow,
  createPickupMesh,
  createPineTree,
  createPlowTruck,
  createRescueBeaconRing,
  createSnowman,
  createSnowmobilePlow,
  createStrandedCar,
  createStreetLamp,
  createUfoPlow,
  type PlowTruckRig,
} from './models';
import { createProceduralTextures, type ProceduralTextures } from './textures';

interface InputState {
  held: Set<string>;
  boostHeld: boolean;
  analogActive: boolean;
  analogThrottle: number;
  analogSteer: number;
}

interface BurstParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rotX: number;
  rotY: number;
  scale: number;
  life: number;
  maxLife: number;
  kind: number; // 0 = snow, 1 = spark/heat, 2 = smoke
}

interface AmbientFlake {
  x: number;
  y: number;
  z: number;
  speedY: number;
  swayPhase: number;
  scale: number;
}

const STAGE_RECORDS_STORAGE_KEY = 'timberline_plow_stages_v1';
const VEHICLE_STORAGE_KEY = 'timberline_plow_vehicle_v1';
const INFINITE_RECORDS_STORAGE_KEY = 'timberline_infinite_records_v1';
const BANK_COINS_STORAGE_KEY = 'timberline_bank_coins_v1';
const UNLOCKED_VEHICLES_STORAGE_KEY = 'timberline_unlocked_vehicles_v1';

const DEFAULT_CAMERA_ANGLE = Math.PI * 0.25;
const DEFAULT_CAMERA_PITCH = 0.66;

const PARTICLE_POOL_SIZE = 240;
const AMBIENT_FLAKE_COUNT = 420;
const RESCUE_POOL_SIZE = 1400;

// Reusable scratch math objects (zero GC in loop)
const _dummy = new THREE.Object3D();
const _color = new THREE.Color();
const _stormFogColor = new THREE.Color(0xc8d8ea);
const _targetCamPos = new THREE.Vector3();
const _targetLookAt = new THREE.Vector3();
const _currentLookAt = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createPillowSnowGeometry(size: number, bevelSegments = 2): THREE.BufferGeometry {
  const half = size * 0.48;
  const r = size * 0.14;
  const shape = new THREE.Shape();
  shape.moveTo(-half + r, -half);
  shape.lineTo(half - r, -half);
  shape.quadraticCurveTo(half, -half, half, -half + r);
  shape.lineTo(half, half - r);
  shape.quadraticCurveTo(half, half, half - r, half);
  shape.lineTo(-half + r, half);
  shape.quadraticCurveTo(-half, half, -half, half - r);
  shape.lineTo(-half, -half + r);
  shape.quadraticCurveTo(-half, -half, -half + r, -half);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.72,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.1,
    bevelSegments,
    steps: 1,
  });
  geo.rotateX(-Math.PI / 2);
  // Shift base to y = 0 and normalize height to ~1.0
  geo.computeBoundingBox();
  if (geo.boundingBox) {
    const minY = geo.boundingBox.min.y;
    const height = Math.max(0.01, geo.boundingBox.max.y - minY);
    geo.translate(0, -minY, 0);
    geo.scale(1, 1 / height, 1);
  }
  return geo;
}

export class SnowWorld {
  private container: HTMLElement;
  private onHudUpdate: (snapshot: HudSnapshot) => void;
  private audio: CozyAudioEngine;

  private isSoftwareGl: boolean;
  private isMobilePerfTier: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private fog: THREE.FogExp2;
  private camera: THREE.OrthographicCamera;
  private hemiLight: THREE.HemisphereLight;
  private dirLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private textures: ProceduralTextures;

  private truckRig: PlowTruckRig;
  private groundPlane!: THREE.Mesh;
  private horizonGroup!: THREE.Group;
  private rescueBeacon: THREE.Group;
  private worldGroup: THREE.Group;
  private snowInstanced: THREE.InstancedMesh | null = null;
  private roadInstanced: THREE.InstancedMesh | null = null;
  private curbInstanced: THREE.InstancedMesh | null = null;
  private pickupMeshes: Map<string, THREE.Group> = new Map();
  private obstacleMeshes: Map<string, THREE.Group> = new Map();
  private iceMeshes: Map<string, THREE.Group> = new Map();
  private nightEmissiveMats: Array<{ mat: THREE.MeshStandardMaterial; base: number }> = [];
  private nightHaloMats: Array<{ mat: THREE.MeshBasicMaterial; base: number }> = [];
  private beamRings: Array<{ mesh: THREE.Mesh; life: number; maxLife: number }> = [];
  private fallingProps: Array<{
    mesh: THREE.Group;
    vx: number;
    vy: number;
    vz: number;
    spinX: number;
    spinZ: number;
    life: number;
  }> = [];

  private particleInstanced: THREE.InstancedMesh;
  private particles: BurstParticle[] = [];
  private particleCursor = 0;

  private ambientFlakesMesh: THREE.InstancedMesh;
  private ambientFlakes: AmbientFlake[] = [];

  private frustumSize = 23;
  private targetFrustumSize = 23;
  private frameId = 0;
  private isTimeoutFrame = false;
  private disposed = false;
  private lastTime = 0;
  private hudThrottleTimer = 0;

  // Game State
  private phase: GamePhase = 'title';
  private outcome: GameOutcome = 'none';
  private gameMode: GameMode = 'campaign';
  private defeatReason: InfiniteDefeatReason = 'none';
  private stageIndex = 0;
  private stage: StageDef;
  private stageRecords: Record<number, StageRecord> = {};
  private infiniteRecords: {
    bestEndlessScore: number;
    bestRescueScore: number;
    bestRescuesCompleted: number;
    bestRescueDistance: number;
  } = {
    bestEndlessScore: 0,
    bestRescueScore: 0,
    bestRescuesCompleted: 0,
    bestRescueDistance: 0,
  };
  private selectedVehicle: VehicleId = 'truck';
  private unlockedVehicles: Set<VehicleId> = new Set(['truck', 'ufo']);
  private upgrades: UpgradeLevels = createInitialUpgrades();
  private coins = 0;
  private bankedCoins = 0;
  private stageCoinsEarned = 0;
  private score = 0;
  private bestScore = 0;
  private combo: ComboState = createInitialCombo();
  private elapsedSeconds = 0;
  private currentLightCycle: DaylightCycleState = computeDaylightCycle(0);
  private lastLightPhase: LightPhaseId = 'morning';
  private currentWeather: DynamicWeatherState = computeDynamicWeather(0, 0);
  private lastWeatherKind: WeatherKind = 'clear';
  private cameraPreset = 0;
  private cameraAngle = DEFAULT_CAMERA_ANGLE;
  private targetCameraAngle = DEFAULT_CAMERA_ANGLE;
  private cameraPitch = DEFAULT_CAMERA_PITCH;
  private targetCameraPitch = DEFAULT_CAMERA_PITCH;
  private isDraggingCamera = false;
  private dragLastX = 0;
  private dragLastY = 0;
  private lastEventBanner: string | null = null;
  private bannerTimer = 0;

  // Infinite Survival & Rescue State
  private vehicleHealth = 100;
  private stuckPercent = 0;
  private isBoggedDown = false;
  private onBlackIce = false;
  private lastOnBlackIce = false;
  private rescuesCompleted = 0;
  private distanceMeters = 0;
  private totalBlocksCleared = 0;
  private rescueChunks: Map<number, RescueChunkData> = new Map();
  private rescueMissions: RescueMissionDef[] = [];
  private rescueRoadTiles: Array<{ x: number; z: number; chunkIndex: number }> = [];
  private nextRescueCellId = 0;
  private endlessPickupTimer = 0;
  private bogWarningTimer = 0;

  // Truck Physics State
  private truckX = 0;
  private truckZ = 0;
  private truckYaw = Math.PI;
  private truckSpeed = 0;
  private truckLateralSpeed = 0;
  private truckSteerAngle = 0;
  private truckYawRate = 0;
  private boostCharge = 1.0;
  private isBoosting = false;
  private ufoBeamCharge = 1.0;
  private hitstopTimer = 0;
  private cabinHitCooldown = 0;
  private carHitCooldown = 0;
  private blackIceHitCooldown = 0;
  private snowmobilePlowTimer = 0;
  private vehicleRideY = 0;
  private trauma = 0;
  private titleOrbitAngle = 0.65;
  private lastPlowCount = 0;

  private input: InputState = {
    held: new Set<string>(),
    boostHeld: false,
    analogActive: false,
    analogThrottle: 0,
    analogSteer: 0,
  };

  private resizeObserver: ResizeObserver;
  private boundPointerDown: (e: PointerEvent) => void;
  private boundPointerMove: (e: PointerEvent) => void;
  private boundPointerUp: () => void;
  private boundWheel: (e: WheelEvent) => void;

  constructor(
    container: HTMLElement,
    audio: CozyAudioEngine,
    onHudUpdate: (snapshot: HudSnapshot) => void,
    initialAutostart = false,
    initialElapsed = 0,
    initialVehicle?: VehicleId,
    initialMode: GameMode = 'campaign',
  ) {
    this.container = container;
    this.audio = audio;
    this.onHudUpdate = onHudUpdate;
    this.gameMode = initialMode;
    this.isSoftwareGl = detectSoftwareWebGL();
    const isCoarsePointer =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(pointer: coarse)').matches;
    const isCompactViewport =
      typeof window !== 'undefined' && Math.min(window.innerWidth, window.innerHeight) < 900;
    this.isMobilePerfTier = !this.isSoftwareGl && (isCoarsePointer || isCompactViewport);

    // Load saved best score, wallet coins, unlocked/selected vehicle, infinite records, & per-stage records safely
    try {
      const saved = window.localStorage.getItem('timberline_plow_best');
      if (saved) this.bestScore = Number(saved) || 0;
      const savedBank = window.localStorage.getItem(BANK_COINS_STORAGE_KEY);
      if (savedBank) this.bankedCoins = Math.max(0, Number(savedBank) || 0);
      const savedUnlocks = window.localStorage.getItem(UNLOCKED_VEHICLES_STORAGE_KEY);
      if (savedUnlocks) {
        const parsedUnlocks = JSON.parse(savedUnlocks) as VehicleId[];
        if (Array.isArray(parsedUnlocks)) {
          parsedUnlocks.forEach((v) => {
            if (v === 'truck' || v === 'ufo' || v === 'snowmobile' || v === 'crawler') {
              this.unlockedVehicles.add(v);
            }
          });
        }
      }
      const savedVehicle = window.localStorage.getItem(VEHICLE_STORAGE_KEY);
      if (
        (savedVehicle === 'ufo' ||
          savedVehicle === 'truck' ||
          savedVehicle === 'snowmobile' ||
          savedVehicle === 'crawler') &&
        this.unlockedVehicles.has(savedVehicle)
      ) {
        this.selectedVehicle = savedVehicle;
      }
      const savedInf = window.localStorage.getItem(INFINITE_RECORDS_STORAGE_KEY);
      if (savedInf) {
        const parsedInf = JSON.parse(savedInf) as Partial<typeof this.infiniteRecords>;
        if (parsedInf && typeof parsedInf === 'object') {
          this.infiniteRecords = {
            bestEndlessScore: Number(parsedInf.bestEndlessScore) || 0,
            bestRescueScore: Number(parsedInf.bestRescueScore) || 0,
            bestRescuesCompleted: Number(parsedInf.bestRescuesCompleted) || 0,
            bestRescueDistance: Number(parsedInf.bestRescueDistance) || 0,
          };
        }
      }
      const savedStages = window.localStorage.getItem(STAGE_RECORDS_STORAGE_KEY);
      if (savedStages) {
        const parsed = JSON.parse(savedStages) as Record<string, StageRecord>;
        if (parsed && typeof parsed === 'object') {
          Object.entries(parsed).forEach(([k, v]) => {
            const id = Number(k);
            if (!Number.isNaN(id) && v && typeof v === 'object') {
              this.stageRecords[id] = {
                bestScore: Number(v.bestScore) || 0,
                bestStars: Number(v.bestStars) || 0,
                cleared: Boolean(v.cleared),
              };
            }
          });
        }
      }
    } catch {
      // ignore storage errors
    }

    if (
      initialVehicle === 'ufo' ||
      initialVehicle === 'truck' ||
      initialVehicle === 'snowmobile' ||
      initialVehicle === 'crawler'
    ) {
      this.unlockedVehicles.add(initialVehicle);
      this.selectedVehicle = initialVehicle;
    }

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && !this.isMobilePerfTier,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(
      this.isSoftwareGl
        ? 0.75
        : this.isMobilePerfTier
        ? Math.min(window.devicePixelRatio || 1, 1.25)
        : Math.min(window.devicePixelRatio || 1, 2),
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = this.isMobilePerfTier
      ? THREE.PCFShadowMap
      : THREE.PCFSoftShadowMap;

    const width = Math.max(1, container.clientWidth || window.innerWidth);
    const height = Math.max(1, container.clientHeight || window.innerHeight);
    this.renderer.setSize(width, height);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.tabIndex = 0;
    container.appendChild(this.renderer.domElement);

    // Scene & Dynamic Winter Atmosphere
    this.scene = new THREE.Scene();
    const skyColor = 0xc9def2;
    this.scene.background = new THREE.Color(skyColor);
    this.fog = new THREE.FogExp2(skyColor, 0.0115);
    this.scene.fog = this.fog;

    // Mandatory studio environment map for crisp metallic/clearcoat highlights
    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 1.0;
    pmremGenerator.dispose();

    // True Isometric Orthographic Camera
    const aspect = width / height;
    this.camera = new THREE.OrthographicCamera(
      (-this.frustumSize * aspect) / 2,
      (this.frustumSize * aspect) / 2,
      this.frustumSize / 2,
      -this.frustumSize / 2,
      0.5,
      180,
    );

    // Warm Golden-Hour Sun Key + Cool Alpine Sky/Snow Fill
    this.hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x5c7291, 0.85);
    this.scene.add(this.hemiLight);

    this.dirLight = new THREE.DirectionalLight(0xffe5bd, 2.05);
    this.dirLight.position.set(24, 34, 22);
    this.dirLight.castShadow = !this.isSoftwareGl;
    const shadowRes = this.isMobilePerfTier ? 512 : 1024;
    this.dirLight.shadow.mapSize.width = shadowRes;
    this.dirLight.shadow.mapSize.height = shadowRes;
    this.dirLight.shadow.camera.near = 5;
    this.dirLight.shadow.camera.far = 95;
    const d = this.isMobilePerfTier ? 22 : 28;
    this.dirLight.shadow.camera.left = -d;
    this.dirLight.shadow.camera.right = d;
    this.dirLight.shadow.camera.top = d;
    this.dirLight.shadow.camera.bottom = -d;
    this.dirLight.shadow.bias = -0.0005;
    this.dirLight.shadow.normalBias = 0.02;
    this.scene.add(this.dirLight);
    this.scene.add(this.dirLight.target);

    this.rimLight = new THREE.DirectionalLight(0x93c5fd, 0.55);
    this.rimLight.position.set(-22, 16, -24);
    this.scene.add(this.rimLight);

    // Textures & Ground Valley Plane (extends well beyond playable village)
    const rawAniso = this.renderer.capabilities.getMaxAnisotropy();
    const maxAniso = this.isMobilePerfTier ? Math.min(2, rawAniso) : Math.min(8, rawAniso);
    this.textures = createProceduralTextures(maxAniso);

    const groundMat = new THREE.MeshStandardMaterial({
      map: this.textures.snowAlbedo,
      bumpMap: this.isMobilePerfTier ? undefined : this.textures.snowBump,
      bumpScale: 0.08,
      color: 0xffffff,
      roughness: 0.78,
      metalness: 0.02,
    });
    const groundPlane = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), groundMat);
    groundPlane.rotation.x = -Math.PI / 2;
    groundPlane.position.y = 0;
    groundPlane.receiveShadow = true;
    this.groundPlane = groundPlane;
    this.scene.add(groundPlane);

    // Distant snow hills framing the horizon naturally
    this.horizonGroup = new THREE.Group();
    this.scene.add(this.horizonGroup);
    this.buildHorizonHills();

    // World container for current stage
    this.worldGroup = new THREE.Group();
    this.scene.add(this.worldGroup);

    // Express Rescue Beacon Ring (shown on active Rescue Mission target)
    this.rescueBeacon = createRescueBeaconRing();
    this.rescueBeacon.visible = false;
    this.scene.add(this.rescueBeacon);

    // Hero Plow Vehicle (Truck, UFO, Snowmobile, or Crawler)
    this.truckRig = this.createVehicleRig(this.selectedVehicle);
    this.scene.add(this.truckRig.root);

    // Pooled Burst Particles (InstancedMesh)
    const particleGeo = new THREE.DodecahedronGeometry(0.16, 0);
    const particleMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.45,
    });
    this.particleInstanced = new THREE.InstancedMesh(particleGeo, particleMat, PARTICLE_POOL_SIZE);
    this.particleInstanced.frustumCulled = false;
    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        rotX: 0,
        rotY: 0,
        scale: 0,
        life: 0,
        maxLife: 1,
        kind: 0,
      });
      _dummy.position.set(0, -50, 0);
      _dummy.scale.setScalar(0.001);
      _dummy.updateMatrix();
      this.particleInstanced.setMatrixAt(i, _dummy.matrix);
      this.particleInstanced.setColorAt(i, _color.setHex(0xffffff));
    }
    this.particleInstanced.instanceMatrix.needsUpdate = true;
    if (this.particleInstanced.instanceColor) {
      this.particleInstanced.instanceColor.needsUpdate = true;
    }
    this.scene.add(this.particleInstanced);

    // Ambient Winter Snowfall (InstancedMesh)
    const flakeGeo = new THREE.OctahedronGeometry(0.08, 0);
    const flakeMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.78,
    });
    this.ambientFlakesMesh = new THREE.InstancedMesh(flakeGeo, flakeMat, AMBIENT_FLAKE_COUNT);
    this.ambientFlakesMesh.frustumCulled = false;
    for (let i = 0; i < AMBIENT_FLAKE_COUNT; i++) {
      this.ambientFlakes.push({
        x: (Math.random() - 0.5) * 52,
        y: Math.random() * 18,
        z: (Math.random() - 0.5) * 52,
        speedY: 1.3 + Math.random() * 1.6,
        swayPhase: Math.random() * Math.PI * 2,
        scale: 0.65 + Math.random() * 0.85,
      });
    }
    this.scene.add(this.ambientFlakesMesh);

    // Load initial stage / mode
    if (this.gameMode === 'endless') {
      this.stage = buildEndlessStage();
      this.loadStageScene(this.stage);
    } else if (this.gameMode === 'rescue') {
      this.stage = this.createEmptyRescueStage();
      this.initRescueRoadScene();
    } else {
      this.stage = buildStage(0);
      this.loadStageScene(this.stage);
    }

    if (initialAutostart) {
      this.phase = 'playing';
      document.body.dataset.state = 'playing';
    } else {
      this.phase = 'title';
      document.body.dataset.state = 'title';
    }

    // Snap camera initially
    _currentLookAt.set(this.truckX, 0.8, this.truckZ);
    this.positionCameraImmediate();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    if (initialElapsed > 0) {
      this.elapsedSeconds = initialElapsed;
      this.applyDaylightCycle(this.elapsedSeconds);
    }

    // ResizeObserver for crisp viewport sizing
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    // Interactive Dynamic Camera Controls (Drag to Orbit/Tilt, Wheel to Zoom)
    this.boundPointerDown = (e: PointerEvent) => {
      if (this.phase !== 'playing') return;
      this.isDraggingCamera = true;
      this.dragLastX = e.clientX;
      this.dragLastY = e.clientY;
    };
    this.boundPointerMove = (e: PointerEvent) => {
      if (!this.isDraggingCamera || this.phase !== 'playing') return;
      const dx = e.clientX - this.dragLastX;
      const dy = e.clientY - this.dragLastY;
      this.dragLastX = e.clientX;
      this.dragLastY = e.clientY;
      this.targetCameraAngle -= dx * 0.0085;
      this.targetCameraPitch = THREE.MathUtils.clamp(
        this.targetCameraPitch + dy * 0.0055,
        0.38,
        1.18,
      );
    };
    this.boundPointerUp = () => {
      this.isDraggingCamera = false;
    };
    this.boundWheel = (e: WheelEvent) => {
      if (this.phase !== 'playing') return;
      e.preventDefault();
      this.targetFrustumSize = THREE.MathUtils.clamp(
        this.targetFrustumSize + e.deltaY * 0.012,
        16,
        31,
      );
    };

    const domEl = this.renderer.domElement;
    domEl.addEventListener('pointerdown', this.boundPointerDown);
    window.addEventListener('pointermove', this.boundPointerMove);
    window.addEventListener('pointerup', this.boundPointerUp);
    domEl.addEventListener('wheel', this.boundWheel, { passive: false });

    this.emitHud();
    this.renderer.render(this.scene, this.camera);
    this.lastTime = performance.now();
    this.scheduleNextTick();
  }

  private buildHorizonHills(): void {
    const hillMat = new THREE.MeshStandardMaterial({
      color: 0xdce7f5,
      roughness: 0.85,
      metalness: 0.0,
    });
    const hillPositions: Array<[number, number, number, number]> = [
      [-48, -46, 22, 11],
      [0, -54, 28, 13],
      [48, -44, 24, 12],
      [-54, 8, 22, 10],
      [54, 10, 22, 10],
      [-46, 48, 24, 11],
      [46, 48, 24, 11],
    ];
    hillPositions.forEach(([x, z, r, h]) => {
      const hill = new THREE.Mesh(
        new THREE.ConeGeometry(r, h, 7),
        hillMat,
      );
      if (x === 0) {
        hill.name = 'horizon-center-hill';
      }
      hill.position.set(x, h * 0.42, z);
      hill.rotation.y = x * 0.1;
      this.horizonGroup.add(hill);
    });
  }

  private loadStageScene(stage: StageDef): void {
    // Clear previous stage children cleanly
    while (this.worldGroup.children.length > 0) {
      const child = this.worldGroup.children[0];
      this.worldGroup.remove(child);
    }
    if (this.snowInstanced) {
      this.snowInstanced.geometry.dispose();
      (this.snowInstanced.material as THREE.Material).dispose();
      this.snowInstanced = null;
    }
    if (this.roadInstanced) {
      this.roadInstanced.geometry.dispose();
      (this.roadInstanced.material as THREE.Material).dispose();
      this.roadInstanced = null;
    }
    if (this.curbInstanced) {
      this.curbInstanced.geometry.dispose();
      (this.curbInstanced.material as THREE.Material).dispose();
      this.curbInstanced = null;
    }
    this.pickupMeshes.clear();
    this.obstacleMeshes.clear();
    this.iceMeshes.clear();
    this.nightEmissiveMats = [];
    this.nightHaloMats = [];
    this.fallingProps = [];
    this.clearBeamRings();
    this.outcome = 'none';
    this.applyBiomeSurfacePalette(stage.biome);

    // 1. Stone Curb Shoulder & Road Surface Tiles (InstancedMesh)
    const roadCount = stage.roadTiles.size;
    const curbGeo = new THREE.BoxGeometry(CELL_SIZE * 1.18, 0.04, CELL_SIZE * 1.18);
    const curbMat = new THREE.MeshStandardMaterial({
      color: 0x5c677d,
      roughness: 0.88,
      metalness: 0.04,
    });
    this.curbInstanced = new THREE.InstancedMesh(curbGeo, curbMat, roadCount);
    this.curbInstanced.receiveShadow = true;

    const roadGeo = new THREE.BoxGeometry(CELL_SIZE * 1.02, 0.07, CELL_SIZE * 1.02);
    const roadMat = new THREE.MeshStandardMaterial({
      map: this.textures.roadAlbedo,
      bumpMap: this.isMobilePerfTier ? undefined : this.textures.roadBump,
      bumpScale: 0.04,
      color: 0xffffff,
      roughness: 0.72,
      metalness: 0.05,
    });
    this.roadInstanced = new THREE.InstancedMesh(roadGeo, roadMat, roadCount);
    this.roadInstanced.receiveShadow = true;

    let rIdx = 0;
    for (const k of stage.roadTiles) {
      const [gxStr, gzStr] = k.split(',');
      const gx = Number(gxStr);
      const gz = Number(gzStr);
      const wx = (gx - stage.gridSize / 2 + 0.5) * CELL_SIZE;
      const wz = (gz - stage.gridSize / 2 + 0.5) * CELL_SIZE;

      _dummy.position.set(wx, 0.02, wz);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      this.curbInstanced.setMatrixAt(rIdx, _dummy.matrix);

      _dummy.position.set(wx, 0.035, wz);
      _dummy.updateMatrix();
      this.roadInstanced.setMatrixAt(rIdx++, _dummy.matrix);
    }
    this.curbInstanced.instanceMatrix.needsUpdate = true;
    this.curbInstanced.computeBoundingSphere();
    this.worldGroup.add(this.curbInstanced);

    this.roadInstanced.instanceMatrix.needsUpdate = true;
    this.roadInstanced.computeBoundingSphere();
    this.worldGroup.add(this.roadInstanced);

    // 2. Sculpted Pillow Snow Cells (InstancedMesh)
    const snowGeo = createPillowSnowGeometry(CELL_SIZE, this.isMobilePerfTier ? 1 : 2);
    const snowMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.58,
      metalness: 0.02,
    });
    this.snowInstanced = new THREE.InstancedMesh(
      snowGeo,
      snowMat,
      Math.max(1, stage.snowCells.length),
    );
    this.snowInstanced.castShadow = !this.isSoftwareGl && !this.isMobilePerfTier;
    this.snowInstanced.receiveShadow = !this.isMobilePerfTier;
    this.snowInstanced.frustumCulled = false;

    for (let i = 0; i < stage.snowCells.length; i++) {
      const cell = stage.snowCells[i];
      _dummy.position.set(cell.x, 0.07, cell.z);
      _dummy.rotation.set(0, ((cell.gx * 7 + cell.gz * 13) % 4) * (Math.PI / 2), 0);
      _dummy.scale.set(1, cell.visualHeight, 1);
      _dummy.updateMatrix();
      this.snowInstanced.setMatrixAt(i, _dummy.matrix);

      if (cell.hidden) {
        _color.setHex(stage.biome === 'lunar' ? 0x67e8f9 : 0xb3ecff);
      } else if (stage.biome === 'lunar') {
        if (cell.initialDepth === 3) _color.setHex(0xa5b4fc);
        else if (cell.initialDepth === 2) _color.setHex(0xc7d2fe);
        else _color.setHex(0xe0e7ff);
      } else if (cell.initialDepth === 3) {
        _color.setHex(0xbcd8f5);
      } else if (cell.initialDepth === 2) {
        _color.setHex(0xdbeafa);
      } else {
        _color.setHex(0xf6faff);
      }
      this.snowInstanced.setColorAt(i, _color);
    }
    this.snowInstanced.instanceMatrix.needsUpdate = true;
    if (this.snowInstanced.instanceColor) {
      this.snowInstanced.instanceColor.needsUpdate = true;
    }
    this.worldGroup.add(this.snowInstanced);

    // 3. Village Obstacles & Scenic Landmarks
    for (const obs of stage.obstacles) {
      const mesh = this.buildObstacleMesh(obs, stage.biome);
      this.worldGroup.add(mesh);
      this.obstacleMeshes.set(obs.id, mesh);
    }

    // 4. Black Ice Slicks
    for (const ice of stage.icePatches) {
      const mesh = createBlackIceMesh(ice.radius);
      mesh.position.set(ice.x, 0, ice.z);
      this.worldGroup.add(mesh);
      this.iceMeshes.set(ice.id, mesh);
    }

    // 5. Golden Cocoa & Starflake Pickups
    for (const p of stage.pickups) {
      const mesh = createPickupMesh(p.kind);
      mesh.position.set(p.x, 0.06, p.z);
      this.worldGroup.add(mesh);
      this.pickupMeshes.set(p.id, mesh);
    }

    // Reset ground/horizon/beacon & vehicle state
    this.groundPlane.position.set(0, 0, 0);
    this.horizonGroup.position.set(0, 0, 0);
    const centerHill = this.horizonGroup.getObjectByName('horizon-center-hill');
    if (centerHill) centerHill.visible = true;
    this.rescueBeacon.visible = false;
    this.defeatReason = 'none';
    this.vehicleHealth = 100;
    this.stuckPercent = 0;
    this.isBoggedDown = false;
    this.onBlackIce = false;
    this.lastOnBlackIce = false;
    this.rescuesCompleted = 0;
    this.distanceMeters = 0;
    this.totalBlocksCleared = 0;
    this.endlessPickupTimer = 0;
    this.bogWarningTimer = 0;

    // Reset truck at spawn facing open snow road
    this.truckX = stage.spawnX;
    this.truckZ = stage.spawnZ;
    this.truckYaw = stage.spawnYaw;
    this.truckSpeed = 0;
    this.truckLateralSpeed = 0;
    this.truckSteerAngle = 0;
    this.truckYawRate = 0;
    this.lastPlowCount = 0;
    this.boostCharge = 1.0;
    this.isBoosting = false;
    this.ufoBeamCharge = 1.0;
    this.stageCoinsEarned = 0;
    this.cabinHitCooldown = 0;
    this.carHitCooldown = 0;
    this.blackIceHitCooldown = 0;
    this.snowmobilePlowTimer = 0;
    this.vehicleRideY = 0;
    this.truckRig.root.position.set(this.truckX, 0, this.truckZ);
    this.truckRig.root.rotation.y = this.truckYaw;
    this.truckRig.applyUpgrades(this.upgrades);
    this.lastWeatherKind = 'clear';
    this.applyDaylightCycle(0);
  }

  private buildObstacleMesh(
    obs: StageDef['obstacles'][number],
    biome: StageDef['biome'] = 'alpine',
  ): THREE.Group {
    let mesh: THREE.Group;
    if (obs.kind === 'cabin') {
      mesh = createCabin(obs.variant, this.textures, biome === 'lunar');
    } else if (obs.kind === 'car') {
      mesh = createStrandedCar(obs.variant, this.textures);
    } else if (obs.kind === 'pine') {
      mesh = createPineTree(obs.variant, this.textures, biome === 'christmas');
    } else if (obs.kind === 'lamp') {
      mesh = createStreetLamp();
    } else if (obs.kind === 'snowman') {
      mesh = createSnowman();
    } else {
      mesh = createBoulder(biome === 'lunar');
    }
    mesh.position.set(obs.x, 0, obs.z);
    mesh.rotation.y = obs.rotation;
    mesh.scale.setScalar(obs.scale);
    mesh.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mat = (child as THREE.Mesh).material;
        if (mat && !Array.isArray(mat)) {
          if (mat.name === 'night-emissive' && mat instanceof THREE.MeshStandardMaterial) {
            this.nightEmissiveMats.push({ mat, base: mat.emissiveIntensity });
          } else if (mat.name === 'night-halo' && mat instanceof THREE.MeshBasicMaterial) {
            this.nightHaloMats.push({ mat, base: mat.opacity });
          }
        }
      }
    });
    return mesh;
  }

  private createVehicleRig(id: VehicleId): PlowTruckRig {
    if (id === 'ufo') return createUfoPlow(this.textures);
    if (id === 'snowmobile') return createSnowmobilePlow(this.textures);
    if (id === 'crawler') return createCrawlerPlow(this.textures);
    return createPlowTruck(this.textures);
  }

  private applyBiomeSurfacePalette(biome: StageDef['biome']): void {
    const gMat = this.groundPlane.material as THREE.MeshStandardMaterial;
    if (biome === 'lunar') {
      gMat.color.setHex(0x474362);
    } else if (biome === 'highway') {
      gMat.color.setHex(0xe8eff8);
    } else {
      gMat.color.setHex(0xffffff);
    }

    const hillHex = biome === 'lunar' ? 0x5c547d : biome === 'highway' ? 0xd2e0f0 : 0xdce7f5;
    this.horizonGroup.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mat = (child as THREE.Mesh).material;
        if (mat instanceof THREE.MeshStandardMaterial) {
          mat.color.setHex(hillHex);
        }
      }
    });
  }

  private clearBeamRings(): void {
    for (const r of this.beamRings) {
      this.scene.remove(r.mesh);
      r.mesh.geometry.dispose();
      (r.mesh.material as THREE.Material).dispose();
    }
    this.beamRings = [];
  }

  private addEarnedCoins(amount: number): void {
    if (amount <= 0) return;
    this.coins += amount;
    this.stageCoinsEarned += amount;
    this.bankedCoins += amount;
    try {
      window.localStorage.setItem(BANK_COINS_STORAGE_KEY, String(this.bankedCoins));
    } catch {
      // ignore
    }
  }

  private disposeGroupResources(group: THREE.Object3D): void {
    group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.geometry?.dispose();
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((m) => m.dispose());
        } else {
          mesh.material?.dispose();
        }
      }
    });
  }

  private createEmptyRescueStage(): StageDef {
    return {
      id: 200,
      name: 'Ruta de Rescate Infinita',
      subtitle: 'Despeja autos varados y cabañas aisladas antes de que acabe el tiempo',
      biome: 'alpine',
      difficulty: 'dificil',
      difficultyLabel: 'Rescate Infinito',
      targetPercent: 100,
      maxDestructionPercent: 100,
      daylightDuration: 72,
      gridSize: 32,
      cellSize: CELL_SIZE,
      spawnX: 0,
      spawnZ: 0,
      spawnYaw: Math.PI,
      roadTiles: new Set<string>(),
      snowCells: [],
      obstacles: [],
      icePatches: [],
      pickups: [],
    };
  }

  private initRescueRoadScene(): void {
    while (this.worldGroup.children.length > 0) {
      const child = this.worldGroup.children[0];
      this.worldGroup.remove(child);
    }
    if (this.snowInstanced) {
      this.snowInstanced.geometry.dispose();
      (this.snowInstanced.material as THREE.Material).dispose();
      this.snowInstanced = null;
    }
    if (this.roadInstanced) {
      this.roadInstanced.geometry.dispose();
      (this.roadInstanced.material as THREE.Material).dispose();
      this.roadInstanced = null;
    }
    if (this.curbInstanced) {
      this.curbInstanced.geometry.dispose();
      (this.curbInstanced.material as THREE.Material).dispose();
      this.curbInstanced = null;
    }

    this.pickupMeshes.clear();
    this.obstacleMeshes.clear();
    this.iceMeshes.clear();
    this.nightEmissiveMats = [];
    this.nightHaloMats = [];
    this.fallingProps = [];
    this.clearBeamRings();
    this.applyBiomeSurfacePalette('alpine');
    this.rescueChunks.clear();
    this.rescueMissions = [];
    this.rescueRoadTiles = [];
    this.nextRescueCellId = 0;
    this.outcome = 'none';
    this.defeatReason = 'none';
    this.vehicleHealth = 100;
    this.stuckPercent = 0;
    this.isBoggedDown = false;
    this.onBlackIce = false;
    this.lastOnBlackIce = false;
    this.ufoBeamCharge = 1.0;
    this.rescuesCompleted = 0;
    this.distanceMeters = 0;
    this.totalBlocksCleared = 0;
    this.bogWarningTimer = 0;

    // Pre-allocated InstancedMesh pools for seamless chunk streaming
    const curbGeo = new THREE.BoxGeometry(CELL_SIZE * 1.18, 0.04, CELL_SIZE * 1.18);
    const curbMat = new THREE.MeshStandardMaterial({
      color: 0x5c677d,
      roughness: 0.88,
      metalness: 0.04,
    });
    this.curbInstanced = new THREE.InstancedMesh(curbGeo, curbMat, RESCUE_POOL_SIZE);
    this.curbInstanced.receiveShadow = true;
    this.curbInstanced.frustumCulled = false;
    this.curbInstanced.count = 0;
    this.worldGroup.add(this.curbInstanced);

    const roadGeo = new THREE.BoxGeometry(CELL_SIZE * 1.02, 0.07, CELL_SIZE * 1.02);
    const roadMat = new THREE.MeshStandardMaterial({
      map: this.textures.roadAlbedo,
      bumpMap: this.isMobilePerfTier ? undefined : this.textures.roadBump,
      bumpScale: 0.04,
      color: 0xffffff,
      roughness: 0.72,
      metalness: 0.05,
    });
    this.roadInstanced = new THREE.InstancedMesh(roadGeo, roadMat, RESCUE_POOL_SIZE);
    this.roadInstanced.receiveShadow = true;
    this.roadInstanced.frustumCulled = false;
    this.roadInstanced.count = 0;
    this.worldGroup.add(this.roadInstanced);

    const snowGeo = createPillowSnowGeometry(CELL_SIZE, this.isMobilePerfTier ? 1 : 2);
    const snowMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.58,
      metalness: 0.02,
    });
    this.snowInstanced = new THREE.InstancedMesh(snowGeo, snowMat, RESCUE_POOL_SIZE);
    this.snowInstanced.castShadow = !this.isSoftwareGl && !this.isMobilePerfTier;
    this.snowInstanced.receiveShadow = !this.isMobilePerfTier;
    this.snowInstanced.frustumCulled = false;
    this.snowInstanced.count = 0;
    this.worldGroup.add(this.snowInstanced);

    this.truckX = 0;
    this.truckZ = 0;
    this.truckYaw = Math.PI;
    this.truckSpeed = 0;
    this.truckLateralSpeed = 0;
    this.truckSteerAngle = 0;
    this.truckYawRate = 0;
    this.lastPlowCount = 0;
    this.boostCharge = 1.0;
    this.isBoosting = false;
    this.stageCoinsEarned = 0;
    this.cabinHitCooldown = 0;
    this.carHitCooldown = 0;
    this.blackIceHitCooldown = 0;
    this.snowmobilePlowTimer = 0;
    this.vehicleRideY = 0;
    this.groundPlane.position.set(0, 0, 0);
    this.horizonGroup.position.set(0, 0, 0);
    const centerHill = this.horizonGroup.getObjectByName('horizon-center-hill');
    if (centerHill) centerHill.visible = false;
    this.rescueBeacon.visible = false;
    this.truckRig.root.position.set(this.truckX, 0, this.truckZ);
    this.truckRig.root.rotation.y = this.truckYaw;
    this.truckRig.applyUpgrades(this.upgrades);

    this.ensureRescueChunksAroundPlayer();
    this.lastWeatherKind = 'clear';
    this.applyDaylightCycle(0);
  }

  private ensureRescueChunksAroundPlayer(): void {
    const playerChunk = Math.max(0, Math.floor(-this.truckZ / RESCUE_CHUNK_LENGTH));
    const minChunk = Math.max(0, playerChunk - 1);
    const maxChunk = playerChunk + 3;
    let changed = false;

    for (const [cIdx, chunk] of Array.from(this.rescueChunks.entries())) {
      if (cIdx < minChunk) {
        for (const obs of chunk.obstacles) {
          const mesh = this.obstacleMeshes.get(obs.id);
          if (mesh) {
            this.worldGroup.remove(mesh);
            this.disposeGroupResources(mesh);
            this.obstacleMeshes.delete(obs.id);
          }
        }
        for (const p of chunk.pickups) {
          const mesh = this.pickupMeshes.get(p.id);
          if (mesh) {
            this.worldGroup.remove(mesh);
            this.disposeGroupResources(mesh);
            this.pickupMeshes.delete(p.id);
          }
        }
        for (const ice of chunk.icePatches) {
          const mesh = this.iceMeshes.get(ice.id);
          if (mesh) {
            this.worldGroup.remove(mesh);
            this.disposeGroupResources(mesh);
            this.iceMeshes.delete(ice.id);
          }
        }
        this.rescueChunks.delete(cIdx);
        changed = true;
      }
    }

    for (let c = minChunk; c <= maxChunk; c++) {
      if (this.rescueChunks.has(c)) continue;
      const chunk = generateRescueChunk(c, this.nextRescueCellId);
      this.nextRescueCellId += chunk.snowCells.length;
      this.rescueChunks.set(c, chunk);

      for (const obs of chunk.obstacles) {
        const mesh = this.buildObstacleMesh(obs, 'alpine');
        this.worldGroup.add(mesh);
        this.obstacleMeshes.set(obs.id, mesh);
      }
      for (const ice of chunk.icePatches) {
        const mesh = createBlackIceMesh(ice.radius);
        mesh.position.set(ice.x, 0, ice.z);
        this.worldGroup.add(mesh);
        this.iceMeshes.set(ice.id, mesh);
      }
      for (const p of chunk.pickups) {
        const mesh = createPickupMesh(p.kind);
        mesh.position.set(p.x, 0.06, p.z);
        this.worldGroup.add(mesh);
        this.pickupMeshes.set(p.id, mesh);
      }
      if (chunk.rescueMission) {
        this.rescueMissions.push(chunk.rescueMission);
      }
      changed = true;
    }

    if (!changed) return;

    // Prune completed/old missions beyond active chunk window
    this.rescueMissions = this.rescueMissions.filter(
      (m) => m.chunkIndex >= minChunk && !m.completed && !m.failed,
    );

    const sortedChunks = Array.from(this.rescueChunks.values()).sort(
      (a, b) => a.chunkIndex - b.chunkIndex,
    );

    const nextRoadTiles: Array<{ x: number; z: number; chunkIndex: number }> = [];
    const nextSnowCells = [];
    const nextObstacles = [];
    const nextIcePatches: IcePatchDef[] = [];
    const nextPickups = [];

    for (const chunk of sortedChunks) {
      for (const rt of chunk.roadTiles) {
        nextRoadTiles.push({ x: rt.x, z: rt.z, chunkIndex: chunk.chunkIndex });
      }
      for (const cell of chunk.snowCells) {
        cell.index = nextSnowCells.length;
        nextSnowCells.push(cell);
      }
      for (const obs of chunk.obstacles) {
        nextObstacles.push(obs);
      }
      for (const ice of chunk.icePatches) {
        nextIcePatches.push(ice);
      }
      for (const p of chunk.pickups) {
        nextPickups.push(p);
      }
    }

    this.rescueRoadTiles = nextRoadTiles;
    this.stage.snowCells = nextSnowCells;
    this.stage.obstacles = nextObstacles;
    this.stage.icePatches = nextIcePatches;
    this.stage.pickups = nextPickups;
    this.syncRescueInstances();
  }

  private syncRescueInstances(): void {
    if (!this.roadInstanced || !this.curbInstanced || !this.snowInstanced) return;

    const roadCount = Math.min(RESCUE_POOL_SIZE, this.rescueRoadTiles.length);
    this.curbInstanced.count = roadCount;
    this.roadInstanced.count = roadCount;

    for (let i = 0; i < roadCount; i++) {
      const tile = this.rescueRoadTiles[i];
      _dummy.position.set(tile.x, 0.02, tile.z);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      this.curbInstanced.setMatrixAt(i, _dummy.matrix);

      _dummy.position.set(tile.x, 0.035, tile.z);
      _dummy.updateMatrix();
      this.roadInstanced.setMatrixAt(i, _dummy.matrix);
    }
    this.curbInstanced.instanceMatrix.needsUpdate = true;
    this.roadInstanced.instanceMatrix.needsUpdate = true;

    const snowCount = Math.min(RESCUE_POOL_SIZE, this.stage.snowCells.length);
    this.snowInstanced.count = snowCount;
    for (let i = 0; i < snowCount; i++) {
      const cell = this.stage.snowCells[i];
      if (cell.cleared) {
        _dummy.position.set(cell.x, -5, cell.z);
        _dummy.scale.setScalar(0.001);
      } else {
        _dummy.position.set(cell.x, 0.07, cell.z);
        _dummy.rotation.set(0, ((cell.gx * 7 + cell.gz * 13) % 4) * (Math.PI / 2), 0);
        _dummy.scale.set(1, cell.visualHeight, 1);
      }
      _dummy.updateMatrix();
      this.snowInstanced.setMatrixAt(i, _dummy.matrix);

      if (cell.rescueId) {
        _color.setHex(0xffe999);
      } else if (cell.initialDepth === 3) {
        _color.setHex(0xbcd8f5);
      } else if (cell.initialDepth === 2) {
        _color.setHex(0xdbeafa);
      } else {
        _color.setHex(0xf6faff);
      }
      this.snowInstanced.setColorAt(i, _color);
    }
    this.snowInstanced.instanceMatrix.needsUpdate = true;
    if (this.snowInstanced.instanceColor) {
      this.snowInstanced.instanceColor.needsUpdate = true;
    }
  }

  private positionCameraImmediate(): void {
    const orbitRadius = 33;
    const horiz = Math.cos(this.cameraPitch) * orbitRadius;
    const height = Math.sin(this.cameraPitch) * orbitRadius;
    _currentLookAt.set(this.truckX, 0.7, this.truckZ);
    this.camera.position.set(
      _currentLookAt.x + Math.sin(this.cameraAngle) * horiz,
      height,
      _currentLookAt.z + Math.cos(this.cameraAngle) * horiz,
    );
    this.camera.lookAt(_currentLookAt);
    this.audio.updateSpatialListener(
      computeSpatialListenerFromCamera(
        this.camera.position.x,
        this.camera.position.y,
        this.camera.position.z,
        _currentLookAt.x,
        _currentLookAt.y,
        _currentLookAt.z,
      ),
    );
  }

  public startGame(): void {
    this.audio.unlock();
    this.phase = 'playing';
    document.body.dataset.state = 'playing';
    this.input.held.clear();
    this.input.boostHeld = false;
    this.renderer.domElement.focus();
    this.emitHud();
  }

  public togglePause(): void {
    if (this.phase === 'playing') {
      this.phase = 'paused';
      document.body.dataset.state = 'paused';
      this.audio.silenceLoops();
      this.clearHeldInputs();
      this.emitHud();
    } else if (this.phase === 'paused') {
      this.phase = 'playing';
      document.body.dataset.state = 'playing';
      this.renderer.domElement.focus();
      this.emitHud();
    }
  }

  public startMode(mode: GameMode, stageIndex = 0): void {
    this.audio.unlock();
    this.gameMode = mode;
    this.upgrades = createInitialUpgrades();
    this.coins = 0;
    this.stageCoinsEarned = 0;
    this.score = 0;
    this.elapsedSeconds = 0;
    this.lastLightPhase = 'morning';
    this.lastWeatherKind = 'clear';

    if (mode === 'endless') {
      this.stage = buildEndlessStage();
      this.loadStageScene(this.stage);
      this.lastEventBanner = '¡Tormenta Infinita! Evita choques y no te atasques';
    } else if (mode === 'rescue') {
      this.stage = this.createEmptyRescueStage();
      this.initRescueRoadScene();
      this.lastEventBanner = '¡Ruta de Rescate! Despeja autos varados y cabañas';
    } else {
      this.stageIndex = ((stageIndex % STAGE_METADATA.length) + STAGE_METADATA.length) % STAGE_METADATA.length;
      this.stage = buildStage(this.stageIndex);
      this.loadStageScene(this.stage);
      this.lastEventBanner = `${this.stage.name} (${this.stage.difficultyLabel})`;
    }

    this.combo = createInitialCombo(computeStats(this.upgrades, this.selectedVehicle).comboDuration);
    this.bannerTimer = 2.6;
    this.phase = 'playing';
    document.body.dataset.state = 'playing';
    this.clearHeldInputs();
    this.positionCameraImmediate();
    this.renderer.domElement.focus();
    this.renderer.render(this.scene, this.camera);
    this.emitHud();
  }

  public restartStage(resetAllProgress = false): void {
    this.audio.unlock();
    if (this.gameMode !== 'campaign') {
      this.startMode(this.gameMode, 0);
      return;
    }
    if (resetAllProgress) {
      this.stageIndex = 0;
      this.upgrades = createInitialUpgrades();
      this.coins = 0;
      this.score = 0;
    }
    this.stage = buildStage(this.stageIndex);
    this.elapsedSeconds = 0;
    this.lastLightPhase = 'morning';
    this.lastWeatherKind = 'clear';
    this.loadStageScene(this.stage);
    this.combo = createInitialCombo(computeStats(this.upgrades, this.selectedVehicle).comboDuration);
    this.lastEventBanner = null;
    this.bannerTimer = 0;
    this.phase = 'playing';
    document.body.dataset.state = 'playing';
    this.clearHeldInputs();
    this.positionCameraImmediate();
    this.renderer.render(this.scene, this.camera);
    this.emitHud();
  }

  public nextStage(): void {
    this.audio.unlock();
    this.gameMode = 'campaign';
    this.stageIndex = (this.stageIndex + 1) % STAGE_METADATA.length;
    this.stage = buildStage(this.stageIndex);
    this.elapsedSeconds = 0;
    this.lastLightPhase = 'morning';
    this.lastWeatherKind = 'clear';
    this.loadStageScene(this.stage);
    this.combo = createInitialCombo(computeStats(this.upgrades, this.selectedVehicle).comboDuration);
    this.lastEventBanner = `${this.stage.name}!`;
    this.bannerTimer = 2.4;
    this.phase = 'playing';
    document.body.dataset.state = 'playing';
    this.clearHeldInputs();
    this.positionCameraImmediate();
    this.renderer.render(this.scene, this.camera);
    this.emitHud();
  }

  public returnToTitle(): void {
    if (this.gameMode !== 'campaign') {
      this.gameMode = 'campaign';
      this.stage = buildStage(this.stageIndex);
      this.loadStageScene(this.stage);
    }
    this.rescueBeacon.visible = false;
    this.phase = 'title';
    document.body.dataset.state = 'title';
    this.lastWeatherKind = 'clear';
    this.applyDaylightCycle(0);
    this.audio.silenceLoops();
    this.clearHeldInputs();
    this.renderer.render(this.scene, this.camera);
    this.emitHud();
  }

  public buyUpgrade(key: UpgradeKey): boolean {
    this.audio.unlock();
    if (!canAffordUpgrade(key, this.upgrades, this.coins)) return false;
    const cost = getUpgradeCost(key, this.upgrades[key]);
    this.coins -= cost;
    this.upgrades = {
      ...this.upgrades,
      [key]: this.upgrades[key] + 1,
    };
    this.truckRig.applyUpgrades(this.upgrades);
    this.audio.playUpgrade();
    this.trauma = Math.min(1, this.trauma + 0.25);
    this.spawnBurst(this.truckX, 1.1, this.truckZ, 18, 1);
    const def = UPGRADE_DEFS.find((u) => u.key === key);
    this.lastEventBanner = `¡${def ? def.name : key} Nivel ${this.upgrades[key]}!`;
    this.bannerTimer = 2.0;
    this.emitHud();
    return true;
  }

  public selectStage(stageIndex: number): void {
    this.startMode('campaign', stageIndex);
  }

  public getStageCatalog(): StageSummaryItem[] {
    return getStageCatalog(this.stageRecords);
  }

  public getVehicle(): VehicleId {
    return this.selectedVehicle;
  }

  public unlockVehicle(id: VehicleId): boolean {
    this.audio.unlock();
    if (this.unlockedVehicles.has(id)) {
      this.setVehicle(id);
      return true;
    }
    const def = getVehicleDef(id);
    if (this.bankedCoins < def.unlockCost) return false;
    this.bankedCoins -= def.unlockCost;
    this.unlockedVehicles.add(id);
    try {
      window.localStorage.setItem(BANK_COINS_STORAGE_KEY, String(this.bankedCoins));
      window.localStorage.setItem(
        UNLOCKED_VEHICLES_STORAGE_KEY,
        JSON.stringify(Array.from(this.unlockedVehicles)),
      );
    } catch {
      // ignore
    }
    this.audio.playUpgrade();
    this.setVehicle(id);
    this.lastEventBanner = `¡${def.name} desbloqueado!`;
    this.bannerTimer = 2.4;
    this.emitHud();
    return true;
  }

  public setVehicle(id: VehicleId): void {
    if (!this.unlockedVehicles.has(id)) {
      this.emitHud();
      return;
    }
    try {
      window.localStorage.setItem(VEHICLE_STORAGE_KEY, id);
    } catch {
      // ignore
    }

    if (this.selectedVehicle === id) {
      this.emitHud();
      return;
    }

    this.selectedVehicle = id;
    this.scene.remove(this.truckRig.root);
    this.truckRig.root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.geometry?.dispose();
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((m) => m.dispose());
        } else {
          mesh.material?.dispose();
        }
      }
    });

    this.truckRig = this.createVehicleRig(id);
    this.truckRig.root.position.set(this.truckX, 0, this.truckZ);
    this.truckRig.root.rotation.y = this.truckYaw;
    this.truckRig.applyUpgrades(this.upgrades);
    this.scene.add(this.truckRig.root);
    this.applyDaylightCycle(this.elapsedSeconds);
    this.renderer.render(this.scene, this.camera);
    this.emitHud();
  }

  public triggerUfoBeam(): boolean {
    if (
      this.phase !== 'playing' ||
      this.selectedVehicle !== 'ufo' ||
      this.ufoBeamCharge < 0.99
    ) {
      return false;
    }
    this.audio.unlock();
    this.ufoBeamCharge = 0;
    const stats = computeStats(this.upgrades, 'ufo');
    const beamRadius = 4.0 + this.upgrades.heater * 0.25;
    const res = applyUfoBeamPulse(
      this.stage.snowCells,
      this.stage.pickups,
      this.truckX,
      this.truckZ,
      beamRadius,
      stats,
      this.combo.multiplier,
    );

    this.audio.playUfoPulse();
    this.trauma = Math.min(1, this.trauma + 0.34);

    // Expanding glowing cyan ring on ground
    const ringMesh = new THREE.Mesh(
      new THREE.RingGeometry(0.45, 0.85, 36).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.92,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    ringMesh.position.set(this.truckX, 0.22, this.truckZ);
    this.scene.add(ringMesh);
    this.beamRings.push({ mesh: ringMesh, life: 0, maxLife: 0.48 });
    this.spawnBurst(this.truckX, 0.8, this.truckZ, 26, 1);

    for (const pk of res.collectedPickups) {
      const m = this.pickupMeshes.get(pk.id);
      if (m) m.visible = false;
    }

    if (res.clearedCells.length > 0 || res.collectedPickups.length > 0) {
      this.totalBlocksCleared += res.clearedCells.length;
      this.addEarnedCoins(res.coinsEarned);
      this.score += res.scoreEarned;
      this.boostCharge = Math.min(1, this.boostCharge + res.boostBonus);
      if (this.gameMode === 'campaign' && this.score > this.bestScore) {
        this.bestScore = this.score;
        try {
          window.localStorage.setItem('timberline_plow_best', String(this.bestScore));
        } catch {
          // ignore
        }
      } else if (this.gameMode !== 'campaign') {
        this.saveInfiniteRecords();
      }
      if (res.clearedCells.length > 0) {
        const comboStep = stepCombo(this.combo, 0, res.clearedCells.length, stats.comboDuration);
        this.combo = comboStep.combo;
      }
      this.lastEventBanner = `¡Rayo Abductor! ${res.clearedCells.length} bloques · +${res.coinsEarned} monedas`;
      this.bannerTimer = 2.2;
    } else {
      this.lastEventBanner = '¡Pulso Abductor disparado!';
      this.bannerTimer = 1.4;
    }

    if (this.gameMode === 'campaign') {
      const progress = getStageProgress(this.stage.snowCells);
      if (progress.clearedPercent >= this.stage.targetPercent) {
        this.phase = 'gameover';
        this.outcome = 'victory';
        this.defeatReason = 'none';
        this.saveStageRecord(true);
        document.body.dataset.state = 'gameover';
        this.audio.silenceLoops();
        this.audio.playVictory();
        this.clearHeldInputs();
      }
    }

    this.emitHud();
    return true;
  }

  public cycleCameraPreset(): void {
    this.cameraPreset = (this.cameraPreset + 1) % 4;
    this.targetCameraAngle += Math.PI * 0.5;
    this.emitHud();
  }

  public rotateCamera(deltaRad: number): void {
    this.targetCameraAngle += deltaRad;
    this.emitHud();
  }

  public toggleOverheadView(): void {
    this.targetCameraPitch = this.targetCameraPitch > 0.9 ? DEFAULT_CAMERA_PITCH : 1.12;
    this.lastEventBanner =
      this.targetCameraPitch > 0.9 ? 'Vista Aérea Panorámica' : 'Vista Isométrica';
    this.bannerTimer = 1.4;
    this.emitHud();
  }

  public toggleMute(): boolean {
    this.audio.unlock();
    const muted = this.audio.toggleMute();
    this.emitHud();
    return muted;
  }

  public honkHorn(): void {
    this.audio.unlock();
    this.audio.playHorn();
    this.spawnBurst(this.truckX, 2.0, this.truckZ, 6, 1);
  }

  public setKeyHeld(code: string, isDown: boolean): void {
    if (isDown) {
      this.input.held.add(code);
      if (code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight') {
        this.input.boostHeld = true;
      }
    } else {
      this.input.held.delete(code);
      if (code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight') {
        this.input.boostHeld = false;
      }
    }
  }

  public setTouchControl(control: 'up' | 'down' | 'left' | 'right' | 'boost', isDown: boolean): void {
    const map: Record<string, string> = {
      up: 'KeyW',
      down: 'KeyS',
      left: 'KeyA',
      right: 'KeyD',
      boost: 'Space',
    };
    this.setKeyHeld(map[control], isDown);
  }

  public setAnalogControl(throttle: number, steerInput: number): void {
    const clampedT = Math.max(-1, Math.min(1, throttle));
    const clampedS = Math.max(-1, Math.min(1, steerInput));
    this.input.analogActive = Math.abs(clampedT) > 0.001 || Math.abs(clampedS) > 0.001;
    this.input.analogThrottle = clampedT;
    this.input.analogSteer = clampedS;
  }

  public clearHeldInputs(): void {
    this.input.held.clear();
    this.input.boostHeld = false;
    this.input.analogActive = false;
    this.input.analogThrottle = 0;
    this.input.analogSteer = 0;
  }

  private spawnBurst(x: number, y: number, z: number, count: number, kind: number): void {
    const effectiveCount = this.isMobilePerfTier ? Math.max(1, Math.ceil(count * 0.55)) : count;
    for (let i = 0; i < effectiveCount; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % PARTICLE_POOL_SIZE;

      const angle = Math.random() * Math.PI * 2;
      const speed = kind === 1 ? 2.5 + Math.random() * 4.5 : 1.8 + Math.random() * 4.0;
      p.active = true;
      p.x = x + (Math.random() - 0.5) * 0.9;
      p.y = y + Math.random() * 0.4;
      p.z = z + (Math.random() - 0.5) * 0.9;
      p.vx = Math.cos(angle) * speed;
      p.vy = (kind === 1 ? 3.5 : 2.6) + Math.random() * 3.4;
      p.vz = Math.sin(angle) * speed;
      p.rotX = Math.random() * Math.PI;
      p.rotY = Math.random() * Math.PI;
      p.scale = kind === 1 ? 0.65 + Math.random() * 0.6 : 0.75 + Math.random() * 0.95;
      p.life = 0;
      p.maxLife = 0.42 + Math.random() * 0.35;
      p.kind = kind;
    }
  }

  private handleResize(resizeRenderer = true): void {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);
    const aspect = width / height;
    const effectiveFrustum =
      aspect < 1
        ? this.frustumSize / Math.max(0.56, Math.pow(aspect, 0.58))
        : this.frustumSize;
    this.camera.left = (-effectiveFrustum * aspect) / 2;
    this.camera.right = (effectiveFrustum * aspect) / 2;
    this.camera.top = effectiveFrustum / 2;
    this.camera.bottom = -effectiveFrustum / 2;
    this.camera.updateProjectionMatrix();
    if (resizeRenderer) {
      this.renderer.setSize(width, height);
      this.renderer.render(this.scene, this.camera);
    }
  }

  private scheduleNextTick(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.isTimeoutFrame = false;
      this.frameId = window.requestAnimationFrame(() => this.tick());
    }
  }

  private afterDraw(cb: () => void): void {
    this.isTimeoutFrame = true;
    this.frameId = window.setTimeout(() => {
      if (this.disposed) return;
      this.isTimeoutFrame = false;
      this.frameId = window.requestAnimationFrame(() => cb());
    }, 180);
  }

  private tick(): void {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    this.updateAmbientSnow(dt, now * 0.001);
    this.updateParticles(dt);
    this.updateBeamRings(dt);

    if (this.phase === 'title') {
      this.titleOrbitAngle += dt * 0.16;
      const orbitDist = 27;
      _targetLookAt.set(0, 1.0, 0);
      _targetCamPos.set(
        Math.sin(this.titleOrbitAngle) * orbitDist,
        19,
        Math.cos(this.titleOrbitAngle) * orbitDist,
      );
      this.camera.position.lerp(_targetCamPos, 1 - Math.exp(-4 * dt));
      this.camera.lookAt(_targetLookAt);
      this.truckRig.updateVisuals(dt, 0, 0, 0, 0, false, false, false);
      this.animatePickups(now * 0.001);
    } else if (this.phase === 'playing') {
      this.stepSimulation(dt, now * 0.001);
    } else {
      // Paused or Gameover: freeze simulation, keep subtle pickup idle or camera static
      this.audio.silenceLoops();
    }

    this.renderer.render(this.scene, this.camera);
    this.scheduleNextTick();
  }

  private stepSimulation(dt: number, elapsed: number): void {
    // Real-time decay of trauma & banner even during hitstop
    this.trauma = Math.max(0, this.trauma - dt * 1.9);
    if (this.bannerTimer > 0) {
      this.bannerTimer = Math.max(0, this.bannerTimer - dt);
      if (this.bannerTimer === 0) {
        this.lastEventBanner = null;
      }
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      this.updateCamera(dt);
      return;
    }

    this.elapsedSeconds += dt;
    this.cabinHitCooldown = Math.max(0, this.cabinHitCooldown - dt);
    this.carHitCooldown = Math.max(0, this.carHitCooldown - dt);
    this.blackIceHitCooldown = Math.max(0, this.blackIceHitCooldown - dt);
    if (this.selectedVehicle === 'ufo') {
      this.ufoBeamCharge = Math.min(1, this.ufoBeamCharge + dt * 0.1);
    }
    this.applyDaylightCycle(this.elapsedSeconds);
    const stats = computeStats(this.upgrades, this.selectedVehicle);

    // Steering & Throttle Inputs
    const fwdPressed =
      this.input.held.has('KeyW') || this.input.held.has('ArrowUp');
    const backPressed =
      this.input.held.has('KeyS') || this.input.held.has('ArrowDown');
    const leftPressed =
      this.input.held.has('KeyA') || this.input.held.has('ArrowLeft');
    const rightPressed =
      this.input.held.has('KeyD') || this.input.held.has('ArrowRight');

    const keyThrottle = (fwdPressed ? 1 : 0) - (backPressed ? 1 : 0);
    const keySteer = (leftPressed ? 1 : 0) - (rightPressed ? 1 : 0);

    const throttle =
      Math.abs(keyThrottle) > 0.01
        ? keyThrottle
        : this.input.analogActive
        ? this.input.analogThrottle
        : 0;
    const steerInput =
      Math.abs(keySteer) > 0.01
        ? keySteer
        : this.input.analogActive
        ? this.input.analogSteer
        : 0;

    // Boost fuel management
    const wantsBoost = this.input.boostHeld && throttle > 0 && this.boostCharge > 0.08;
    if (wantsBoost) {
      this.isBoosting = true;
      this.boostCharge = Math.max(0, this.boostCharge - dt * 0.38);
    } else {
      this.isBoosting = false;
      this.boostCharge = Math.min(1, this.boostCharge + dt * 0.22);
    }

    // Black Ice detection & effective tire grip (Crawler is immune!)
    this.onBlackIce = isOnBlackIce(this.truckX, this.truckZ, this.stage.icePatches);
    const vehicleDef = getVehicleDef(this.selectedVehicle);
    if (this.onBlackIce && !this.lastOnBlackIce && !vehicleDef.iceImmune && this.bannerTimer <= 0.5) {
      this.lastEventBanner = '¡Bloques de Hielo Negro! Cuesta romperlos y dañan el chasis';
      this.bannerTimer = 2.0;
    }
    this.lastOnBlackIce = this.onBlackIce;
    const effectiveGrip = computeEffectiveGrip(
      this.currentWeather.gripMultiplier,
      this.onBlackIce,
      this.selectedVehicle,
    );

    // Vehicle Physics: Realistic Ackermann steering or 360° pivot hover for UFO
    const physInput = {
      throttle,
      steerInput,
      isBoosting: this.isBoosting,
      isPlowingSnow: this.lastPlowCount > 0,
      weatherGripMultiplier: effectiveGrip,
      weatherAccelMultiplier: this.currentWeather.accelMultiplier,
      dt,
      stats,
    };
    const physState = {
      x: this.truckX,
      z: this.truckZ,
      yaw: this.truckYaw,
      speed: this.truckSpeed,
      lateralSpeed: this.truckLateralSpeed,
      steerAngle: this.truckSteerAngle,
    };
    const phys =
      this.selectedVehicle === 'ufo'
        ? stepUfoPhysics(physState, physInput)
        : stepVehiclePhysics(physState, physInput);

    this.truckSpeed = phys.speed;
    this.truckLateralSpeed = phys.lateralSpeed;
    this.truckSteerAngle = phys.steerAngle;
    this.truckYaw = phys.yaw;
    this.truckYawRate = phys.yawRate;

    if (this.selectedVehicle !== 'ufo' && this.isBoggedDown && !this.isBoosting && this.stuckPercent > 10) {
      const dragRate =
        this.selectedVehicle === 'snowmobile'
          ? 4.6
          : this.selectedVehicle === 'crawler'
          ? 1.5
          : 2.6;
      this.truckSpeed *= Math.exp(-dragRate * dt);
    } else if (
      this.selectedVehicle === 'snowmobile' &&
      this.stuckPercent > 28 &&
      throttle > 0.1 &&
      !this.isBoosting
    ) {
      this.truckSpeed *= Math.exp(-1.5 * dt);
    }

    const fwdX = Math.sin(this.truckYaw);
    const fwdZ = Math.cos(this.truckYaw);

    const isRescueMode = this.gameMode === 'rescue';
    const worldLimit = isRescueMode ? 999999 : HALF_WORLD - 1.6;
    const impactSpeed = Math.hypot(this.truckSpeed, this.truckLateralSpeed);
    const resolved = resolveObstacleCollisions(
      phys.x,
      phys.z,
      1.12,
      this.stage.obstacles,
      worldLimit,
    );

    if (isRescueMode) {
      const roadHalf = RESCUE_ROAD_HALF_WIDTH - 1.2;
      const clampedX = Math.max(-roadHalf, Math.min(roadHalf, resolved.x));
      if (clampedX !== resolved.x) {
        resolved.x = clampedX;
        resolved.hitHard = true;
      }
      const playerChunk = Math.max(0, Math.floor(-this.truckZ / RESCUE_CHUNK_LENGTH));
      const minChunk = Math.max(0, playerChunk - 1);
      const maxRearZ = -minChunk * RESCUE_CHUNK_LENGTH + 5.8;
      if (resolved.z > maxRearZ) {
        resolved.z = maxRearZ;
        resolved.hitHard = true;
      }
    }

    if (resolved.hitCabin && this.cabinHitCooldown <= 0 && Math.abs(this.truckSpeed) > 1.4) {
      const cabin = resolved.hitCabin;
      this.cabinHitCooldown = 0.68;
      this.truckSpeed *= -0.35;
      this.truckLateralSpeed *= 0.2;

      const cabinHit = damageCabinObstacle(cabin, impactSpeed, this.score, this.combo);
      this.score = cabinHit.score;
      this.combo = cabinHit.combo;

      let damageMsg = '';
      if (this.gameMode !== 'campaign') {
        const dmg = computeCollisionVehicleDamage('cabin', impactSpeed);
        this.vehicleHealth = Math.max(0, this.vehicleHealth - dmg);
        damageMsg = ` · -${dmg}% integ.`;
      }

      if (cabinHit.destroyed) {
        this.hitstopTimer = 0.065;
        this.trauma = Math.min(1, this.trauma + 0.62);
        this.audio.playCrash();
        this.audio.playPropImpact(
          'cabin',
          { x: cabin.x, y: 1.4, z: cabin.z },
          Math.max(impactSpeed, 9.5),
        );
        const mesh = this.obstacleMeshes.get(cabin.id);
        if (mesh) {
          this.fallingProps.push({
            mesh,
            vx: fwdX * 3.2 + (Math.random() - 0.5) * 2.2,
            vy: 3.4,
            vz: fwdZ * 3.2 + (Math.random() - 0.5) * 2.2,
            spinX: (Math.random() - 0.5) * 5.2,
            spinZ: (Math.random() - 0.5) * 5.2,
            life: 0,
          });
        }
        this.spawnBurst(cabin.x, 1.4, cabin.z, 32, 2);
        this.spawnBurst(cabin.x, 2.0, cabin.z, 16, 1);
        this.lastEventBanner = `¡Cabaña destruida! -${cabinHit.pointsLost} pts${damageMsg}`;
        this.bannerTimer = 2.8;

        if (this.gameMode === 'campaign') {
          const destCheck = getDestructionProgress(this.stage.obstacles);
          if (destCheck.destructionPercent >= this.stage.maxDestructionPercent) {
            this.truckX = resolved.x;
            this.truckZ = resolved.z;
            this.truckRig.root.position.set(this.truckX, 0, this.truckZ);
            this.phase = 'gameover';
            this.outcome = 'defeat';
            this.defeatReason = 'destruction';
            this.saveStageRecord(false);
            document.body.dataset.state = 'gameover';
            this.audio.silenceLoops();
            this.audio.playDefeat();
            this.clearHeldInputs();
            this.emitHud();
            return;
          }
        }
      } else {
        this.trauma = Math.min(1, this.trauma + 0.38);
        this.audio.playPropImpact(
          'cabin',
          { x: cabin.x, y: 1.2, z: cabin.z },
          impactSpeed,
        );
        this.applyCabinDamageVisual(cabin.id, cabinHit.hpPercent / 100);
        this.spawnBurst(cabin.x, 1.35, cabin.z, 14, 2);
        this.lastEventBanner = cabinHit.isHighSpeed
          ? `¡Fuerte choque con cabaña (${cabinHit.hpPercent}% vida)! -${cabinHit.pointsLost} pts${damageMsg}`
          : `¡Cabaña dañada (${cabinHit.hpPercent}% vida)! -${cabinHit.pointsLost} pts${damageMsg}`;
        this.bannerTimer = 2.5;
      }

      if (this.gameMode !== 'campaign' && this.vehicleHealth <= 0) {
        this.truckX = resolved.x;
        this.truckZ = resolved.z;
        this.truckRig.root.position.set(this.truckX, 0, this.truckZ);
        this.triggerInfiniteDefeat('wrecked');
        return;
      }
      this.emitHud();
    } else if (resolved.hitCar && this.carHitCooldown <= 0 && impactSpeed > 1.2) {
      this.carHitCooldown = 1.0;
      this.truckSpeed *= -0.32;
      this.truckLateralSpeed *= 0.2;
      this.trauma = Math.min(1, this.trauma + 0.42);
      this.audio.playPropImpact(
        'car',
        { x: resolved.hitCar.x, y: 0.9, z: resolved.hitCar.z },
        impactSpeed,
      );
      const pen = applyCarCollisionPenalty(this.score, this.combo, impactSpeed);
      this.score = pen.score;
      this.combo = pen.combo;
      let damageMsg = '';
      if (this.gameMode !== 'campaign') {
        const dmg = computeCollisionVehicleDamage('car', impactSpeed);
        this.vehicleHealth = Math.max(0, this.vehicleHealth - dmg);
        damageMsg = ` · -${dmg}% integridad`;
      }
      this.lastEventBanner = pen.isHighSpeed
        ? `¡Choque con auto varado! -${pen.pointsLost} pts${damageMsg}`
        : `¡Golpe a auto varado! -${pen.pointsLost} pts${damageMsg}`;
      this.bannerTimer = 2.5;
      if (this.gameMode !== 'campaign' && this.vehicleHealth <= 0) {
        this.truckX = resolved.x;
        this.truckZ = resolved.z;
        this.truckRig.root.position.set(this.truckX, 0, this.truckZ);
        this.triggerInfiniteDefeat('wrecked');
        return;
      }
      this.emitHud();
    } else if (resolved.hitHard && Math.abs(this.truckSpeed) > 3.5) {
      this.truckSpeed *= 0.45;
      this.truckLateralSpeed *= 0.3;
      this.trauma = Math.min(1, this.trauma + 0.28);
      this.audio.playBump({ x: this.truckX, y: 0.6, z: this.truckZ }, impactSpeed);
      if (this.gameMode !== 'campaign' && impactSpeed > 4.6) {
        const dmg = computeCollisionVehicleDamage('boundary', impactSpeed);
        this.vehicleHealth = Math.max(0, this.vehicleHealth - dmg);
        this.lastEventBanner = `¡Golpe lateral fuerte! -${dmg}% integridad`;
        this.bannerTimer = 1.8;
        if (this.vehicleHealth <= 0) {
          this.truckX = resolved.x;
          this.truckZ = resolved.z;
          this.truckRig.root.position.set(this.truckX, 0, this.truckZ);
          this.triggerInfiniteDefeat('wrecked');
          return;
        }
      }
    }

    // Handle Destructible Urban Objects Collision
    if (resolved.destroyedObstacles.length > 0) {
      this.truckSpeed *= 0.62;
      this.hitstopTimer = 0.048;
      this.trauma = Math.min(1, this.trauma + 0.45);

      const pen = applyDestructionPenalty(
        this.score,
        this.combo,
        resolved.destroyedObstacles.length,
        impactSpeed,
      );
      this.score = pen.score;
      this.combo = pen.combo;

      for (const obs of resolved.destroyedObstacles) {
        this.audio.playPropImpact(obs.kind, { x: obs.x, y: 0.9, z: obs.z }, impactSpeed);
        const mesh = this.obstacleMeshes.get(obs.id);
        if (mesh) {
          this.fallingProps.push({
            mesh,
            vx: fwdX * 4.5 + (Math.random() - 0.5) * 3,
            vy: 4.5,
            vz: fwdZ * 4.5 + (Math.random() - 0.5) * 3,
            spinX: (Math.random() - 0.5) * 8,
            spinZ: (Math.random() - 0.5) * 8,
            life: 0,
          });
        }
        this.spawnBurst(obs.x, 0.9, obs.z, 20, 2);
      }

      const firstLabel = getPropSpanishLabel(resolved.destroyedObstacles[0].kind);
      let dmgSuffix = '';
      if (this.gameMode !== 'campaign') {
        const perHit = computeCollisionVehicleDamage(
          resolved.destroyedObstacles[0].kind,
          impactSpeed,
        );
        const totalDmg = perHit * Math.min(2, resolved.destroyedObstacles.length);
        this.vehicleHealth = Math.max(0, this.vehicleHealth - totalDmg);
        dmgSuffix = ` · -${totalDmg}% integ.`;
      }

      this.lastEventBanner = pen.isHighSpeed
        ? `¡Impacto veloz (${firstLabel})! -${pen.pointsLost} pts${dmgSuffix}`
        : `¡${firstLabel} dañado! -${pen.pointsLost} pts${dmgSuffix}`;
      this.bannerTimer = 2.4;

      if (this.gameMode === 'campaign') {
        const destCheck = getDestructionProgress(this.stage.obstacles);
        if (destCheck.destructionPercent >= this.stage.maxDestructionPercent) {
          this.truckX = resolved.x;
          this.truckZ = resolved.z;
          this.truckRig.root.position.set(this.truckX, 0, this.truckZ);
          this.phase = 'gameover';
          this.outcome = 'defeat';
          this.defeatReason = 'destruction';
          this.saveStageRecord(false);
          document.body.dataset.state = 'gameover';
          this.audio.silenceLoops();
          this.audio.playDefeat();
          this.clearHeldInputs();
          this.emitHud();
          return;
        }
      } else if (this.vehicleHealth <= 0) {
        this.truckX = resolved.x;
        this.truckZ = resolved.z;
        this.truckRig.root.position.set(this.truckX, 0, this.truckZ);
        this.triggerInfiniteDefeat('wrecked');
        return;
      }
    }

    this.truckX = resolved.x;
    this.truckZ = resolved.z;

    if (isRescueMode) {
      this.distanceMeters = Math.max(this.distanceMeters, Math.round(-this.truckZ));
      this.groundPlane.position.z = this.truckZ;
      this.horizonGroup.position.z = this.truckZ;
      this.ensureRescueChunksAroundPlayer();
    }

    this.truckRig.root.position.set(this.truckX, 0, this.truckZ);
    this.truckRig.root.rotation.y = this.truckYaw;

    // Snowmobile throttles snow-shaving and visibly rides on top of uncleared snow drifts
    this.snowmobilePlowTimer += dt;
    let weakPlowCanCut = true;
    if (stats.weakPlow) {
      if (this.snowmobilePlowTimer >= 0.48) {
        this.snowmobilePlowTimer = 0;
        weakPlowCanCut = true;
      } else {
        weakPlowCanCut = false;
      }
    }

    // Sweep Snow Cells under Blade
    const sweep = sweepSnowCells(
      this.stage.snowCells,
      this.truckX,
      this.truckZ,
      this.truckYaw,
      stats,
      this.combo.multiplier,
      this.upgrades.heater,
      weakPlowCanCut,
    );

    // Destructible Black Ice Blocks interaction
    if (this.blackIceHitCooldown <= 0 && impactSpeed > 0.75) {
      const iceHit = sweepBlackIcePatches(
        this.stage.icePatches,
        this.truckX,
        this.truckZ,
        this.truckYaw,
        stats,
        this.selectedVehicle,
        this.upgrades.heater,
      );
      if (iceHit.hitPatches.length > 0) {
        this.blackIceHitCooldown = 0.45;
        this.truckSpeed *= iceHit.speedScale;
        this.score = Math.max(0, this.score + iceHit.scoreDelta);
        if (iceHit.coinsEarned > 0) {
          this.addEarnedCoins(iceHit.coinsEarned);
        }

        for (const patch of iceHit.hitPatches) {
          const mesh = this.iceMeshes.get(patch.id);
          if (mesh) {
            if (patch.cleared) {
              mesh.visible = false;
            } else {
              const cluster = mesh.getObjectByName('ice-blocks-cluster');
              if (cluster) {
                const hpRatio = Math.max(0.25, (patch.hp ?? 1) / Math.max(1, patch.maxHp ?? 3));
                cluster.scale.set(0.65 + 0.35 * hpRatio, 0.25 + 0.75 * hpRatio, 0.65 + 0.35 * hpRatio);
              }
            }
          }
          this.spawnBurst(patch.x, 0.38, patch.z, patch.cleared ? 18 : 10, 2);
          this.audio.playPropImpact(
            'boulder',
            { x: patch.x, y: 0.4, z: patch.z },
            Math.max(impactSpeed, patch.cleared ? 6.8 : 3.2),
          );
        }

        if (!iceHit.immuneVehicle && iceHit.vehicleDamage > 0) {
          this.trauma = Math.min(1, this.trauma + 0.26);
          if (this.gameMode !== 'campaign') {
            this.vehicleHealth = Math.max(0, this.vehicleHealth - iceHit.vehicleDamage);
            this.saveInfiniteRecords();
            if (iceHit.clearedPatches.length > 0) {
              this.lastEventBanner = `¡Hielo Negro roto! +${iceHit.coinsEarned} monedas · -${iceHit.vehicleDamage}% integ.`;
            } else {
              this.lastEventBanner = `¡Hielo Negro! Cuesta limpiarlo (-${iceHit.vehicleDamage}% integ.)`;
            }
            this.bannerTimer = 2.2;
            if (this.vehicleHealth <= 0) {
              this.truckRig.root.position.set(this.truckX, this.vehicleRideY, this.truckZ);
              this.triggerInfiniteDefeat('wrecked');
              return;
            }
          } else {
            this.lastEventBanner =
              iceHit.clearedPatches.length > 0
                ? `¡Bloque de Hielo Negro roto! +${iceHit.coinsEarned} monedas`
                : '¡Hielo Negro! Cuesta romperlo y daña el vehículo (-25 pts)';
            this.bannerTimer = 2.1;
          }
        } else if (iceHit.clearedPatches.length > 0) {
          this.lastEventBanner = `¡Hielo Negro triturado! +${iceHit.coinsEarned} monedas`;
          this.bannerTimer = 2.0;
        }
      }
    }

    const cellsClearedNow = sweep.clearedCells.length;
    this.totalBlocksCleared += cellsClearedNow;
    this.lastPlowCount = cellsClearedNow + sweep.damagedCells.length;

    if (cellsClearedNow > 0 || sweep.damagedCells.length > 0) {
      this.addEarnedCoins(sweep.coinsEarned);
      this.score += sweep.scoreEarned;
      if (this.gameMode === 'campaign' && this.score > this.bestScore) {
        this.bestScore = this.score;
        try {
          window.localStorage.setItem('timberline_plow_best', String(this.bestScore));
        } catch {
          // ignore
        }
      } else if (this.gameMode !== 'campaign') {
        this.saveInfiniteRecords();
      }

      const bladeX = this.truckX + fwdX * 1.65;
      const bladeZ = this.truckZ + fwdZ * 1.65;
      const sprayCount = Math.min(18, 3 + cellsClearedNow * 3);
      this.spawnBurst(bladeX, 0.35, bladeZ, sprayCount, 0);

      if (sweep.hiddenClearedCount > 0) {
        this.audio.playPickup();
        this.spawnBurst(bladeX, 0.9, bladeZ, 14, 1);
        this.lastEventBanner = `¡Nieve Oculta Descubierta! +${sweep.coinsEarned} monedas`;
        this.bannerTimer = 2.2;
      } else if (sweep.heavyDriftCleared) {
        this.hitstopTimer = 0.036;
        this.trauma = Math.min(1, this.trauma + 0.34);
        this.audio.playHeavyDriftBurst();
      } else if (cellsClearedNow > 0) {
        this.audio.playSnowChime(this.combo.streak, this.combo.multiplier);
      }
    }

    // Update Combo State
    const comboStep = stepCombo(
      this.combo,
      dt,
      cellsClearedNow,
      stats.comboDuration,
    );
    this.combo = comboStep.combo;
    if (comboStep.tieredUp && this.combo.multiplier >= 2) {
      this.audio.playComboTierUp(this.combo.multiplier);
      this.lastEventBanner = `¡RACHA x${this.combo.multiplier}!`;
      this.bannerTimer = 1.6;
    }

    // Check Pickups
    for (const p of this.stage.pickups) {
      if (p.collected) continue;
      if (Math.hypot(p.x - this.truckX, p.z - this.truckZ) < 1.9) {
        p.collected = true;
        const mesh = this.pickupMeshes.get(p.id);
        if (mesh) mesh.visible = false;
        const bonusCoins = Math.round(15 * stats.coinMultiplier);
        this.addEarnedCoins(bonusCoins);
        this.score += 150 * this.combo.multiplier;
        this.combo.timer = stats.comboDuration;
        this.boostCharge = 1.0;
        const hadDamage = this.vehicleHealth < 100;
        if (this.gameMode !== 'campaign' || hadDamage) {
          this.vehicleHealth = Math.min(100, this.vehicleHealth + 15);
          this.stuckPercent = Math.max(0, this.stuckPercent - 30);
          if (this.gameMode !== 'campaign') {
            this.saveInfiniteRecords();
          }
        } else {
          this.stuckPercent = Math.max(0, this.stuckPercent - 30);
        }
        this.audio.playPickup();
        this.spawnBurst(p.x, 0.8, p.z, 16, 1);
        const repairNote = this.gameMode !== 'campaign' || hadDamage ? ' · +15% integ.' : '';
        this.lastEventBanner =
          p.kind === 'cocoa'
            ? `¡Chocolate Caliente! +${bonusCoins} Monedas${repairNote}`
            : `¡Copo Estelar! +${bonusCoins} Monedas${repairNote}`;
        this.bannerTimer = 2.0;
      }
    }

    // Mode-specific survival mechanics (Snow Regrowth & Express Rescues)
    if (this.gameMode === 'endless') {
      stepEndlessSnowRegrowth(
        this.stage.snowCells,
        this.truckX,
        this.truckZ,
        dt,
        this.currentWeather.intensity,
        this.elapsedSeconds,
      );
      this.endlessPickupTimer += dt;
      if (this.endlessPickupTimer >= 18) {
        this.endlessPickupTimer = 0;
        const activePickups = this.stage.pickups.filter((pk) => !pk.collected).length;
        if (activePickups < 2) {
          const collectedList = this.stage.pickups.filter((pk) => pk.collected);
          if (collectedList.length > 0) {
            const pk = collectedList[Math.floor(Math.random() * collectedList.length)];
            pk.collected = false;
            const mesh = this.pickupMeshes.get(pk.id);
            if (mesh) mesh.visible = true;
          }
        }
      }
    } else if (isRescueMode) {
      this.updateRescueMissions(dt, elapsed);
    }

    // Check snow depth directly under vehicle (for Snowmobile riding height & Reverse-into-Snow stuck hazard in ALL modes)
    let inSnowDepth = 0;
    for (let i = 0; i < this.stage.snowCells.length; i++) {
      const c = this.stage.snowCells[i];
      if (c.cleared) continue;
      if (Math.abs(c.x - this.truckX) <= 1.28 && Math.abs(c.z - this.truckZ) <= 1.28) {
        if (c.depth > inSnowDepth) inSnowDepth = c.depth;
      }
    }

    const targetRideY =
      this.selectedVehicle === 'snowmobile' && inSnowDepth > 0
        ? 0.16 + inSnowDepth * 0.16
        : 0;
    this.vehicleRideY += (targetRideY - this.vehicleRideY) * (1 - Math.exp(-10 * dt));
    this.truckRig.root.position.set(this.truckX, this.vehicleRideY, this.truckZ);

    const stuckStep = stepStuckMeter(this.stuckPercent, {
      dt,
      speed: this.truckSpeed,
      throttle,
      isBoosting: this.isBoosting,
      inSnowDepth,
      weatherIntensity: this.currentWeather.intensity,
      heaterLevel: this.upgrades.heater,
      vehicleId: this.selectedVehicle,
    });
    this.stuckPercent = stuckStep.stuckPercent;
    this.isBoggedDown = stuckStep.isBoggedDown;
    if (stuckStep.stuckHealthDamage > 0) {
      this.vehicleHealth = Math.max(0, this.vehicleHealth - stuckStep.stuckHealthDamage);
    }
    this.bogWarningTimer = Math.max(0, this.bogWarningTimer - dt);

    if (stuckStep.stuckHealthDamage > 0 && this.bogWarningTimer <= 0) {
      this.lastEventBanner = '¡Vehículo atascado dañándose! Sal rápido o usa Turbo';
      this.bannerTimer = 2.6;
      this.bogWarningTimer = 3.0;
      this.audio.playBump({ x: this.truckX, y: 0.4, z: this.truckZ }, 2.6);
    } else if (stuckStep.isReversingInSnow && this.stuckPercent >= 6 && this.bogWarningTimer <= 0) {
      this.lastEventBanner = '¡Te estás atorando en reversa! Sal de ahí rápido';
      this.bannerTimer = 2.6;
      this.bogWarningTimer = 3.2;
      this.audio.playBump({ x: this.truckX, y: 0.4, z: this.truckZ }, 2.2);
    } else if (this.isBoggedDown && this.stuckPercent >= 55 && this.bogWarningTimer <= 0) {
      this.lastEventBanner =
        this.selectedVehicle === 'snowmobile'
          ? '¡Motonieve atascada! Acelera o usa Turbo [ESPACIO]'
          : '¡Te estás atascando en la nieve! Usa Turbo [ESPACIO]';
      this.bannerTimer = 2.6;
      this.bogWarningTimer = 4.0;
    }

    if (this.vehicleHealth <= 0) {
      const reason = this.stuckPercent >= 80 ? 'stuck' : 'wrecked';
      if (this.gameMode === 'campaign') {
        this.phase = 'gameover';
        this.outcome = 'defeat';
        this.defeatReason = reason;
        this.saveStageRecord(false);
        document.body.dataset.state = 'gameover';
        this.audio.silenceLoops();
        this.audio.playDefeat();
        this.clearHeldInputs();
        this.emitHud();
      } else {
        this.triggerInfiniteDefeat(reason);
      }
      return;
    }

    // Animate snow cell visual heights & falling destroyed props
    this.updateSnowMeshTransforms(dt);
    this.updateFallingProps(dt);
    this.animatePickups(elapsed);

    if (this.isBoosting && Math.random() < 0.65) {
      this.spawnBurst(
        this.truckX - fwdX * 0.75,
        1.7,
        this.truckZ - fwdZ * 0.75,
        1,
        1,
      );
    }

    this.truckRig.updateVisuals(
      dt,
      this.truckSpeed,
      this.truckSteerAngle,
      this.truckYawRate,
      phys.accelRate,
      this.isBoosting,
      this.lastPlowCount > 0,
      phys.isBraking,
    );

    this.audio.updateContinuous(
      Math.abs(this.truckSpeed) / 9,
      Math.min(1, this.lastPlowCount / 4),
      this.isBoosting,
      true,
      this.currentWeather.intensity,
      this.selectedVehicle === 'ufo',
    );

    this.updateCamera(dt);

    // Check Stage Completion (Victory) only in Campaign Mode
    if (this.gameMode === 'campaign') {
      const progress = getStageProgress(this.stage.snowCells);
      if (progress.clearedPercent >= this.stage.targetPercent) {
        this.phase = 'gameover';
        this.outcome = 'victory';
        this.defeatReason = 'none';
        this.saveStageRecord(true);
        document.body.dataset.state = 'gameover';
        this.audio.silenceLoops();
        this.audio.playVictory();
        this.clearHeldInputs();
        this.emitHud();
        return;
      }
    }

    // Throttled HUD updates (<= 10Hz) so React UI never re-renders at 60Hz while plowing
    this.hudThrottleTimer += dt;
    if (this.hudThrottleTimer >= 0.1) {
      this.hudThrottleTimer = 0;
      this.emitHud();
    }
  }

  private triggerInfiniteDefeat(reason: InfiniteDefeatReason): void {
    this.phase = 'gameover';
    this.outcome = 'defeat';
    this.defeatReason = reason;
    this.saveInfiniteRecords();
    document.body.dataset.state = 'gameover';
    this.audio.silenceLoops();
    this.audio.playDefeat();
    this.clearHeldInputs();
    this.emitHud();
  }

  private updateRescueMissions(dt: number, elapsed: number): void {
    // Sync cleared counts for active/upcoming rescue zones
    const clearedMap = new Map<string, number>();
    for (let i = 0; i < this.stage.snowCells.length; i++) {
      const c = this.stage.snowCells[i];
      if (c.rescueId && c.cleared) {
        clearedMap.set(c.rescueId, (clearedMap.get(c.rescueId) ?? 0) + 1);
      }
    }

    for (const m of this.rescueMissions) {
      if (m.completed || m.failed) continue;
      m.clearedCells = clearedMap.get(m.id) ?? 0;

      // Mark failed if left far behind without completing
      if (m.z > this.truckZ + 22) {
        m.failed = true;
        m.active = false;
        continue;
      }

      if (m.clearedCells >= m.totalCells && m.totalCells > 0) {
        m.completed = true;
        m.active = false;
        this.rescuesCompleted += 1;
        const stats = computeStats(this.upgrades, this.selectedVehicle);
        const rewardCoins = Math.round(30 * stats.coinMultiplier);
        this.addEarnedCoins(rewardCoins);
        this.score += 450 * this.combo.multiplier;
        this.vehicleHealth = Math.min(100, this.vehicleHealth + 20);
        this.stuckPercent = Math.max(0, this.stuckPercent - 40);
        this.boostCharge = 1.0;
        this.saveInfiniteRecords();
        this.audio.playRescueComplete();
        this.spawnBurst(m.x, 1.1, m.z, 26, 1);
        this.lastEventBanner = `¡Rescate Exprés Completado (${m.label})! +${rewardCoins} monedas · +20% integ.`;
        this.bannerTimer = 2.8;
        continue;
      }

      const distToTruck = Math.hypot(m.x - this.truckX, m.z - this.truckZ);
      if (!m.active && distToTruck <= 28) {
        m.active = true;
        if (this.bannerTimer <= 0.3) {
          this.lastEventBanner = `¡Rescate Exprés! Despeja el ${m.label} antes de ${Math.ceil(m.timeLeft)}s`;
          this.bannerTimer = 2.4;
        }
      }

      if (m.active) {
        m.timeLeft = Math.max(0, m.timeLeft - dt);
        if (m.timeLeft <= 0) {
          m.failed = true;
          m.active = false;
          this.score = Math.max(0, this.score - 100);
          this.lastEventBanner = `¡Tiempo agotado en ${m.label}! -100 pts`;
          this.bannerTimer = 2.4;
        }
      }
    }

    // Highlight nearest active/upcoming mission with the 3D beacon
    const target = this.getFocusedRescueMission();
    if (target) {
      this.rescueBeacon.visible = true;
      this.rescueBeacon.position.set(target.x, 0.08, target.z);
      const pulse = 1 + Math.sin(elapsed * 5.2) * 0.1;
      this.rescueBeacon.scale.set(pulse, 1, pulse);
      const diamond = this.rescueBeacon.getObjectByName('rescue-beacon-diamond');
      if (diamond) {
        diamond.rotation.y = elapsed * 2.4;
        diamond.position.y = 3.2 + Math.sin(elapsed * 3.8) * 0.28;
      }
    } else {
      this.rescueBeacon.visible = false;
    }
  }

  private getFocusedRescueMission(): RescueMissionDef | null {
    const active = this.rescueMissions.find((m) => m.active && !m.completed && !m.failed);
    if (active) return active;
    let nearest: RescueMissionDef | null = null;
    let bestDist = Infinity;
    for (const m of this.rescueMissions) {
      if (m.completed || m.failed) continue;
      const dist = Math.hypot(m.x - this.truckX, m.z - this.truckZ);
      if (dist < bestDist) {
        bestDist = dist;
        nearest = m;
      }
    }
    return nearest;
  }

  private getActiveRescueHud(): ActiveRescueHud | null {
    if (this.gameMode !== 'rescue') return null;
    const target = this.getFocusedRescueMission();
    if (!target) return null;
    return {
      id: target.id,
      targetKind: target.targetKind,
      label: target.label,
      timeLeft: target.timeLeft,
      maxTime: target.maxTime,
      clearedCells: target.clearedCells,
      totalCells: target.totalCells,
      distanceMeters: Math.max(0, Math.round(Math.hypot(target.x - this.truckX, target.z - this.truckZ))),
    };
  }

  private updateSnowMeshTransforms(dt: number): void {
    if (!this.snowInstanced) return;
    let dirty = false;
    let colorDirty = false;
    const count = Math.min(this.snowInstanced.count, this.stage.snowCells.length);
    for (let i = 0; i < count; i++) {
      const cell = this.stage.snowCells[i];
      const targetH = cell.cleared ? 0 : 0.2 + cell.depth * 0.14;
      if (Math.abs(cell.visualHeight - targetH) > 0.005) {
        cell.visualHeight = THREE.MathUtils.damp(cell.visualHeight, targetH, 16, dt);
        dirty = true;
        if (cell.visualHeight < 0.012 && cell.cleared) {
          cell.visualHeight = 0;
          _dummy.position.set(cell.x, -5, cell.z);
          _dummy.scale.setScalar(0.001);
        } else {
          _dummy.position.set(cell.x, 0.07, cell.z);
          _dummy.rotation.set(0, ((cell.gx * 7 + cell.gz * 13) % 4) * (Math.PI / 2), 0);
          _dummy.scale.set(1, cell.visualHeight, 1);
          if (!cell.cleared && this.gameMode === 'endless' && cell.visualHeight < 0.15) {
            if (cell.initialDepth === 3) _color.setHex(0xbcd8f5);
            else if (cell.initialDepth === 2) _color.setHex(0xdbeafa);
            else _color.setHex(0xf6faff);
            this.snowInstanced.setColorAt(i, _color);
            colorDirty = true;
          }
        }
        _dummy.updateMatrix();
        this.snowInstanced.setMatrixAt(i, _dummy.matrix);
      }
    }
    if (dirty) {
      this.snowInstanced.instanceMatrix.needsUpdate = true;
    }
    if (colorDirty && this.snowInstanced.instanceColor) {
      this.snowInstanced.instanceColor.needsUpdate = true;
    }
  }

  private animatePickups(elapsed: number): void {
    for (const p of this.stage.pickups) {
      if (p.collected) continue;
      const mesh = this.pickupMeshes.get(p.id);
      if (mesh) {
        mesh.rotation.y = elapsed * 1.8;
        mesh.position.y = 0.08 + Math.sin(elapsed * 3.2 + p.x) * 0.1;
      }
    }
  }

  private updateFallingProps(dt: number): void {
    const gravityScale = this.stage.gravityScale ?? 1.0;
    for (let i = this.fallingProps.length - 1; i >= 0; i--) {
      const fp = this.fallingProps[i];
      fp.life += dt;
      fp.vy -= 14 * gravityScale * dt;
      fp.mesh.position.x += fp.vx * dt;
      fp.mesh.position.y = Math.max(-0.5, fp.mesh.position.y + fp.vy * dt);
      fp.mesh.position.z += fp.vz * dt;
      fp.mesh.rotation.x += fp.spinX * dt;
      fp.mesh.rotation.z += fp.spinZ * dt;
      const shrink = Math.max(0.01, 1 - fp.life / 0.45);
      fp.mesh.scale.setScalar(shrink);
      if (fp.life >= 0.45) {
        fp.mesh.visible = false;
        this.fallingProps.splice(i, 1);
      }
    }
  }

  private applyCabinDamageVisual(cabinId: string, hpRatio: number): void {
    const mesh = this.obstacleMeshes.get(cabinId);
    if (!mesh) return;
    const damageFactor = Math.max(0, Math.min(1, 1 - hpRatio));
    const tiltDir = (cabinId.charCodeAt(cabinId.length - 1) % 2 === 0 ? 1 : -1);
    mesh.rotation.z = tiltDir * damageFactor * 0.14;
    mesh.rotation.x = -damageFactor * 0.08;
    const shade = 1 - damageFactor * 0.42;
    mesh.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mat = (child as THREE.Mesh).material;
        if (mat instanceof THREE.MeshStandardMaterial && mat.name !== 'night-emissive') {
          mat.color.multiplyScalar(0.86);
          mat.roughness = Math.min(1, mat.roughness + 0.05);
          if (shade < 0.72) {
            mat.emissive.setHex(0x2b1208);
            mat.emissiveIntensity = 0.15;
          }
        }
      }
    });
  }

  private updateBeamRings(dt: number): void {
    for (let i = this.beamRings.length - 1; i >= 0; i--) {
      const r = this.beamRings[i];
      r.life += dt;
      const t = Math.min(1, r.life / r.maxLife);
      r.mesh.scale.setScalar(1 + t * 5.8);
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.85;
      if (r.life >= r.maxLife) {
        this.scene.remove(r.mesh);
        r.mesh.geometry.dispose();
        (r.mesh.material as THREE.Material).dispose();
        this.beamRings.splice(i, 1);
      }
    }
  }

  private updateParticles(dt: number): void {
    const gravityScale = this.stage.gravityScale ?? 1.0;
    let anyActive = false;
    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      anyActive = true;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        _dummy.position.set(0, -50, 0);
        _dummy.scale.setScalar(0.001);
        _dummy.updateMatrix();
        this.particleInstanced.setMatrixAt(i, _dummy.matrix);
        continue;
      }

      p.vy -= 11.5 * gravityScale * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.y < 0.08) {
        p.y = 0.08;
        p.vy *= -0.3;
        p.vx *= 0.7;
        p.vz *= 0.7;
      }

      const lifeRatio = 1 - p.life / p.maxLife;
      _dummy.position.set(p.x, p.y, p.z);
      _dummy.rotation.set(p.rotX + p.life * 6, p.rotY + p.life * 4, 0);
      _dummy.scale.setScalar(p.scale * lifeRatio);
      _dummy.updateMatrix();
      this.particleInstanced.setMatrixAt(i, _dummy.matrix);

      _color.setHex(
        p.kind === 2 ? 0xd9483b : p.kind === 1 ? 0xfbbf24 : 0xf4f9ff,
      );
      this.particleInstanced.setColorAt(i, _color);
    }
    if (anyActive) {
      this.particleInstanced.instanceMatrix.needsUpdate = true;
      if (this.particleInstanced.instanceColor) {
        this.particleInstanced.instanceColor.needsUpdate = true;
      }
    }
  }

  private updateAmbientSnow(dt: number, elapsed: number): void {
    const flakeBudget = this.isMobilePerfTier ? 140 : AMBIENT_FLAKE_COUNT;
    const activeCount = Math.max(
      1,
      Math.round(flakeBudget * this.currentWeather.flakeDensity),
    );
    const windSpeed = this.currentWeather.windSpeed;
    const fallMult = 1 + this.currentWeather.intensity * 1.35;
    const sizeMult = 1 + this.currentWeather.intensity * 0.55;

    this.ambientFlakesMesh.count = activeCount;

    for (let i = 0; i < activeCount; i++) {
      const f = this.ambientFlakes[i];
      f.y -= f.speedY * fallMult * dt;
      f.x += windSpeed * dt;
      f.z += windSpeed * 0.45 * dt;

      if (
        f.y < 0.1 ||
        Math.abs(f.x - this.truckX) > 26 ||
        Math.abs(f.z - this.truckZ) > 26
      ) {
        f.y = f.y < 0.1 ? 17 + Math.random() * 2.5 : Math.random() * 17 + 1;
        f.x = this.truckX + (Math.random() - 0.5) * 48 - windSpeed * 1.1;
        f.z = this.truckZ + (Math.random() - 0.5) * 48 - windSpeed * 0.5;
      }

      const swayAmp = 0.45 + this.currentWeather.intensity * 0.85;
      const swayX = Math.sin(elapsed * (1.4 + this.currentWeather.intensity * 2.2) + f.swayPhase) * swayAmp;
      const swayZ = Math.cos(elapsed * 1.1 + f.swayPhase) * (0.35 + this.currentWeather.intensity * 0.6);
      _dummy.position.set(f.x + swayX, f.y, f.z + swayZ);
      _dummy.rotation.set(elapsed + i, elapsed * 0.7, 0);
      _dummy.scale.setScalar(f.scale * sizeMult);
      _dummy.updateMatrix();
      this.ambientFlakesMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.ambientFlakesMesh.instanceMatrix.needsUpdate = true;
  }

  private updateCamera(dt: number): void {
    this.cameraAngle = THREE.MathUtils.damp(this.cameraAngle, this.targetCameraAngle, 9, dt);
    this.cameraPitch = THREE.MathUtils.damp(this.cameraPitch, this.targetCameraPitch, 9, dt);

    if (Math.abs(this.frustumSize - this.targetFrustumSize) > 0.02) {
      this.frustumSize = THREE.MathUtils.damp(this.frustumSize, this.targetFrustumSize, 10, dt);
      this.handleResize(false);
    }

    const orbitRadius = 33;
    const horiz = Math.cos(this.cameraPitch) * orbitRadius;
    const height = Math.sin(this.cameraPitch) * orbitRadius;

    const leadX = Math.sin(this.truckYaw) * (this.truckSpeed * 0.22);
    const leadZ = Math.cos(this.truckYaw) * (this.truckSpeed * 0.22);

    _targetLookAt.set(this.truckX + leadX, 0.7, this.truckZ + leadZ);
    _currentLookAt.lerp(_targetLookAt, 1 - Math.exp(-7.5 * dt));

    const shakeMag = this.trauma * this.trauma * 0.45;
    const shakeX = (Math.random() - 0.5) * shakeMag;
    const shakeY = (Math.random() - 0.5) * shakeMag;

    _targetCamPos.set(
      _currentLookAt.x + Math.sin(this.cameraAngle) * horiz + shakeX,
      height + shakeY,
      _currentLookAt.z + Math.cos(this.cameraAngle) * horiz,
    );
    this.camera.position.lerp(_targetCamPos, 1 - Math.exp(-8 * dt));
    this.camera.lookAt(_currentLookAt);
    this.audio.updateSpatialListener(
      computeSpatialListenerFromCamera(
        this.camera.position.x,
        this.camera.position.y,
        this.camera.position.z,
        _currentLookAt.x,
        _currentLookAt.y,
        _currentLookAt.z,
      ),
    );

    this.dirLight.position.set(
      _currentLookAt.x + this.currentLightCycle.dirOffsetX,
      this.currentLightCycle.dirElevation,
      _currentLookAt.z + this.currentLightCycle.dirOffsetZ,
    );
    this.dirLight.target.position.copy(_currentLookAt);
  }

  private saveStageRecord(cleared: boolean): void {
    const destruction = getDestructionProgress(this.stage.obstacles);
    const stars = computeStarRating(
      destruction.destructionPercent,
      this.stage.maxDestructionPercent,
      !cleared,
    );
    const prev = this.stageRecords[this.stageIndex] ?? {
      bestScore: 0,
      bestStars: 0,
      cleared: false,
    };
    this.stageRecords[this.stageIndex] = {
      bestScore: Math.max(prev.bestScore, Math.round(this.score)),
      bestStars: Math.max(prev.bestStars, stars),
      cleared: prev.cleared || cleared,
    };
    try {
      window.localStorage.setItem(
        STAGE_RECORDS_STORAGE_KEY,
        JSON.stringify(this.stageRecords),
      );
    } catch {
      // ignore
    }
  }

  private saveInfiniteRecords(): void {
    const rounded = Math.round(this.score);
    if (this.gameMode === 'endless') {
      this.infiniteRecords.bestEndlessScore = Math.max(
        this.infiniteRecords.bestEndlessScore,
        rounded,
      );
    } else if (this.gameMode === 'rescue') {
      this.infiniteRecords.bestRescueScore = Math.max(
        this.infiniteRecords.bestRescueScore,
        rounded,
      );
      this.infiniteRecords.bestRescuesCompleted = Math.max(
        this.infiniteRecords.bestRescuesCompleted,
        this.rescuesCompleted,
      );
      this.infiniteRecords.bestRescueDistance = Math.max(
        this.infiniteRecords.bestRescueDistance,
        this.distanceMeters,
      );
    }
    try {
      window.localStorage.setItem(
        INFINITE_RECORDS_STORAGE_KEY,
        JSON.stringify(this.infiniteRecords),
      );
    } catch {
      // ignore
    }
  }

  private applyDaylightCycle(elapsedSeconds: number): void {
    const timeOffset = this.stage.initialTimeOffset ?? 0;
    const effectiveLightTime =
      this.gameMode === 'campaign'
        ? elapsedSeconds + timeOffset
        : computeInfiniteDaylightElapsed(elapsedSeconds, this.stage.daylightDuration);
    const cycle = computeDaylightCycle(effectiveLightTime, this.stage.daylightDuration);
    const weatherSeed =
      this.gameMode === 'endless' ? 1 : this.gameMode === 'rescue' ? 2 : this.stageIndex;
    const weather = computeDynamicWeather(elapsedSeconds, weatherSeed);
    this.currentLightCycle = cycle;
    this.currentWeather = weather;
    document.body.dataset.lightPhase = cycle.phaseId;
    document.body.dataset.weather = weather.kind;

    // Blend sky/fog subtly toward chilly blizzard slate during storms while respecting night darkness
    _color.setHex(cycle.skyHex);
    const nightDarkScale = 1 - cycle.progress * 0.72;
    _stormFogColor.setRGB(0.76 * nightDarkScale, 0.83 * nightDarkScale, 0.91 * nightDarkScale);
    _color.lerp(_stormFogColor, weather.intensity * 0.45);

    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.copy(_color);
    }
    this.fog.color.copy(_color);
    this.fog.density = cycle.fogDensity + weather.fogBoost;
    this.scene.environmentIntensity = cycle.envIntensity * (1 - weather.intensity * 0.18);
    this.renderer.toneMappingExposure = cycle.exposure;

    this.hemiLight.color.setHex(cycle.hemiSkyHex);
    this.hemiLight.groundColor.setHex(cycle.hemiGroundHex);
    this.hemiLight.intensity = cycle.hemiIntensity * (1 - weather.intensity * 0.14);

    this.dirLight.color.setHex(cycle.dirColorHex);
    this.dirLight.intensity = cycle.dirIntensity * (1 - weather.intensity * 0.32);
    this.rimLight.intensity = cycle.rimIntensity;

    const stormHeadlightBoost = weather.intensity * 1.1;
    this.truckRig.setLightingState(
      cycle.headlightIntensity + stormHeadlightBoost,
      Math.max(cycle.headlightPoolOpacity, weather.intensity * 0.25),
      Math.max(cycle.emissiveScale, weather.intensity * 0.45),
    );

    for (let i = 0; i < this.nightEmissiveMats.length; i++) {
      const entry = this.nightEmissiveMats[i];
      entry.mat.emissiveIntensity = entry.base * Math.max(cycle.emissiveScale, weather.intensity * 0.35);
    }
    for (let i = 0; i < this.nightHaloMats.length; i++) {
      const entry = this.nightHaloMats[i];
      entry.mat.opacity = Math.min(0.62, entry.base * cycle.emissiveScale * 1.15);
    }

    if (this.phase === 'playing') {
      if (weather.kind !== this.lastWeatherKind) {
        const prevKind = this.lastWeatherKind;
        this.lastWeatherKind = weather.kind;
        if (weather.kind === 'snowstorm') {
          this.lastEventBanner = '¡Tormenta de nieve! Baja visibilidad y agarre';
          this.bannerTimer = 2.8;
        } else if (weather.kind === 'flurry' && prevKind === 'clear') {
          this.lastEventBanner = 'Empieza a nevar con fuerza...';
          this.bannerTimer = 2.0;
        } else if (weather.kind === 'clear' && prevKind !== 'clear') {
          this.lastEventBanner = '¡Despeja la tormenta — recupera el agarre!';
          this.bannerTimer = 2.3;
        }
      } else if (cycle.phaseId !== this.lastLightPhase && this.bannerTimer <= 0.45) {
        this.lastLightPhase = cycle.phaseId;
        if (cycle.phaseId === 'sunset') {
          this.lastEventBanner = '¡Cae el atardecer — baja la visibilidad!';
          this.bannerTimer = 2.4;
        } else if (cycle.phaseId === 'twilight') {
          this.lastEventBanner = '¡Crepúsculo — faros encendidos!';
          this.bannerTimer = 2.5;
        } else if (cycle.phaseId === 'night') {
          this.lastEventBanner = '¡Noche cerrada — cuidado con los obstáculos!';
          this.bannerTimer = 2.8;
        }
      }
      if (cycle.phaseId !== this.lastLightPhase) {
        this.lastLightPhase = cycle.phaseId;
      }
    }
  }

  public getSnapshot(): HudSnapshot {
    const progress = getStageProgress(this.stage.snowCells);
    const destruction = getDestructionProgress(this.stage.obstacles);
    const stars = computeStarRating(
      destruction.destructionPercent,
      this.stage.maxDestructionPercent,
      this.outcome === 'defeat',
    );
    const combinedVisibility = Math.max(
      12,
      Math.round(this.currentLightCycle.visibilityPercent * this.currentWeather.visibilityScale),
    );
    const modeBestScore =
      this.gameMode === 'endless'
        ? Math.max(this.infiniteRecords.bestEndlessScore, Math.round(this.score))
        : this.gameMode === 'rescue'
        ? Math.max(this.infiniteRecords.bestRescueScore, Math.round(this.score))
        : this.bestScore;
    const effectiveGrip = computeEffectiveGrip(
      this.currentWeather.gripMultiplier,
      this.onBlackIce,
      this.selectedVehicle,
    );
    const activeRescueHud = this.getActiveRescueHud();
    const focusedRescue = this.gameMode === 'rescue' ? this.getFocusedRescueMission() : null;
    const radarCenterX = this.gameMode === 'rescue' ? this.truckX : 0;
    const radarCenterZ = this.gameMode === 'rescue' ? this.truckZ : 0;
    const radarRange = this.gameMode === 'rescue' ? 22 : HALF_WORLD;
    const radar = buildRadarSnapshot(
      this.stage.snowCells,
      this.stage.icePatches,
      focusedRescue ? { x: focusedRescue.x, z: focusedRescue.z } : null,
      this.truckX,
      this.truckZ,
      this.truckYaw,
      radarCenterX,
      radarCenterZ,
      radarRange,
    );

    return {
      phase: this.phase,
      outcome: this.outcome,
      gameMode: this.gameMode,
      defeatReason: this.defeatReason,
      stageIndex: this.stageIndex,
      stageName: this.stage.name,
      stageSubtitle: this.stage.subtitle,
      biome: this.stage.biome,
      difficultyLabel: this.stage.difficultyLabel,
      vehicleId: this.selectedVehicle,
      vehicleName: getVehicleDef(this.selectedVehicle).name,
      unlockedVehicles: Array.from(this.unlockedVehicles),
      clearedCount: progress.clearedCount,
      totalCount: progress.totalCount,
      clearedPercent: progress.clearedPercent,
      targetPercent: this.stage.targetPercent,
      hiddenClearedCount: progress.hiddenClearedCount,
      hiddenTotalCount: progress.hiddenTotalCount,
      destroyedCount: destruction.destroyedCount,
      totalDestructible: destruction.totalDestructible,
      destructionPercent: destruction.destructionPercent,
      maxDestructionPercent: this.stage.maxDestructionPercent,
      vehicleHealth: Math.round(this.vehicleHealth),
      stuckPercent: Math.round(this.stuckPercent),
      isBoggedDown: this.isBoggedDown,
      onBlackIce: this.onBlackIce,
      rescuesCompleted: this.rescuesCompleted,
      distanceMeters: this.distanceMeters,
      totalBlocksCleared: this.totalBlocksCleared,
      activeRescue: activeRescueHud,
      stars,
      coins: this.coins,
      bankedCoins: this.bankedCoins,
      stageCoinsEarned: this.stageCoinsEarned,
      score: this.score,
      bestScore: modeBestScore,
      comboMultiplier: this.combo.multiplier,
      comboStreak: this.combo.streak,
      comboTimerRatio:
        this.combo.maxTimer > 0 ? this.combo.timer / this.combo.maxTimer : 0,
      bestCombo: this.combo.bestMultiplier,
      boostCharge: this.boostCharge,
      isBoosting: this.isBoosting,
      ufoBeamCharge: this.ufoBeamCharge,
      elapsedSeconds: this.elapsedSeconds,
      lightPhase: this.currentLightCycle.phaseId,
      lightPhaseLabel: this.currentLightCycle.phaseLabel,
      weatherKind: this.currentWeather.kind,
      weatherLabel: this.currentWeather.label,
      weatherIntensity: this.currentWeather.intensity,
      gripPercent: Math.round(effectiveGrip * 100),
      visibilityPercent: combinedVisibility,
      darknessProgress: this.currentLightCycle.progress,
      upgrades: { ...this.upgrades },
      muted: this.audio.isMuted(),
      cameraPreset: this.cameraPreset,
      lastEventBanner: this.lastEventBanner,
      radar,
    };
  }

  private emitHud(): void {
    this.onHudUpdate(this.getSnapshot());
  }

  public dispose(): void {
    this.disposed = true;
    if (this.isTimeoutFrame) {
      window.clearTimeout(this.frameId);
    } else {
      window.cancelAnimationFrame(this.frameId);
    }
    this.resizeObserver.disconnect();
    const domEl = this.renderer.domElement;
    domEl.removeEventListener('pointerdown', this.boundPointerDown);
    window.removeEventListener('pointermove', this.boundPointerMove);
    window.removeEventListener('pointerup', this.boundPointerUp);
    domEl.removeEventListener('wheel', this.boundWheel);

    this.audio.silenceLoops();
    this.textures.dispose();

    this.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.geometry?.dispose();
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((m) => m.dispose());
        } else {
          mesh.material?.dispose();
        }
      }
    });

    this.renderer.dispose();
    if (domEl.parentNode === this.container) {
      this.container.removeChild(domEl);
    }
  }
}
