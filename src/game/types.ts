export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';

export type GameOutcome = 'none' | 'victory' | 'defeat';

export type GameMode = 'campaign' | 'endless' | 'rescue';

export type InfiniteDefeatReason = 'none' | 'destruction' | 'wrecked' | 'stuck';

export type LightPhaseId = 'morning' | 'sunset' | 'twilight' | 'night';

export type WeatherKind = 'clear' | 'flurry' | 'snowstorm';

export type VehicleId = 'truck' | 'ufo' | 'snowmobile' | 'crawler';

export type StageBiome = 'alpine' | 'highway' | 'christmas' | 'lunar';

export interface VehicleDef {
  id: VehicleId;
  name: string;
  tagline: string;
  handlingBadge: string;
  canPivotInPlace: boolean;
  unlockCost: number;
  iceImmune?: boolean;
  deepSnowBreaker?: boolean;
  weakPlow?: boolean;
  hasSpecialBeam?: boolean;
  traits: string[];
}

export type DifficultyTier = 'facil' | 'medio' | 'dificil';

export type UpgradeKey = 'blade' | 'engine' | 'heater' | 'thermos';

export type UpgradeLevels = Record<UpgradeKey, number>;

export interface UpgradeDef {
  key: UpgradeKey;
  hotkey: string;
  name: string;
  role: string;
  maxLevel: number;
  baseCost: number;
  costScale: number;
  accentHex: string;
}

export interface TruckStats {
  bladeHalfWidth: number;
  bladeReach: number;
  maxSpeed: number;
  accel: number;
  turnSpeed: number;
  boostMultiplier: number;
  heatRadius: number;
  comboDuration: number;
  coinMultiplier: number;
  deepSnowBreaker?: boolean;
  weakPlow?: boolean;
}

export interface SnowCell {
  index: number;
  gx: number;
  gz: number;
  x: number;
  z: number;
  initialDepth: number; // 1 = powder, 2 = drift, 3 = packed bank
  depth: number; // remaining depth (0 = cleared)
  visualHeight: number; // smoothly animated height
  cleared: boolean;
  hidden?: boolean;
  regrowTimer?: number;
  rescueId?: string;
}

export interface ObstacleDef {
  id: string;
  kind: 'cabin' | 'pine' | 'lamp' | 'snowman' | 'boulder' | 'fence' | 'car';
  x: number;
  z: number;
  radius: number;
  rotation: number;
  scale: number;
  variant: number;
  destructible: boolean;
  destroyed?: boolean;
  hp?: number;
  maxHp?: number;
  chunkIndex?: number;
}

export interface IcePatchDef {
  id: string;
  x: number;
  z: number;
  radius: number;
  hp?: number;
  maxHp?: number;
  cleared?: boolean;
  chunkIndex?: number;
}

export interface PickupDef {
  id: string;
  x: number;
  z: number;
  collected: boolean;
  kind: 'cocoa' | 'starflake';
  chunkIndex?: number;
}

export interface RescueMissionDef {
  id: string;
  chunkIndex: number;
  targetKind: 'car' | 'cabin';
  label: string;
  x: number;
  z: number;
  timeLeft: number;
  maxTime: number;
  totalCells: number;
  clearedCells: number;
  active: boolean;
  completed: boolean;
  failed: boolean;
}

export interface ActiveRescueHud {
  id: string;
  targetKind: 'car' | 'cabin';
  label: string;
  timeLeft: number;
  maxTime: number;
  clearedCells: number;
  totalCells: number;
  distanceMeters: number;
}

export interface StageDef {
  id: number;
  name: string;
  subtitle: string;
  biome: StageBiome;
  difficulty: DifficultyTier;
  difficultyLabel: string;
  targetPercent: number;
  maxDestructionPercent: number;
  daylightDuration: number;
  initialTimeOffset?: number;
  gravityScale?: number;
  gridSize: number;
  cellSize: number;
  spawnX: number;
  spawnZ: number;
  spawnYaw: number;
  roadTiles: Set<string>;
  snowCells: SnowCell[];
  obstacles: ObstacleDef[];
  icePatches: IcePatchDef[];
  pickups: PickupDef[];
}

export interface StageRecord {
  bestScore: number;
  bestStars: number;
  cleared: boolean;
}

export interface StageSummaryItem {
  id: number;
  name: string;
  subtitle: string;
  biome: StageBiome;
  difficulty: DifficultyTier;
  difficultyLabel: string;
  targetPercent: number;
  daylightDuration: number;
  hiddenSnowCount: number;
  bestScore: number;
  bestStars: number;
  cleared: boolean;
}

export interface ComboState {
  streak: number;
  multiplier: number;
  timer: number;
  maxTimer: number;
  bestMultiplier: number;
}

export interface RadarDot {
  x: number;
  z: number;
  kind: 'snow' | 'hidden' | 'rescue' | 'ice';
}

export interface RadarSnapshot {
  centerX: number;
  centerZ: number;
  range: number;
  truckX: number;
  truckZ: number;
  truckYaw: number;
  dots: RadarDot[];
}

export interface HudSnapshot {
  phase: GamePhase;
  outcome: GameOutcome;
  gameMode: GameMode;
  defeatReason: InfiniteDefeatReason;
  stageIndex: number;
  stageName: string;
  stageSubtitle: string;
  biome: StageBiome;
  difficultyLabel: string;
  clearedCount: number;
  totalCount: number;
  clearedPercent: number;
  targetPercent: number;
  hiddenClearedCount: number;
  hiddenTotalCount: number;
  destroyedCount: number;
  totalDestructible: number;
  destructionPercent: number;
  maxDestructionPercent: number;
  vehicleHealth: number;
  stuckPercent: number;
  isBoggedDown: boolean;
  onBlackIce: boolean;
  rescuesCompleted: number;
  distanceMeters: number;
  totalBlocksCleared: number;
  activeRescue: ActiveRescueHud | null;
  stars: number;
  coins: number;
  bankedCoins: number;
  stageCoinsEarned: number;
  score: number;
  bestScore: number;
  comboMultiplier: number;
  comboStreak: number;
  comboTimerRatio: number;
  bestCombo: number;
  boostCharge: number; // 0..1
  isBoosting: boolean;
  ufoBeamCharge: number; // 0..1
  elapsedSeconds: number;
  lightPhase: LightPhaseId;
  lightPhaseLabel: string;
  weatherKind: WeatherKind;
  weatherLabel: string;
  weatherIntensity: number; // 0..1
  gripPercent: number;
  visibilityPercent: number;
  darknessProgress: number; // 0..1
  upgrades: UpgradeLevels;
  vehicleId: VehicleId;
  vehicleName: string;
  unlockedVehicles: VehicleId[];
  muted: boolean;
  cameraPreset: number;
  lastEventBanner: string | null;
  radar: RadarSnapshot;
}
