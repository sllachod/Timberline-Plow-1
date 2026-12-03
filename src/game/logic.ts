import type {
  ComboState,
  DifficultyTier,
  IcePatchDef,
  LightPhaseId,
  ObstacleDef,
  PickupDef,
  RadarDot,
  RadarSnapshot,
  RescueMissionDef,
  SnowCell,
  StageBiome,
  StageDef,
  StageRecord,
  StageSummaryItem,
  TruckStats,
  UpgradeDef,
  UpgradeKey,
  UpgradeLevels,
  VehicleDef,
  VehicleId,
  WeatherKind,
} from './types';

export const GRID_SIZE = 32;
export const CELL_SIZE = 1.45;
export const HALF_WORLD = (GRID_SIZE * CELL_SIZE) / 2;
export const DESTRUCTION_SCORE_PENALTY = 120;
export const CABIN_HIT_SCORE_PENALTY = 180;
export const CABIN_DESTROY_SCORE_PENALTY = 420;
export const CABIN_MAX_HP = 100;
export const CAR_HIT_SCORE_PENALTY = 160;
export const HIGH_SPEED_COLLISION_THRESHOLD = 6.5;
export const MAX_DESTRUCTION_PERCENT = 30;
export const RESCUE_CHUNK_CELLS = 12;
export const RESCUE_CHUNK_LENGTH = RESCUE_CHUNK_CELLS * CELL_SIZE;
export const RESCUE_ROAD_HALF_WIDTH = 15.5;

export const UPGRADE_DEFS: UpgradeDef[] = [
  {
    key: 'blade',
    hotkey: '1',
    name: 'Pala Ancha',
    role: '+35% Ancho de Pala',
    maxLevel: 4,
    baseCost: 15,
    costScale: 1.85,
    accentHex: '#f59e0b',
  },
  {
    key: 'engine',
    hotkey: '2',
    name: 'Motor Turbo',
    role: '+Velocidad y Turbo',
    maxLevel: 4,
    baseCost: 25,
    costScale: 1.85,
    accentHex: '#ef4444',
  },
  {
    key: 'heater',
    hotkey: '3',
    name: 'Borde Térmico',
    role: 'Calor y Ventiscas',
    maxLevel: 4,
    baseCost: 30,
    costScale: 1.9,
    accentHex: '#fb923c',
  },
  {
    key: 'thermos',
    hotkey: '4',
    name: 'Termo Cacao',
    role: '+Racha y Monedas',
    maxLevel: 4,
    baseCost: 25,
    costScale: 1.85,
    accentHex: '#38bdf8',
  },
];

export function createInitialUpgrades(): UpgradeLevels {
  return {
    blade: 0,
    engine: 0,
    heater: 0,
    thermos: 0,
  };
}

export function getUpgradeCost(key: UpgradeKey, currentLevel: number): number {
  const def = UPGRADE_DEFS.find((u) => u.key === key);
  if (!def) return 9999;
  if (currentLevel >= def.maxLevel) return Infinity;
  return Math.round((def.baseCost * Math.pow(def.costScale, currentLevel)) / 5) * 5;
}

export function canAffordUpgrade(
  key: UpgradeKey,
  upgrades: UpgradeLevels,
  coins: number,
): boolean {
  const def = UPGRADE_DEFS.find((u) => u.key === key);
  if (!def) return false;
  const lvl = upgrades[key];
  if (lvl >= def.maxLevel) return false;
  return coins >= getUpgradeCost(key, lvl);
}

export function computeStats(
  upgrades: UpgradeLevels,
  vehicleId: VehicleId = 'truck',
): TruckStats {
  const base: TruckStats = {
    bladeHalfWidth: 1.55 + upgrades.blade * 0.5,
    bladeReach: 1.25 + upgrades.blade * 0.15,
    maxSpeed: 8.6 + upgrades.engine * 1.65,
    accel: 20 + upgrades.engine * 4.5,
    turnSpeed: 3.2 + upgrades.engine * 0.25,
    boostMultiplier: 1.48 + upgrades.engine * 0.12,
    heatRadius: upgrades.heater > 0 ? 1.55 + upgrades.heater * 0.55 : 0,
    comboDuration: 3.4 + upgrades.thermos * 1.15,
    coinMultiplier: 1 + upgrades.thermos * 0.28,
    deepSnowBreaker: false,
    weakPlow: false,
  };

  if (vehicleId === 'snowmobile') {
    return {
      ...base,
      bladeHalfWidth: base.bladeHalfWidth * 0.8,
      bladeReach: base.bladeReach * 0.92,
      maxSpeed: base.maxSpeed * 1.26,
      accel: base.accel * 1.28,
      turnSpeed: base.turnSpeed * 1.24,
      boostMultiplier: base.boostMultiplier * 1.08,
      weakPlow: true,
    };
  }

  if (vehicleId === 'crawler') {
    return {
      ...base,
      bladeHalfWidth: base.bladeHalfWidth * 1.22,
      bladeReach: base.bladeReach * 1.15,
      maxSpeed: base.maxSpeed * 0.82,
      accel: base.accel * 0.9,
      turnSpeed: base.turnSpeed * 0.88,
      boostMultiplier: base.boostMultiplier * 0.94,
      deepSnowBreaker: true,
    };
  }

  return base;
}

export function cellToWorld(gx: number, gz: number): { x: number; z: number } {
  return {
    x: (gx - GRID_SIZE / 2 + 0.5) * CELL_SIZE,
    z: (gz - GRID_SIZE / 2 + 0.5) * CELL_SIZE,
  };
}

function keyOf(gx: number, gz: number): string {
  return `${gx},${gz}`;
}

function addRoadRect(
  roadMap: Map<string, number>,
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  depth: number,
) {
  for (let gx = x0; gx <= x1; gx++) {
    for (let gz = z0; gz <= z1; gz++) {
      if (gx < 1 || gx >= GRID_SIZE - 1 || gz < 1 || gz >= GRID_SIZE - 1) continue;
      const k = keyOf(gx, gz);
      const prev = roadMap.get(k) ?? 0;
      roadMap.set(k, Math.max(prev, depth));
    }
  }
}

export const STAGE_METADATA: Array<{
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
}> = [
  {
    id: 0,
    name: 'Callejón del Pino',
    subtitle: 'Despeja la nieve antes de que caiga la noche sin destruir el barrio',
    biome: 'alpine',
    difficulty: 'facil',
    difficultyLabel: 'Fácil',
    targetPercent: 90,
    maxDestructionPercent: MAX_DESTRUCTION_PERCENT,
    daylightDuration: 75,
  },
  {
    id: 1,
    name: 'Plaza de los Faroles',
    subtitle: 'Abre paso en el mercado antes de que oscurezca por completo',
    biome: 'alpine',
    difficulty: 'medio',
    difficultyLabel: 'Medio',
    targetPercent: 90,
    maxDestructionPercent: MAX_DESTRUCTION_PERCENT,
    daylightDuration: 68,
  },
  {
    id: 2,
    name: 'Mirador de la Cumbre',
    subtitle: 'Rompe las ventiscas alpinas mientras anochece en la montaña',
    biome: 'alpine',
    difficulty: 'dificil',
    difficultyLabel: 'Difícil',
    targetPercent: 92,
    maxDestructionPercent: MAX_DESTRUCTION_PERCENT,
    daylightDuration: 60,
  },
  {
    id: 3,
    name: 'Autopista Congelada',
    subtitle: 'Esquiva autos varados y controla el derrape sobre placas de hielo negro',
    biome: 'highway',
    difficulty: 'medio',
    difficultyLabel: 'Medio',
    targetPercent: 90,
    maxDestructionPercent: MAX_DESTRUCTION_PERCENT,
    daylightDuration: 72,
  },
  {
    id: 4,
    name: 'Plaza Navideña',
    subtitle: 'Calles estrechas, luces festivas y nieve escondida bajo la noche de fiesta',
    biome: 'christmas',
    difficulty: 'dificil',
    difficultyLabel: 'Difícil',
    targetPercent: 92,
    maxDestructionPercent: MAX_DESTRUCTION_PERCENT,
    daylightDuration: 68,
    initialTimeOffset: 38,
  },
  {
    id: 5,
    name: 'Cráter Lunar',
    subtitle: 'Gravedad baja, hielo espacial y rocas lunares alrededor de los domos',
    biome: 'lunar',
    difficulty: 'dificil',
    difficultyLabel: 'Difícil',
    targetPercent: 92,
    maxDestructionPercent: MAX_DESTRUCTION_PERCENT,
    daylightDuration: 76,
    initialTimeOffset: 56,
    gravityScale: 0.55,
  },
];

function addHiddenPockets(
  roadMap: Map<string, number>,
  hiddenTiles: Set<string>,
  coords: Array<[number, number]>,
  obstacles: ObstacleDef[],
): void {
  for (const [gx, gz] of coords) {
    if (gx < 1 || gx >= GRID_SIZE - 1 || gz < 1 || gz >= GRID_SIZE - 1) continue;
    const pos = cellToWorld(gx, gz);
    const blocked = obstacles.some(
      (o) => Math.hypot(pos.x - o.x, pos.z - o.z) <= o.radius + 0.55,
    );
    if (blocked) continue;
    const k = keyOf(gx, gz);
    roadMap.set(k, Math.max(roadMap.get(k) ?? 0, 2));
    hiddenTiles.add(k);
  }
}

function addIcePatchCoords(
  icePatches: IcePatchDef[],
  prefix: string,
  coords: Array<[number, number, number?]>,
  obstacles: ObstacleDef[],
  spawnX: number,
  spawnZ: number,
): void {
  coords.forEach(([gx, gz, radius = 2.0], i) => {
    const pos = cellToWorld(gx, gz);
    if (Math.hypot(pos.x - spawnX, pos.z - spawnZ) < 3.6) return;
    if (obstacles.some((o) => !o.destructible && Math.hypot(pos.x - o.x, pos.z - o.z) < o.radius + radius * 0.7)) {
      return;
    }
    icePatches.push({
      id: `${prefix}-ice-${i}`,
      x: pos.x,
      z: pos.z,
      radius,
      hp: 3,
      maxHp: 3,
      cleared: false,
    });
  });
}

export function buildStage(stageIndex: number): StageDef {
  const idx = ((stageIndex % STAGE_METADATA.length) + STAGE_METADATA.length) % STAGE_METADATA.length;
  const meta = STAGE_METADATA[idx];
  const roadMap = new Map<string, number>();
  const hiddenTiles = new Set<string>();
  const obstacles: ObstacleDef[] = [];
  const icePatches: IcePatchDef[] = [];
  const pickups: PickupDef[] = [];
  const iceCoords: Array<[number, number, number?]> = [];

  let spawnGx = 15;
  let spawnGz = 25;
  const spawnYaw = Math.PI; // facing -Z

  if (idx === 0) {
    addRoadRect(roadMap, 13, 6, 17, 27, 1);
    addRoadRect(roadMap, 6, 6, 25, 9, 1);
    addRoadRect(roadMap, 6, 23, 25, 26, 1);
    addRoadRect(roadMap, 5, 6, 8, 26, 1);
    addRoadRect(roadMap, 23, 6, 26, 26, 1);
    addRoadRect(roadMap, 9, 14, 22, 17, 2);

    addRoadRect(roadMap, 14, 10, 16, 13, 2);
    addRoadRect(roadMap, 6, 11, 7, 19, 2);
    addRoadRect(roadMap, 24, 11, 25, 19, 2);
    addRoadRect(roadMap, 10, 7, 12, 8, 2);
    addRoadRect(roadMap, 19, 24, 21, 25, 2);

    const cabinCoords: Array<[number, number, number, number]> = [
      [2, 11, Math.PI / 2, 0],
      [2, 20, Math.PI / 2, 1],
      [29, 11, -Math.PI / 2, 1],
      [29, 20, -Math.PI / 2, 0],
      [11, 3, 0, 0],
      [20, 3, 0, 1],
      [11, 11, 0, 1],
      [20, 20, Math.PI, 0],
    ];
    cabinCoords.forEach(([gx, gz, rot, variant], i) => {
      const p = cellToWorld(gx, gz);
      obstacles.push({
        id: `cabin-${i}`,
        kind: 'cabin',
        x: p.x,
        z: p.z,
        radius: 2.35,
        rotation: rot,
        scale: 1,
        variant,
        destructible: false,
        destroyed: false,
        hp: CABIN_MAX_HP,
        maxHp: CABIN_MAX_HP,
      });
    });

    const snowmen: Array<[number, number]> = [
      [10, 20],
      [21, 11],
      [3, 6],
      [12, 18],
      [19, 13],
    ];
    snowmen.forEach(([gx, gz], i) => {
      const p = cellToWorld(gx, gz);
      obstacles.push({
        id: `snowman-${i}`,
        kind: 'snowman',
        x: p.x,
        z: p.z,
        radius: 0.75,
        rotation: i * 1.1,
        scale: 1,
        variant: i,
        destructible: true,
        destroyed: false,
      });
    });

    const pickupCoords: Array<[number, number, 'cocoa' | 'starflake']> = [
      [15, 12, 'cocoa'],
      [6, 15, 'starflake'],
      [25, 15, 'cocoa'],
      [15, 7, 'starflake'],
    ];
    pickupCoords.forEach(([gx, gz, kind], i) => {
      const p = cellToWorld(gx, gz);
      pickups.push({ id: `pickup-${i}`, x: p.x, z: p.z, collected: false, kind });
    });

    addHiddenPockets(
      roadMap,
      hiddenTiles,
      [
        [8, 10],
        [8, 11],
        [8, 12],
        [9, 13],
        [17, 18],
        [17, 19],
        [17, 20],
        [18, 18],
        [27, 10],
        [27, 12],
        [27, 19],
        [27, 21],
      ],
      obstacles,
    );
    iceCoords.push([15, 7, 1.85], [7, 15, 1.85]);
  } else if (idx === 1) {
    addRoadRect(roadMap, 10, 10, 21, 21, 1);
    addRoadRect(roadMap, 13, 13, 18, 18, 2);
    addRoadRect(roadMap, 14, 4, 17, 28, 1);
    addRoadRect(roadMap, 4, 14, 27, 17, 1);
    addRoadRect(roadMap, 5, 5, 26, 7, 2);
    addRoadRect(roadMap, 5, 24, 26, 27, 1);
    addRoadRect(roadMap, 5, 5, 7, 27, 1);
    addRoadRect(roadMap, 24, 5, 27, 27, 2);
    addRoadRect(roadMap, 14, 15, 17, 16, 3);

    spawnGx = 15;
    spawnGz = 25;

    const cabinCoords: Array<[number, number, number, number]> = [
      [2, 9, Math.PI / 2, 0],
      [2, 22, Math.PI / 2, 1],
      [29, 9, -Math.PI / 2, 1],
      [29, 22, -Math.PI / 2, 0],
      [9, 2, 0, 1],
      [22, 2, 0, 0],
      [9, 29, Math.PI, 0],
      [22, 29, Math.PI, 1],
    ];
    cabinCoords.forEach(([gx, gz, rot, variant], i) => {
      const p = cellToWorld(gx, gz);
      obstacles.push({
        id: `cabin-${i}`,
        kind: 'cabin',
        x: p.x,
        z: p.z,
        radius: 2.35,
        rotation: rot,
        scale: 1,
        variant,
        destructible: false,
        destroyed: false,
        hp: CABIN_MAX_HP,
        maxHp: CABIN_MAX_HP,
      });
    });

    const props: Array<[number, number, 'snowman' | 'boulder']> = [
      [9, 9, 'snowman'],
      [22, 9, 'boulder'],
      [9, 22, 'boulder'],
      [22, 22, 'snowman'],
    ];
    props.forEach(([gx, gz, kind], i) => {
      const p = cellToWorld(gx, gz);
      obstacles.push({
        id: `prop-${i}`,
        kind,
        x: p.x,
        z: p.z,
        radius: kind === 'boulder' ? 0.95 : 0.75,
        rotation: i * 0.9,
        scale: 1,
        variant: i,
        destructible: true,
        destroyed: false,
      });
    });

    const pickupCoords: Array<[number, number, 'cocoa' | 'starflake']> = [
      [15, 15, 'starflake'],
      [6, 6, 'cocoa'],
      [25, 6, 'starflake'],
      [25, 25, 'cocoa'],
      [6, 25, 'starflake'],
    ];
    pickupCoords.forEach(([gx, gz, kind], i) => {
      const p = cellToWorld(gx, gz);
      pickups.push({ id: `pickup-${i}`, x: p.x, z: p.z, collected: false, kind });
    });

    addHiddenPockets(
      roadMap,
      hiddenTiles,
      [
        [8, 4],
        [10, 4],
        [21, 4],
        [23, 4],
        [4, 8],
        [4, 10],
        [4, 21],
        [4, 23],
        [28, 7],
        [28, 11],
        [28, 20],
        [28, 24],
      ],
      obstacles,
    );
    iceCoords.push([15, 11, 2.0], [6, 15, 1.9], [25, 15, 1.9]);
  } else if (idx === 2) {
    addRoadRect(roadMap, 5, 22, 26, 26, 2);
    addRoadRect(roadMap, 22, 13, 26, 25, 2);
    addRoadRect(roadMap, 5, 13, 25, 17, 3);
    addRoadRect(roadMap, 5, 5, 9, 16, 2);
    addRoadRect(roadMap, 6, 5, 26, 9, 2);
    addRoadRect(roadMap, 13, 10, 18, 21, 1);
    addRoadRect(roadMap, 14, 14, 17, 16, 3);

    spawnGx = 15;
    spawnGz = 24;

    const cabinCoords: Array<[number, number, number, number]> = [
      [2, 20, Math.PI / 2, 1],
      [29, 20, -Math.PI / 2, 0],
      [29, 7, -Math.PI / 2, 1],
      [2, 7, Math.PI / 2, 0],
      [15, 2, 0, 1],
      [11, 19, 0, 0],
      [20, 11, Math.PI, 1],
    ];
    cabinCoords.forEach(([gx, gz, rot, variant], i) => {
      const p = cellToWorld(gx, gz);
      obstacles.push({
        id: `cabin-${i}`,
        kind: 'cabin',
        x: p.x,
        z: p.z,
        radius: 2.35,
        rotation: rot,
        scale: 1,
        variant,
        destructible: false,
        destroyed: false,
        hp: CABIN_MAX_HP,
        maxHp: CABIN_MAX_HP,
      });
    });

    const boulders: Array<[number, number]> = [
      [11, 11],
      [20, 19],
      [3, 14],
      [28, 14],
    ];
    boulders.forEach(([gx, gz], i) => {
      const p = cellToWorld(gx, gz);
      obstacles.push({
        id: `boulder-${i}`,
        kind: 'boulder',
        x: p.x,
        z: p.z,
        radius: 0.95,
        rotation: i * 1.4,
        scale: 1.05,
        variant: i,
        destructible: true,
        destroyed: false,
      });
    });

    const pickupCoords: Array<[number, number, 'cocoa' | 'starflake']> = [
      [24, 15, 'starflake'],
      [7, 15, 'cocoa'],
      [16, 7, 'starflake'],
      [7, 24, 'cocoa'],
      [24, 7, 'starflake'],
    ];
    pickupCoords.forEach(([gx, gz, kind], i) => {
      const p = cellToWorld(gx, gz);
      pickups.push({ id: `pickup-${i}`, x: p.x, z: p.z, collected: false, kind });
    });

    addHiddenPockets(
      roadMap,
      hiddenTiles,
      [
        [8, 18],
        [8, 19],
        [8, 20],
        [9, 18],
        [17, 10],
        [17, 11],
        [18, 9],
        [19, 9],
        [14, 4],
        [15, 4],
        [16, 4],
      ],
      obstacles,
    );
    iceCoords.push([15, 15, 2.15], [7, 7, 2.0], [24, 24, 2.0]);
  } else if (idx === 3) {
    // Stage 3: Autopista Congelada (dual highway lanes + stranded cars + black ice)
    addRoadRect(roadMap, 5, 4, 10, 27, 1);
    addRoadRect(roadMap, 21, 4, 26, 27, 1);
    addRoadRect(roadMap, 13, 4, 18, 27, 2);
    addRoadRect(roadMap, 5, 4, 26, 8, 2);
    addRoadRect(roadMap, 5, 23, 26, 27, 1);
    addRoadRect(roadMap, 5, 14, 26, 17, 2);
    addRoadRect(roadMap, 14, 10, 17, 13, 3);

    spawnGx = 15;
    spawnGz = 25;

    const cabinCoords: Array<[number, number, number, number]> = [
      [2, 11, Math.PI / 2, 0],
      [29, 11, -Math.PI / 2, 1],
      [2, 20, Math.PI / 2, 1],
      [29, 20, -Math.PI / 2, 0],
    ];
    cabinCoords.forEach(([gx, gz, rot, variant], i) => {
      const p = cellToWorld(gx, gz);
      obstacles.push({
        id: `cabin-${i}`,
        kind: 'cabin',
        x: p.x,
        z: p.z,
        radius: 2.35,
        rotation: rot,
        scale: 1,
        variant,
        destructible: false,
        destroyed: false,
        hp: CABIN_MAX_HP,
        maxHp: CABIN_MAX_HP,
      });
    });

    const carCoords: Array<[number, number, number, number]> = [
      [7, 10, 0.08, 0],
      [9, 20, -0.1, 1],
      [22, 11, Math.PI + 0.12, 2],
      [25, 20, Math.PI - 0.06, 0],
      [16, 11, 0.18, 1],
      [11, 6, Math.PI / 2, 2],
    ];
    carCoords.forEach(([gx, gz, rot, variant], i) => {
      const p = cellToWorld(gx, gz);
      obstacles.push({
        id: `highway-car-${i}`,
        kind: 'car',
        x: p.x,
        z: p.z,
        radius: 1.42,
        rotation: rot,
        scale: 1,
        variant,
        destructible: false,
      });
    });

    const props: Array<[number, number, 'boulder' | 'snowman']> = [
      [12, 19, 'boulder'],
      [19, 19, 'boulder'],
      [12, 10, 'snowman'],
      [19, 10, 'snowman'],
    ];
    props.forEach(([gx, gz, kind], i) => {
      const p = cellToWorld(gx, gz);
      obstacles.push({
        id: `hw-prop-${i}`,
        kind,
        x: p.x,
        z: p.z,
        radius: kind === 'boulder' ? 0.92 : 0.75,
        rotation: i * 0.8,
        scale: 1,
        variant: i,
        destructible: true,
        destroyed: false,
      });
    });

    const pickupCoords: Array<[number, number, 'cocoa' | 'starflake']> = [
      [7, 15, 'starflake'],
      [24, 15, 'cocoa'],
      [15, 6, 'starflake'],
      [7, 25, 'cocoa'],
      [24, 6, 'starflake'],
    ];
    pickupCoords.forEach(([gx, gz, kind], i) => {
      const p = cellToWorld(gx, gz);
      pickups.push({ id: `pickup-${i}`, x: p.x, z: p.z, collected: false, kind });
    });

    addHiddenPockets(
      roadMap,
      hiddenTiles,
      [
        [11, 20],
        [11, 21],
        [20, 20],
        [20, 21],
        [11, 9],
        [11, 10],
        [20, 9],
        [20, 10],
        [15, 3],
        [16, 3],
      ],
      obstacles,
    );
    iceCoords.push([7, 13, 2.2], [24, 13, 2.2], [15, 16, 2.1], [7, 22, 2.0], [23, 6, 2.0]);
  } else if (idx === 4) {
    // Stage 4: Plaza Navideña (evening lights, narrow festive market alleys, rich hidden pockets)
    addRoadRect(roadMap, 9, 9, 22, 22, 2);
    addRoadRect(roadMap, 13, 5, 18, 27, 1);
    addRoadRect(roadMap, 5, 13, 27, 18, 1);
    addRoadRect(roadMap, 5, 5, 26, 7, 2);
    addRoadRect(roadMap, 5, 24, 26, 26, 1);
    addRoadRect(roadMap, 5, 5, 7, 26, 2);
    addRoadRect(roadMap, 24, 5, 26, 26, 2);
    addRoadRect(roadMap, 14, 14, 17, 17, 3);

    spawnGx = 15;
    spawnGz = 25;

    const cabinCoords: Array<[number, number, number, number]> = [
      [2, 10, Math.PI / 2, 0],
      [2, 21, Math.PI / 2, 1],
      [29, 10, -Math.PI / 2, 1],
      [29, 21, -Math.PI / 2, 0],
      [10, 2, 0, 1],
      [21, 2, 0, 0],
      [11, 11, Math.PI / 4, 0],
      [20, 20, -Math.PI * 0.75, 1],
    ];
    cabinCoords.forEach(([gx, gz, rot, variant], i) => {
      const p = cellToWorld(gx, gz);
      obstacles.push({
        id: `cabin-${i}`,
        kind: 'cabin',
        x: p.x,
        z: p.z,
        radius: 2.3,
        rotation: rot,
        scale: 0.96,
        variant,
        destructible: false,
        destroyed: false,
        hp: CABIN_MAX_HP,
        maxHp: CABIN_MAX_HP,
      });
    });

    const props: Array<[number, number, 'snowman' | 'boulder']> = [
      [9, 19, 'snowman'],
      [22, 12, 'snowman'],
      [12, 22, 'snowman'],
      [19, 9, 'snowman'],
      [4, 15, 'boulder'],
      [27, 15, 'boulder'],
    ];
    props.forEach(([gx, gz, kind], i) => {
      const p = cellToWorld(gx, gz);
      obstacles.push({
        id: `xmas-prop-${i}`,
        kind,
        x: p.x,
        z: p.z,
        radius: kind === 'boulder' ? 0.92 : 0.75,
        rotation: i * 1.1,
        scale: 1,
        variant: i,
        destructible: true,
        destroyed: false,
      });
    });

    const pickupCoords: Array<[number, number, 'cocoa' | 'starflake']> = [
      [15, 15, 'starflake'],
      [6, 15, 'cocoa'],
      [25, 15, 'cocoa'],
      [15, 6, 'starflake'],
      [6, 6, 'starflake'],
    ];
    pickupCoords.forEach(([gx, gz, kind], i) => {
      const p = cellToWorld(gx, gz);
      pickups.push({ id: `pickup-${i}`, x: p.x, z: p.z, collected: false, kind });
    });

    addHiddenPockets(
      roadMap,
      hiddenTiles,
      [
        [8, 8],
        [8, 9],
        [23, 8],
        [23, 9],
        [8, 22],
        [8, 23],
        [23, 22],
        [23, 23],
        [15, 4],
        [16, 4],
        [4, 14],
        [4, 16],
        [27, 14],
        [27, 16],
      ],
      obstacles,
    );
    iceCoords.push([15, 10, 2.0], [10, 15, 1.9], [21, 15, 1.9], [15, 20, 1.9]);
  } else {
    // Stage 5: Cráter Lunar (crater loop, lunar boulders, low gravity, dark starfield)
    addRoadRect(roadMap, 6, 6, 25, 9, 2);
    addRoadRect(roadMap, 6, 22, 25, 26, 1);
    addRoadRect(roadMap, 6, 6, 9, 25, 2);
    addRoadRect(roadMap, 22, 6, 25, 25, 2);
    addRoadRect(roadMap, 12, 12, 19, 19, 3);
    addRoadRect(roadMap, 14, 6, 17, 26, 2);
    addRoadRect(roadMap, 6, 14, 25, 17, 2);

    spawnGx = 15;
    spawnGz = 25;

    const cabinCoords: Array<[number, number, number, number]> = [
      [2, 15, Math.PI / 2, 0],
      [29, 15, -Math.PI / 2, 1],
      [15, 2, 0, 1],
      [11, 20, Math.PI, 0],
      [20, 11, 0, 1],
    ];
    cabinCoords.forEach(([gx, gz, rot, variant], i) => {
      const p = cellToWorld(gx, gz);
      obstacles.push({
        id: `cabin-${i}`,
        kind: 'cabin',
        x: p.x,
        z: p.z,
        radius: 2.3,
        rotation: rot,
        scale: 0.98,
        variant,
        destructible: false,
        destroyed: false,
        hp: CABIN_MAX_HP,
        maxHp: CABIN_MAX_HP,
      });
    });

    const boulders: Array<[number, number]> = [
      [11, 11],
      [20, 20],
      [11, 19],
      [20, 10],
      [4, 8],
      [27, 8],
      [4, 23],
      [27, 23],
    ];
    boulders.forEach(([gx, gz], i) => {
      const p = cellToWorld(gx, gz);
      obstacles.push({
        id: `lunar-rock-${i}`,
        kind: 'boulder',
        x: p.x,
        z: p.z,
        radius: 0.95,
        rotation: i * 1.25,
        scale: 1.05 + (i % 2) * 0.14,
        variant: i,
        destructible: true,
        destroyed: false,
      });
    });

    const pickupCoords: Array<[number, number, 'cocoa' | 'starflake']> = [
      [15, 15, 'starflake'],
      [7, 15, 'starflake'],
      [24, 15, 'cocoa'],
      [15, 7, 'starflake'],
      [8, 8, 'cocoa'],
    ];
    pickupCoords.forEach(([gx, gz, kind], i) => {
      const p = cellToWorld(gx, gz);
      pickups.push({ id: `pickup-${i}`, x: p.x, z: p.z, collected: false, kind });
    });

    addHiddenPockets(
      roadMap,
      hiddenTiles,
      [
        [5, 11],
        [5, 12],
        [26, 11],
        [26, 12],
        [10, 21],
        [10, 20],
        [21, 10],
        [21, 11],
        [14, 4],
        [16, 4],
      ],
      obstacles,
    );
    iceCoords.push([15, 15, 2.3], [7, 10, 2.0], [24, 10, 2.0], [7, 20, 1.9], [24, 20, 1.9]);
  }

  // Streetlamps along road edges (destructible urban furniture!)
  const lampCandidates: Array<[number, number]> = [
    [12, 22],
    [18, 22],
    [12, 10],
    [18, 10],
    [4, 13],
    [27, 13],
    [4, 21],
    [27, 21],
    [12, 18],
    [18, 18],
  ];
  lampCandidates.forEach(([gx, gz], i) => {
    if (!roadMap.has(keyOf(gx, gz))) {
      const p = cellToWorld(gx, gz);
      const tooClose = obstacles.some(
        (o) => Math.hypot(o.x - p.x, o.z - p.z) < o.radius + 1.05,
      );
      if (!tooClose) {
        obstacles.push({
          id: `lamp-${i}`,
          kind: 'lamp',
          x: p.x,
          z: p.z,
          radius: 0.48,
          rotation: 0,
          scale: 1,
          variant: i % 2,
          destructible: true,
          destroyed: false,
        });
      }
    }
  });

  // Ring of snow-dusted pine trees (or moon rocks in Lunar Crater)
  let pineId = 0;
  for (let gx = 0; gx < GRID_SIZE; gx += 2) {
    for (let gz = 0; gz < GRID_SIZE; gz += 2) {
      const isOuterRing = gx <= 2 || gx >= GRID_SIZE - 3 || gz <= 2 || gz >= GRID_SIZE - 3;
      const hash = ((gx * 73856093) ^ (gz * 19349663) ^ (idx * 83492791)) >>> 0;
      const wantInnerTree = !isOuterRing && hash % 7 === 0;
      if (!isOuterRing && !wantInnerTree) continue;

      let nearRoad = false;
      for (let dx = -1; dx <= 1 && !nearRoad; dx++) {
        for (let dz = -1; dz <= 1 && !nearRoad; dz++) {
          if (roadMap.has(keyOf(gx + dx, gz + dz))) nearRoad = true;
        }
      }
      if (nearRoad) continue;

      const p = cellToWorld(gx, gz);
      const jitterX = ((hash % 100) / 100 - 0.5) * 0.55;
      const jitterZ = (((hash >> 8) % 100) / 100 - 0.5) * 0.55;
      const px = p.x + jitterX;
      const pz = p.z + jitterZ;

      const overlaps = obstacles.some(
        (o) => Math.hypot(o.x - px, o.z - pz) < o.radius + 1.15,
      );
      if (overlaps) continue;

      const perimeterKind = meta.biome === 'lunar' ? 'boulder' : 'pine';
      obstacles.push({
        id: `${perimeterKind}-${pineId++}`,
        kind: perimeterKind,
        x: px,
        z: pz,
        radius: perimeterKind === 'boulder' ? 0.92 : 0.72,
        rotation: ((hash % 360) * Math.PI) / 180,
        scale: 0.85 + ((hash >> 4) % 35) / 100,
        variant: hash % 3,
        destructible: true,
        destroyed: false,
      });
    }
  }

  const spawnWorld = cellToWorld(spawnGx, spawnGz);
  addIcePatchCoords(icePatches, `stage-${idx}`, iceCoords, obstacles, spawnWorld.x, spawnWorld.z);

  const snowCells: SnowCell[] = [];
  const roadTiles = new Set<string>();
  let index = 0;
  for (const [k, depth] of roadMap.entries()) {
    roadTiles.add(k);
    const [gxStr, gzStr] = k.split(',');
    const gx = Number(gxStr);
    const gz = Number(gzStr);
    if (Math.abs(gx - spawnGx) <= 1 && gz >= spawnGz - 1 && gz <= spawnGz + 1) {
      continue;
    }
    const pos = cellToWorld(gx, gz);
    if (obstacles.some((o) => !o.destructible && Math.hypot(pos.x - o.x, pos.z - o.z) < o.radius + 0.5)) {
      continue;
    }
    snowCells.push({
      index: index++,
      gx,
      gz,
      x: pos.x,
      z: pos.z,
      initialDepth: depth,
      depth,
      visualHeight: 0.22 + depth * 0.14,
      cleared: false,
      hidden: hiddenTiles.has(k),
    });
  }

  return {
    id: idx,
    name: meta.name,
    subtitle: meta.subtitle,
    biome: meta.biome,
    difficulty: meta.difficulty,
    difficultyLabel: meta.difficultyLabel,
    targetPercent: meta.targetPercent,
    maxDestructionPercent: meta.maxDestructionPercent,
    daylightDuration: meta.daylightDuration,
    initialTimeOffset: meta.initialTimeOffset,
    gravityScale: meta.gravityScale,
    gridSize: GRID_SIZE,
    cellSize: CELL_SIZE,
    spawnX: spawnWorld.x,
    spawnZ: spawnWorld.z,
    spawnYaw,
    roadTiles,
    snowCells,
    obstacles,
    icePatches,
    pickups,
  };
}

export function createInitialCombo(maxTimer = 3.4): ComboState {
  return {
    streak: 0,
    multiplier: 1,
    timer: 0,
    maxTimer,
    bestMultiplier: 1,
  };
}

export function computeComboMultiplier(streak: number): number {
  if (streak >= 55) return 8;
  if (streak >= 38) return 6;
  if (streak >= 25) return 5;
  if (streak >= 16) return 4;
  if (streak >= 9) return 3;
  if (streak >= 4) return 2;
  return 1;
}

export function stepCombo(
  combo: ComboState,
  dt: number,
  cellsClearedNow: number,
  maxComboDuration: number,
): { combo: ComboState; tieredUp: boolean } {
  let streak = combo.streak;
  let timer = combo.timer;
  let multiplier = combo.multiplier;
  let bestMultiplier = combo.bestMultiplier;
  let tieredUp = false;

  if (cellsClearedNow > 0) {
    streak += cellsClearedNow;
    timer = maxComboDuration;
    const nextMult = computeComboMultiplier(streak);
    if (nextMult > multiplier) {
      tieredUp = true;
    }
    multiplier = nextMult;
    bestMultiplier = Math.max(bestMultiplier, multiplier);
  } else if (timer > 0) {
    timer = Math.max(0, timer - dt);
    if (timer === 0) {
      streak = 0;
      multiplier = 1;
    }
  }

  return {
    combo: {
      streak,
      multiplier,
      timer,
      maxTimer: maxComboDuration,
      bestMultiplier,
    },
    tieredUp,
  };
}

export function computeSpeedCollisionPenalty(
  basePenalty: number,
  impactSpeed = 0,
): { pointsLost: number; isHighSpeed: boolean; speedMultiplier: number } {
  const absSpeed = Math.abs(impactSpeed);
  if (absSpeed < HIGH_SPEED_COLLISION_THRESHOLD) {
    return { pointsLost: basePenalty, isHighSpeed: false, speedMultiplier: 1 };
  }
  const excess = Math.min(1, (absSpeed - HIGH_SPEED_COLLISION_THRESHOLD) / 5.5);
  const speedMultiplier = 1.5 + excess * 0.75;
  const pointsLost = Math.round((basePenalty * speedMultiplier) / 5) * 5;
  return { pointsLost, isHighSpeed: true, speedMultiplier };
}

export function getPropSpanishLabel(kind: ObstacleDef['kind']): string {
  switch (kind) {
    case 'cabin':
      return 'Cabaña';
    case 'car':
      return 'Auto Varado';
    case 'lamp':
      return 'Farol';
    case 'boulder':
      return 'Roca';
    case 'pine':
      return 'Pino';
    case 'snowman':
      return 'Muñeco de nieve';
    case 'fence':
      return 'Valla';
  }
}

export function applyDestructionPenalty(
  score: number,
  combo: ComboState,
  destroyedNowCount: number,
  impactSpeed = 0,
): {
  score: number;
  combo: ComboState;
  pointsLost: number;
  isHighSpeed: boolean;
  speedMultiplier: number;
} {
  if (destroyedNowCount <= 0) {
    return { score, combo, pointsLost: 0, isHighSpeed: false, speedMultiplier: 1 };
  }
  const basePenalty = DESTRUCTION_SCORE_PENALTY * destroyedNowCount;
  const scaled = computeSpeedCollisionPenalty(basePenalty, impactSpeed);
  const nextScore = Math.max(0, score - scaled.pointsLost);
  const resetCombo: ComboState = {
    streak: 0,
    multiplier: 1,
    timer: 0,
    maxTimer: combo.maxTimer,
    bestMultiplier: combo.bestMultiplier,
  };
  return {
    score: nextScore,
    combo: resetCombo,
    pointsLost: scaled.pointsLost,
    isHighSpeed: scaled.isHighSpeed,
    speedMultiplier: scaled.speedMultiplier,
  };
}

export function applyCabinCollisionPenalty(
  score: number,
  impactSpeed = 0,
): {
  score: number;
  pointsLost: number;
  isHighSpeed: boolean;
  speedMultiplier: number;
} {
  const scaled = computeSpeedCollisionPenalty(CABIN_HIT_SCORE_PENALTY, impactSpeed);
  const nextScore = Math.max(0, score - scaled.pointsLost);
  return {
    score: nextScore,
    pointsLost: scaled.pointsLost,
    isHighSpeed: scaled.isHighSpeed,
    speedMultiplier: scaled.speedMultiplier,
  };
}

export function applyCarCollisionPenalty(
  score: number,
  combo: ComboState,
  impactSpeed = 0,
): {
  score: number;
  combo: ComboState;
  pointsLost: number;
  isHighSpeed: boolean;
  speedMultiplier: number;
} {
  const scaled = computeSpeedCollisionPenalty(CAR_HIT_SCORE_PENALTY, impactSpeed);
  const nextScore = Math.max(0, score - scaled.pointsLost);
  const resetCombo: ComboState = {
    streak: 0,
    multiplier: 1,
    timer: 0,
    maxTimer: combo.maxTimer,
    bestMultiplier: combo.bestMultiplier,
  };
  return {
    score: nextScore,
    combo: resetCombo,
    pointsLost: scaled.pointsLost,
    isHighSpeed: scaled.isHighSpeed,
    speedMultiplier: scaled.speedMultiplier,
  };
}

export function computeCollisionVehicleDamage(
  kind: ObstacleDef['kind'] | 'boundary',
  impactSpeed = 0,
): number {
  const absSpeed = Math.abs(impactSpeed);
  const speedScale =
    absSpeed >= HIGH_SPEED_COLLISION_THRESHOLD
      ? 1.45 + Math.min(0.45, (absSpeed - HIGH_SPEED_COLLISION_THRESHOLD) / 8)
      : 0.85 + Math.min(0.35, absSpeed / 12);

  let baseDamage = 9;
  if (kind === 'cabin') baseDamage = 15;
  else if (kind === 'car') baseDamage = 14;
  else if (kind === 'boulder') baseDamage = 12;
  else if (kind === 'lamp' || kind === 'pine') baseDamage = 10;
  else if (kind === 'snowman') baseDamage = 7;
  else if (kind === 'boundary') baseDamage = 6;

  return Math.max(4, Math.round(baseDamage * speedScale));
}

export function damageCabinObstacle(
  cabin: ObstacleDef,
  impactSpeed: number,
  score: number,
  combo: ComboState,
): {
  damage: number;
  remainingHp: number;
  maxHp: number;
  hpPercent: number;
  destroyed: boolean;
  score: number;
  combo: ComboState;
  pointsLost: number;
  isHighSpeed: boolean;
} {
  const maxHp = Math.max(1, cabin.maxHp ?? CABIN_MAX_HP);
  const currentHp = cabin.hp ?? maxHp;
  const absSpeed = Math.abs(impactSpeed);
  const damage =
    absSpeed >= HIGH_SPEED_COLLISION_THRESHOLD
      ? Math.min(58, Math.round(38 + (absSpeed - HIGH_SPEED_COLLISION_THRESHOLD) * 3.5))
      : Math.max(24, Math.round(24 + absSpeed * 2.2));

  const remainingHp = Math.max(0, currentHp - damage);
  cabin.hp = remainingHp;
  const hpPercent = Math.round((remainingHp / maxHp) * 100);

  if (remainingHp <= 0) {
    cabin.destroyed = true;
    const scaled = computeSpeedCollisionPenalty(CABIN_DESTROY_SCORE_PENALTY, impactSpeed);
    const nextScore = Math.max(0, score - scaled.pointsLost);
    const resetCombo: ComboState = {
      streak: 0,
      multiplier: 1,
      timer: 0,
      maxTimer: combo.maxTimer,
      bestMultiplier: combo.bestMultiplier,
    };
    return {
      damage,
      remainingHp: 0,
      maxHp,
      hpPercent: 0,
      destroyed: true,
      score: nextScore,
      combo: resetCombo,
      pointsLost: scaled.pointsLost,
      isHighSpeed: scaled.isHighSpeed,
    };
  }

  const pen = applyCabinCollisionPenalty(score, impactSpeed);
  return {
    damage,
    remainingHp,
    maxHp,
    hpPercent,
    destroyed: false,
    score: pen.score,
    combo,
    pointsLost: pen.pointsLost,
    isHighSpeed: pen.isHighSpeed,
  };
}

export function getDestructionProgress(obstacles: ObstacleDef[]): {
  destroyedCount: number;
  totalDestructible: number;
  destructionPercent: number;
} {
  let totalDestructible = 0;
  let destroyedCount = 0;
  let totalWeight = 0;
  let destroyedWeight = 0;
  for (let i = 0; i < obstacles.length; i++) {
    const obs = obstacles[i];
    const isMultiHitCabin = obs.kind === 'cabin' && (obs.maxHp ?? 0) > 0;
    if (!obs.destructible && !isMultiHitCabin) continue;
    const weight = isMultiHitCabin ? 12 : 1;
    totalDestructible++;
    totalWeight += weight;
    if (obs.destroyed) {
      destroyedCount++;
      destroyedWeight += weight;
    }
  }
  if (totalWeight === 0) {
    return { destroyedCount: 0, totalDestructible: 0, destructionPercent: 0 };
  }
  const destructionPercent = Math.round((destroyedWeight / totalWeight) * 100);
  return { destroyedCount, totalDestructible, destructionPercent };
}

export function computeStarRating(
  destructionPercent: number,
  maxDestructionPercent = MAX_DESTRUCTION_PERCENT,
  isDefeat = false,
): number {
  if (isDefeat || destructionPercent >= maxDestructionPercent) return 0;
  if (destructionPercent <= 5) return 3;
  if (destructionPercent <= 15) return 2;
  return 1;
}

export interface PlowSweepResult {
  clearedCells: SnowCell[];
  damagedCells: SnowCell[];
  heavyDriftCleared: boolean;
  hiddenClearedCount: number;
  coinsEarned: number;
  scoreEarned: number;
}

export function sweepSnowCells(
  snowCells: SnowCell[],
  truckX: number,
  truckZ: number,
  truckYaw: number,
  stats: TruckStats,
  comboMultiplier: number,
  heaterLevel: number,
  weakPlowCanCut = true,
): PlowSweepResult {
  const fwdX = Math.sin(truckYaw);
  const fwdZ = Math.cos(truckYaw);
  const rightX = Math.cos(truckYaw);
  const rightZ = -Math.sin(truckYaw);

  const bladeCenterDist = 1.48;
  const bladeX = truckX + fwdX * bladeCenterDist;
  const bladeZ = truckZ + fwdZ * bladeCenterDist;

  const clearedCells: SnowCell[] = [];
  const damagedCells: SnowCell[] = [];
  let heavyDriftCleared = false;
  let hiddenClearedCount = 0;
  let baseCoins = 0;
  let baseScore = 0;

  const halfW = stats.bladeHalfWidth;
  const halfReach = stats.bladeReach;
  const heatR = stats.heatRadius;
  const maxCheckDist = Math.max(halfW + 1.2, heatR + 1.2) + 1.0;

  for (let i = 0; i < snowCells.length; i++) {
    const cell = snowCells[i];
    if (cell.cleared) continue;

    const dx = cell.x - bladeX;
    const dz = cell.z - bladeZ;
    if (Math.abs(dx) > maxCheckDist || Math.abs(dz) > maxCheckDist) continue;

    const localFwd = dx * fwdX + dz * fwdZ;
    const localRight = dx * rightX + dz * rightZ;

    const inBlade =
      Math.abs(localRight) <= halfW + CELL_SIZE * 0.42 &&
      localFwd >= -1.1 &&
      localFwd <= halfReach + CELL_SIZE * 0.35;

    const distToBlade = Math.hypot(dx, dz);
    const inHeatAura = heatR > 0 && distToBlade <= heatR;

    if (!inBlade && !inHeatAura) continue;

    // Snowmobile skims over medium/deep snow unless melted by Borde Térmico, and struggles to shave light snow
    if (stats.weakPlow && !inHeatAura) {
      if (cell.depth >= 2) continue;
      if (!weakPlowCanCut) continue;
    }

    const baseBladePower = 1 + (heaterLevel >= 2 ? 1 : 0) + (heaterLevel >= 4 ? 1 : 0);
    const clearPower = inBlade
      ? stats.deepSnowBreaker
        ? Math.max(3, baseBladePower)
        : stats.weakPlow
        ? 1
        : baseBladePower
      : 1;
    cell.depth = Math.max(0, cell.depth - clearPower);

    if (cell.depth <= 0) {
      cell.cleared = true;
      clearedCells.push(cell);
      if (cell.initialDepth >= 2) {
        heavyDriftCleared = true;
      }
      const depthBonus = cell.initialDepth === 3 ? 6 : cell.initialDepth === 2 ? 4 : 2;
      baseCoins += depthBonus;
      baseScore += 12 * depthBonus;
      if (cell.hidden) {
        hiddenClearedCount++;
        baseCoins += 6;
        baseScore += 80;
      }
    } else {
      damagedCells.push(cell);
      baseScore += 4;
    }
  }

  const coinsEarned = Math.round(baseCoins * stats.coinMultiplier * (1 + (comboMultiplier - 1) * 0.25));
  const scoreEarned = Math.round(baseScore * comboMultiplier);

  return {
    clearedCells,
    damagedCells,
    heavyDriftCleared,
    hiddenClearedCount,
    coinsEarned,
    scoreEarned,
  };
}

export function resolveObstacleCollisions(
  x: number,
  z: number,
  truckRadius: number,
  obstacles: ObstacleDef[],
  worldLimit: number,
): {
  x: number;
  z: number;
  hitHard: boolean;
  hitCabin: ObstacleDef | null;
  hitCar: ObstacleDef | null;
  destroyedObstacles: ObstacleDef[];
} {
  let nx = Math.max(-worldLimit, Math.min(worldLimit, x));
  let nz = Math.max(-worldLimit, Math.min(worldLimit, z));
  let hitHard = nx !== x || nz !== z;
  let hitCabin: ObstacleDef | null = null;
  let hitCar: ObstacleDef | null = null;
  const destroyedObstacles: ObstacleDef[] = [];

  for (let i = 0; i < obstacles.length; i++) {
    const obs = obstacles[i];
    if (obs.destroyed) continue;
    const minDist = truckRadius + obs.radius;
    const dx = nx - obs.x;
    const dz = nz - obs.z;
    const distSq = dx * dx + dz * dz;
    if (distSq < minDist * minDist && distSq > 1e-6) {
      if (obs.destructible) {
        obs.destroyed = true;
        destroyedObstacles.push(obs);
      } else {
        const dist = Math.sqrt(distSq);
        const push = minDist - dist;
        nx += (dx / dist) * push;
        nz += (dz / dist) * push;
        if (push > 0.04) {
          hitHard = true;
          if (obs.kind === 'cabin') {
            hitCabin = obs;
          } else if (obs.kind === 'car') {
            hitCar = obs;
          }
        }
      }
    }
  }

  return { x: nx, z: nz, hitHard, hitCabin, hitCar, destroyedObstacles };
}

export function getStageProgress(snowCells: SnowCell[]): {
  clearedCount: number;
  totalCount: number;
  clearedPercent: number;
  hiddenClearedCount: number;
  hiddenTotalCount: number;
} {
  const totalCount = snowCells.length;
  if (totalCount === 0) {
    return {
      clearedCount: 0,
      totalCount: 0,
      clearedPercent: 100,
      hiddenClearedCount: 0,
      hiddenTotalCount: 0,
    };
  }
  let clearedCount = 0;
  let hiddenClearedCount = 0;
  let hiddenTotalCount = 0;
  for (let i = 0; i < totalCount; i++) {
    const c = snowCells[i];
    if (c.hidden) hiddenTotalCount++;
    if (c.cleared) {
      clearedCount++;
      if (c.hidden) hiddenClearedCount++;
    }
  }
  const clearedPercent = Math.round((clearedCount / totalCount) * 100);
  return {
    clearedCount,
    totalCount,
    clearedPercent,
    hiddenClearedCount,
    hiddenTotalCount,
  };
}

export function getStageCatalog(
  records: Record<number, StageRecord> = {},
): StageSummaryItem[] {
  return STAGE_METADATA.map((meta) => {
    const built = buildStage(meta.id);
    const hiddenSnowCount = built.snowCells.reduce((acc, c) => acc + (c.hidden ? 1 : 0), 0);
    const rec = records[meta.id];
    return {
      id: meta.id,
      name: meta.name,
      subtitle: meta.subtitle,
      biome: meta.biome,
      difficulty: meta.difficulty,
      difficultyLabel: meta.difficultyLabel,
      targetPercent: meta.targetPercent,
      daylightDuration: meta.daylightDuration,
      hiddenSnowCount,
      bestScore: rec?.bestScore ?? 0,
      bestStars: rec?.bestStars ?? 0,
      cleared: rec?.cleared ?? false,
    };
  });
}

export interface DaylightCycleState {
  progress: number; // 0 (morning) .. 1 (deep night)
  phaseId: LightPhaseId;
  phaseLabel: string;
  visibilityPercent: number;
  skyHex: number;
  fogDensity: number;
  dirColorHex: number;
  dirIntensity: number;
  dirElevation: number;
  dirOffsetX: number;
  dirOffsetZ: number;
  hemiSkyHex: number;
  hemiGroundHex: number;
  hemiIntensity: number;
  rimIntensity: number;
  envIntensity: number;
  exposure: number;
  headlightIntensity: number;
  headlightPoolOpacity: number;
  emissiveScale: number;
}

interface LightingStop {
  t: number;
  skyHex: number;
  fogDensity: number;
  dirColorHex: number;
  dirIntensity: number;
  dirElevation: number;
  dirOffsetX: number;
  dirOffsetZ: number;
  hemiSkyHex: number;
  hemiGroundHex: number;
  hemiIntensity: number;
  rimIntensity: number;
  envIntensity: number;
  exposure: number;
  headlightIntensity: number;
  headlightPoolOpacity: number;
  emissiveScale: number;
}

const LIGHTING_STOPS: LightingStop[] = [
  {
    t: 0.0, // Mañana invernal luminosa
    skyHex: 0xc9def2,
    fogDensity: 0.0115,
    dirColorHex: 0xffe5bd,
    dirIntensity: 2.05,
    dirElevation: 34,
    dirOffsetX: 22,
    dirOffsetZ: 20,
    hemiSkyHex: 0xdbeafe,
    hemiGroundHex: 0x5c7291,
    hemiIntensity: 0.85,
    rimIntensity: 0.55,
    envIntensity: 1.0,
    exposure: 1.12,
    headlightIntensity: 0,
    headlightPoolOpacity: 0,
    emissiveScale: 1.0,
  },
  {
    t: 0.3, // Atardecer dorado
    skyHex: 0xd49c8c,
    fogDensity: 0.014,
    dirColorHex: 0xff9e64,
    dirIntensity: 1.48,
    dirElevation: 21,
    dirOffsetX: 28,
    dirOffsetZ: 10,
    hemiSkyHex: 0xfdcbb5,
    hemiGroundHex: 0x4b4661,
    hemiIntensity: 0.56,
    rimIntensity: 0.4,
    envIntensity: 0.68,
    exposure: 1.04,
    headlightIntensity: 14,
    headlightPoolOpacity: 0.05,
    emissiveScale: 1.3,
  },
  {
    t: 0.62, // Crepúsculo azul profundo
    skyHex: 0x2c3b63,
    fogDensity: 0.0185,
    dirColorHex: 0x7b92d4,
    dirIntensity: 0.58,
    dirElevation: 17,
    dirOffsetX: 16,
    dirOffsetZ: -18,
    hemiSkyHex: 0x3b4d80,
    hemiGroundHex: 0x161f36,
    hemiIntensity: 0.28,
    rimIntensity: 0.2,
    envIntensity: 0.28,
    exposure: 0.94,
    headlightIntensity: 48,
    headlightPoolOpacity: 0.14,
    emissiveScale: 1.75,
  },
  {
    t: 1.0, // Noche cerrada
    skyHex: 0x090f1f,
    fogDensity: 0.0235,
    dirColorHex: 0x5c76b8,
    dirIntensity: 0.22,
    dirElevation: 26,
    dirOffsetX: -14,
    dirOffsetZ: -20,
    hemiSkyHex: 0x17223d,
    hemiGroundHex: 0x080c17,
    hemiIntensity: 0.12,
    rimIntensity: 0.1,
    envIntensity: 0.09,
    exposure: 0.85,
    headlightIntensity: 78,
    headlightPoolOpacity: 0.22,
    emissiveScale: 2.25,
  },
];

function lerpNum(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpHex(hexA: number, hexB: number, t: number): number {
  const rA = (hexA >> 16) & 0xff;
  const gA = (hexA >> 8) & 0xff;
  const bA = hexA & 0xff;
  const rB = (hexB >> 16) & 0xff;
  const gB = (hexB >> 8) & 0xff;
  const bB = hexB & 0xff;
  const r = Math.round(lerpNum(rA, rB, t));
  const g = Math.round(lerpNum(gA, gB, t));
  const b = Math.round(lerpNum(bA, bB, t));
  return (r << 16) | (g << 8) | b;
}

export function computeDaylightCycle(
  elapsedSeconds: number,
  cycleDuration = 75,
): DaylightCycleState {
  const safeDuration = Math.max(1, cycleDuration);
  const progress = Math.max(0, Math.min(1, elapsedSeconds / safeDuration));

  let phaseId: LightPhaseId = 'morning';
  let phaseLabel = 'Mañana';
  if (progress >= 0.8) {
    phaseId = 'night';
    phaseLabel = 'Noche';
  } else if (progress >= 0.5) {
    phaseId = 'twilight';
    phaseLabel = 'Crepúsculo';
  } else if (progress >= 0.22) {
    phaseId = 'sunset';
    phaseLabel = 'Atardecer';
  }

  let a = LIGHTING_STOPS[0];
  let b = LIGHTING_STOPS[LIGHTING_STOPS.length - 1];
  for (let i = 0; i < LIGHTING_STOPS.length - 1; i++) {
    if (progress >= LIGHTING_STOPS[i].t && progress <= LIGHTING_STOPS[i + 1].t) {
      a = LIGHTING_STOPS[i];
      b = LIGHTING_STOPS[i + 1];
      break;
    }
  }
  const span = Math.max(1e-5, b.t - a.t);
  const localT = Math.max(0, Math.min(1, (progress - a.t) / span));

  return {
    progress,
    phaseId,
    phaseLabel,
    visibilityPercent: Math.round(100 - progress * 75),
    skyHex: lerpHex(a.skyHex, b.skyHex, localT),
    fogDensity: lerpNum(a.fogDensity, b.fogDensity, localT),
    dirColorHex: lerpHex(a.dirColorHex, b.dirColorHex, localT),
    dirIntensity: lerpNum(a.dirIntensity, b.dirIntensity, localT),
    dirElevation: lerpNum(a.dirElevation, b.dirElevation, localT),
    dirOffsetX: lerpNum(a.dirOffsetX, b.dirOffsetX, localT),
    dirOffsetZ: lerpNum(a.dirOffsetZ, b.dirOffsetZ, localT),
    hemiSkyHex: lerpHex(a.hemiSkyHex, b.hemiSkyHex, localT),
    hemiGroundHex: lerpHex(a.hemiGroundHex, b.hemiGroundHex, localT),
    hemiIntensity: lerpNum(a.hemiIntensity, b.hemiIntensity, localT),
    rimIntensity: lerpNum(a.rimIntensity, b.rimIntensity, localT),
    envIntensity: lerpNum(a.envIntensity, b.envIntensity, localT),
    exposure: lerpNum(a.exposure, b.exposure, localT),
    headlightIntensity: lerpNum(a.headlightIntensity, b.headlightIntensity, localT),
    headlightPoolOpacity: lerpNum(a.headlightPoolOpacity, b.headlightPoolOpacity, localT),
    emissiveScale: lerpNum(a.emissiveScale, b.emissiveScale, localT),
  };
}

export const TRUCK_WHEELBASE = 1.68;
export const TRUCK_MAX_STEER_ANGLE = 0.64;

export interface VehiclePhysicsState {
  x: number;
  z: number;
  yaw: number;
  speed: number;
  lateralSpeed: number;
  steerAngle: number;
}

export interface DynamicWeatherState {
  kind: WeatherKind;
  label: string;
  intensity: number; // 0 (clear) .. 0.45 (flurry) .. 1 (snowstorm)
  visibilityScale: number; // 1.0 down to 0.54
  fogBoost: number; // extra FogExp2 density
  gripMultiplier: number; // 1.0 down to 0.42
  accelMultiplier: number; // 1.0 down to 0.84
  windSpeed: number; // horizontal blizzard drift speed
  flakeDensity: number; // 0.3 .. 1.0 active snow particles fraction
}

const WEATHER_PRESETS: Record<
  WeatherKind,
  Omit<DynamicWeatherState, 'kind' | 'label'>
> = {
  clear: {
    intensity: 0,
    visibilityScale: 1.0,
    fogBoost: 0,
    gripMultiplier: 1.0,
    accelMultiplier: 1.0,
    windSpeed: 0.5,
    flakeDensity: 0.3,
  },
  flurry: {
    intensity: 0.45,
    visibilityScale: 0.85,
    fogBoost: 0.0045,
    gripMultiplier: 0.78,
    accelMultiplier: 0.94,
    windSpeed: 3.4,
    flakeDensity: 0.62,
  },
  snowstorm: {
    intensity: 1.0,
    visibilityScale: 0.54,
    fogBoost: 0.0165,
    gripMultiplier: 0.42,
    accelMultiplier: 0.84,
    windSpeed: 10.5,
    flakeDensity: 1.0,
  },
};

export function computeDynamicWeather(
  elapsedSeconds: number,
  stageIndex = 0,
): DynamicWeatherState {
  const safeElapsed = Math.max(0, elapsedSeconds);
  const idx = Math.max(0, stageIndex);
  // Higher difficulty stages experience storms slightly earlier & longer
  const lead = idx * 2.0;
  const period = 62;
  const t = (safeElapsed + lead) % period;

  // Deterministic timeline within each 62s weather cycle:
  // 0..12s clear, 12..20s flurry, 20..34s snowstorm, 34..46s clear, 46..58s snowstorm, 58..62s flurry
  const keyframes: Array<{ t: number; kind: WeatherKind }> = [
    { t: 0, kind: 'clear' },
    { t: 10, kind: 'clear' },
    { t: 14, kind: 'flurry' },
    { t: 18, kind: 'flurry' },
    { t: 22, kind: 'snowstorm' },
    { t: 32, kind: 'snowstorm' },
    { t: 36, kind: 'clear' },
    { t: 44, kind: 'clear' },
    { t: 48, kind: 'snowstorm' },
    { t: 57, kind: 'snowstorm' },
    { t: 60, kind: 'flurry' },
    { t: 62, kind: 'clear' },
  ];

  // Ensure initial seconds of Stage 0 always start crisp and clear before shifting
  const effectiveT = safeElapsed < 8 ? 0 : t;

  let from = keyframes[0];
  let to = keyframes[keyframes.length - 1];
  for (let i = 0; i < keyframes.length - 1; i++) {
    if (effectiveT >= keyframes[i].t && effectiveT <= keyframes[i + 1].t) {
      from = keyframes[i];
      to = keyframes[i + 1];
      break;
    }
  }

  const span = Math.max(0.001, to.t - from.t);
  const rawAlpha = Math.max(0, Math.min(1, (effectiveT - from.t) / span));
  const smoothAlpha = 0.5 - 0.5 * Math.cos(rawAlpha * Math.PI);

  const a = WEATHER_PRESETS[from.kind];
  const b = WEATHER_PRESETS[to.kind];

  const intensity = lerpNum(a.intensity, b.intensity, smoothAlpha);
  const visibilityScale = lerpNum(a.visibilityScale, b.visibilityScale, smoothAlpha);
  const fogBoost = lerpNum(a.fogBoost, b.fogBoost, smoothAlpha);
  const gripMultiplier = lerpNum(a.gripMultiplier, b.gripMultiplier, smoothAlpha);
  const accelMultiplier = lerpNum(a.accelMultiplier, b.accelMultiplier, smoothAlpha);
  const windSpeed = lerpNum(a.windSpeed, b.windSpeed, smoothAlpha);
  const flakeDensity = lerpNum(a.flakeDensity, b.flakeDensity, smoothAlpha);

  let kind: WeatherKind = 'clear';
  let label = 'Despejado';
  if (intensity >= 0.7) {
    kind = 'snowstorm';
    label = 'Tormenta de Nieve';
  } else if (intensity >= 0.22) {
    kind = 'flurry';
    label = 'Nevada Suave';
  }

  return {
    kind,
    label,
    intensity,
    visibilityScale,
    fogBoost,
    gripMultiplier,
    accelMultiplier,
    windSpeed,
    flakeDensity,
  };
}

export interface VehiclePhysicsInput {
  throttle: number; // -1 (reverse/brake) .. +1 (forward)
  steerInput: number; // +1 (left) .. -1 (right)
  isBoosting: boolean;
  isPlowingSnow: boolean;
  weatherGripMultiplier?: number;
  weatherAccelMultiplier?: number;
  dt: number;
  stats: TruckStats;
}

export interface VehiclePhysicsStepResult extends VehiclePhysicsState {
  yawRate: number;
  accelRate: number;
  isBraking: boolean;
}

function clampVal(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function stepVehiclePhysics(
  state: VehiclePhysicsState,
  input: VehiclePhysicsInput,
): VehiclePhysicsStepResult {
  const dt = Math.max(0.0001, Math.min(0.05, input.dt));
  const { throttle, steerInput, isBoosting, isPlowingSnow, stats } = input;
  const weatherGrip = clampVal(input.weatherGripMultiplier ?? 1.0, 0.25, 1.0);
  const weatherAccel = clampVal(input.weatherAccelMultiplier ?? 1.0, 0.5, 1.0);

  // 1. Progressive front-wheel steering rack with speed-sensitive lock & caster auto-centering
  const speedLockScale = 1 / (1 + Math.abs(state.speed) * 0.032);
  const maxSteer = TRUCK_MAX_STEER_ANGLE * speedLockScale;

  let steerAngle = state.steerAngle;
  if (Math.abs(steerInput) > 0.01) {
    const targetSteer = clampVal(steerInput, -1, 1) * maxSteer;
    const rackRate = 5.6;
    const diff = targetSteer - steerAngle;
    const maxStep = rackRate * dt;
    steerAngle =
      Math.abs(diff) <= maxStep ? targetSteer : steerAngle + Math.sign(diff) * maxStep;
  } else {
    // Caster self-aligning torque centers wheels faster when rolling
    const centerRate = (2.0 + Math.min(1, Math.abs(state.speed) / 2.8) * 6.5) * (0.65 + 0.35 * weatherGrip);
    steerAngle = steerAngle * Math.exp(-centerRate * dt);
    if (Math.abs(steerAngle) < 0.002) steerAngle = 0;
  }
  steerAngle = clampVal(steerAngle, -TRUCK_MAX_STEER_ANGLE, TRUCK_MAX_STEER_ANGLE);

  // 2. Longitudinal acceleration, true braking, and weather/snow resistance
  const snowTopSpeedPenalty = isPlowingSnow ? 0.92 : 1.0;
  const activeMaxSpeed =
    stats.maxSpeed * snowTopSpeedPenalty * (isBoosting ? stats.boostMultiplier : 1);
  const activeMaxReverse = stats.maxSpeed * 0.48;

  let nextSpeed = state.speed;
  let isBraking = false;
  const brakeScale = 0.55 + 0.45 * weatherGrip;

  if (throttle > 0.01) {
    if (nextSpeed < -0.35) {
      // Pressing forward while reversing acts as brakes first (longer stopping distance in snowstorms)
      isBraking = true;
      nextSpeed = Math.min(0, nextSpeed + stats.accel * 1.95 * brakeScale * dt);
    } else {
      const accelGain =
        stats.accel * weatherAccel * (isBoosting ? 1.35 : 1.0) * (isPlowingSnow ? 0.88 : 1.0);
      nextSpeed += throttle * accelGain * dt;
    }
  } else if (throttle < -0.01) {
    if (nextSpeed > 0.35) {
      // Pressing reverse while moving forward brakes before engaging reverse
      isBraking = true;
      nextSpeed = Math.max(0, nextSpeed - stats.accel * 1.95 * brakeScale * dt);
    } else {
      nextSpeed += throttle * stats.accel * 0.72 * weatherAccel * dt;
    }
  } else {
    // Natural rolling resistance (lower grip = longer glide on packed snow)
    const rollingDamp = (isPlowingSnow ? 4.4 : 2.6) * (0.65 + 0.35 * weatherGrip);
    nextSpeed = nextSpeed * Math.exp(-rollingDamp * dt);
    if (Math.abs(nextSpeed) < 0.04) nextSpeed = 0;
  }

  nextSpeed = clampVal(nextSpeed, -activeMaxReverse, activeMaxSpeed);
  const accelRate = (nextSpeed - state.speed) / dt;

  // 3. Ackermann bicycle-model yaw rate (reduced slightly in low-grip storms for mild understeer)
  let yawRate = 0;
  let tanSteer = 0;
  if (Math.abs(nextSpeed) >= 0.06) {
    tanSteer = Math.tan(steerAngle);
    const engineAgilityBonus = 0.94 + Math.max(0, stats.turnSpeed - 3.2) * 0.05;
    const gripTurnAuthority = 0.74 + 0.26 * weatherGrip;
    yawRate = (nextSpeed / TRUCK_WHEELBASE) * tanSteer * engineAgilityBonus * gripTurnAuthority;
  }

  const nextYaw = state.yaw + yawRate * dt;
  const midYaw = state.yaw + yawRate * dt * 0.5;

  // 4. Lateral tire grip & pronounced snowstorm drift inertia
  const centripetal = nextSpeed * yawRate;
  const slipGain = 0.14 / Math.max(0.42, weatherGrip);
  let nextLateral = state.lateralSpeed - centripetal * slipGain * dt;
  const lateralGrip = (isPlowingSnow ? 9.5 : 13.5) * weatherGrip;
  nextLateral = nextLateral * Math.exp(-lateralGrip * dt);
  if (Math.abs(nextLateral) < 0.005) nextLateral = 0;

  // Midpoint velocity in car-local frame ensures rear axle tracks cleanly without side-slip
  const localVx = 0.5 * nextSpeed * tanSteer + nextLateral;
  const localVz = nextSpeed;

  const fwdX = Math.sin(midYaw);
  const fwdZ = Math.cos(midYaw);
  const rightX = Math.cos(midYaw);
  const rightZ = -Math.sin(midYaw);

  const worldVx = fwdX * localVz + rightX * localVx;
  const worldVz = fwdZ * localVz + rightZ * localVx;

  return {
    x: state.x + worldVx * dt,
    z: state.z + worldVz * dt,
    yaw: nextYaw,
    speed: nextSpeed,
    lateralSpeed: nextLateral,
    steerAngle,
    yawRate,
    accelRate,
    isBraking,
  };
}

export const VEHICLE_DEFS: VehicleDef[] = [
  {
    id: 'truck',
    name: 'Camión Timberline',
    tagline: 'Quitanieves clásico 4x4 con dirección real y suspensión de montaña.',
    handlingBadge: 'Conducción Realista',
    canPivotInPlace: false,
    unlockCost: 0,
    traits: ['Dirección Ackermann', 'Freno antes de reversa', 'Equilibrado en todo bioma'],
  },
  {
    id: 'ufo',
    name: 'OVNI Quitanieves',
    tagline: 'Platillo espacial pilotado por un marcianito con pala antigravedad y rayo abductor.',
    handlingBadge: 'Giro 360° + Rayo [F]',
    canPivotInPlace: true,
    unlockCost: 0,
    hasSpecialBeam: true,
    traits: ['Gira en su propio eje', 'Flota inmune al atasco', 'Rayo abductor [F] limpia área'],
  },
  {
    id: 'snowmobile',
    name: 'Motonieve Turbo',
    tagline: 'Ligera y veloz: pasa por encima de la nieve profunda, pero sufre en reversa.',
    handlingBadge: 'Ultra Ágil',
    canPivotInPlace: false,
    unlockCost: 80,
    weakPlow: true,
    traits: ['+26% velocidad máxima', 'Pasa sobre la nieve sin apenas limpiarla', 'Reversa en nieve la atasca rápido'],
  },
  {
    id: 'crawler',
    name: 'Tractor Oruga',
    tagline: 'Tanque quitanieves blindado contra hielo negro y ventisqueros profundos.',
    handlingBadge: 'Inmune al Hielo',
    canPivotInPlace: false,
    unlockCost: 160,
    iceImmune: true,
    deepSnowBreaker: true,
    traits: ['Inmune a hielo y tormentas', 'Rompe nieve profunda de 1 pasada', 'Pala en V extra ancha'],
  },
];

export function getVehicleDef(id: VehicleId): VehicleDef {
  return VEHICLE_DEFS.find((v) => v.id === id) ?? VEHICLE_DEFS[0];
}

export function isOnBlackIce(x: number, z: number, icePatches: IcePatchDef[]): boolean {
  for (let i = 0; i < icePatches.length; i++) {
    const patch = icePatches[i];
    if (patch.cleared) continue;
    const dx = x - patch.x;
    const dz = z - patch.z;
    if (dx * dx + dz * dz <= patch.radius * patch.radius) {
      return true;
    }
  }
  return false;
}

export interface BlackIceHitResult {
  hitPatches: IcePatchDef[];
  clearedPatches: IcePatchDef[];
  vehicleDamage: number;
  scoreDelta: number;
  coinsEarned: number;
  speedScale: number;
  immuneVehicle: boolean;
}

export function sweepBlackIcePatches(
  icePatches: IcePatchDef[],
  truckX: number,
  truckZ: number,
  truckYaw: number,
  stats: TruckStats,
  vehicleId: VehicleId,
  heaterLevel: number,
): BlackIceHitResult {
  const def = getVehicleDef(vehicleId);
  const immuneVehicle = Boolean(def.iceImmune);
  const fwdX = Math.sin(truckYaw);
  const fwdZ = Math.cos(truckYaw);
  const bladeX = truckX + fwdX * 1.48;
  const bladeZ = truckZ + fwdZ * 1.48;

  const hitPatches: IcePatchDef[] = [];
  const clearedPatches: IcePatchDef[] = [];
  const reachMargin = Math.max(0.7, stats.bladeHalfWidth * 0.38);

  for (let i = 0; i < icePatches.length; i++) {
    const patch = icePatches[i];
    if (patch.cleared) continue;

    const dxCenter = patch.x - truckX;
    const dzCenter = patch.z - truckZ;
    const dxBlade = patch.x - bladeX;
    const dzBlade = patch.z - bladeZ;
    const hitRadius = patch.radius + reachMargin;
    const hitDistSq = hitRadius * hitRadius;

    if (
      dxCenter * dxCenter + dzCenter * dzCenter > hitDistSq &&
      dxBlade * dxBlade + dzBlade * dzBlade > hitDistSq
    ) {
      continue;
    }

    const maxHp = Math.max(1, patch.maxHp ?? 3);
    patch.maxHp = maxHp;
    const curHp = patch.hp ?? maxHp;
    const hitPower = immuneVehicle ? 2 : 1 + (heaterLevel >= 3 ? 1 : 0);
    const nextHp = Math.max(0, curHp - hitPower);
    patch.hp = nextHp;
    hitPatches.push(patch);

    if (nextHp <= 0) {
      patch.cleared = true;
      clearedPatches.push(patch);
    }
  }

  if (hitPatches.length === 0) {
    return {
      hitPatches,
      clearedPatches,
      vehicleDamage: 0,
      scoreDelta: 0,
      coinsEarned: 0,
      speedScale: 1,
      immuneVehicle,
    };
  }

  const unbrokeHits = hitPatches.length - clearedPatches.length;
  const vehicleDamage = immuneVehicle ? 0 : Math.min(8, hitPatches.length * 4);
  const scoreDelta =
    clearedPatches.length * 110 - (immuneVehicle ? 0 : unbrokeHits * 25);
  const coinsEarned = Math.round(clearedPatches.length * 8 * stats.coinMultiplier);
  const speedScale = immuneVehicle ? 0.9 : 0.62;

  return {
    hitPatches,
    clearedPatches,
    vehicleDamage,
    scoreDelta,
    coinsEarned,
    speedScale,
    immuneVehicle,
  };
}

export function computeEffectiveGrip(
  weatherGrip: number,
  onBlackIce: boolean,
  vehicleId: VehicleId,
): number {
  const def = getVehicleDef(vehicleId);
  if (def.iceImmune) {
    return 1.0;
  }
  if (onBlackIce) {
    return Math.min(weatherGrip, 0.24);
  }
  return weatherGrip;
}

export function applyUfoBeamPulse(
  snowCells: SnowCell[],
  pickups: PickupDef[],
  truckX: number,
  truckZ: number,
  radius: number,
  stats: TruckStats,
  comboMultiplier: number,
): {
  clearedCells: SnowCell[];
  collectedPickups: PickupDef[];
  heavyDriftCleared: boolean;
  hiddenClearedCount: number;
  coinsEarned: number;
  scoreEarned: number;
  boostBonus: number;
} {
  const rSq = radius * radius;
  const clearedCells: SnowCell[] = [];
  const collectedPickups: PickupDef[] = [];
  let heavyDriftCleared = false;
  let hiddenClearedCount = 0;
  let baseCoins = 0;
  let baseScore = 0;
  let boostBonus = 0;

  for (let i = 0; i < snowCells.length; i++) {
    const cell = snowCells[i];
    if (cell.cleared) continue;
    const dx = cell.x - truckX;
    const dz = cell.z - truckZ;
    if (dx * dx + dz * dz <= rSq) {
      cell.depth = 0;
      cell.cleared = true;
      clearedCells.push(cell);
      if (cell.initialDepth >= 2) heavyDriftCleared = true;
      const depthBonus = cell.initialDepth === 3 ? 6 : cell.initialDepth === 2 ? 4 : 2;
      baseCoins += depthBonus;
      baseScore += 12 * depthBonus;
      if (cell.hidden) {
        hiddenClearedCount++;
        baseCoins += 6;
        baseScore += 80;
      }
    }
  }

  let pickupCoins = 0;
  let pickupScore = 0;
  for (let i = 0; i < pickups.length; i++) {
    const p = pickups[i];
    if (p.collected) continue;
    const dx = p.x - truckX;
    const dz = p.z - truckZ;
    if (dx * dx + dz * dz <= rSq * 1.15) {
      p.collected = true;
      collectedPickups.push(p);
      if (p.kind === 'cocoa') {
        pickupCoins += 8;
        pickupScore += 140;
        boostBonus += 0.45;
      } else {
        pickupCoins += 14;
        pickupScore += 220;
        boostBonus += 0.25;
      }
    }
  }

  const coinsEarned =
    Math.round(baseCoins * stats.coinMultiplier * (1 + (comboMultiplier - 1) * 0.25)) +
    pickupCoins;
  const scoreEarned = Math.round(baseScore * comboMultiplier) + pickupScore;

  return {
    clearedCells,
    collectedPickups,
    heavyDriftCleared,
    hiddenClearedCount,
    coinsEarned,
    scoreEarned,
    boostBonus,
  };
}

export function buildRadarSnapshot(
  snowCells: SnowCell[],
  icePatches: IcePatchDef[],
  activeRescue: { x: number; z: number } | null,
  truckX: number,
  truckZ: number,
  truckYaw: number,
  centerX: number,
  centerZ: number,
  range: number,
): RadarSnapshot {
  const dots: RadarDot[] = [];
  const limit = range * 1.08;

  for (let i = 0; i < snowCells.length; i++) {
    const cell = snowCells[i];
    if (cell.cleared) continue;
    if (Math.abs(cell.x - centerX) > limit || Math.abs(cell.z - centerZ) > limit) continue;
    dots.push({
      x: cell.x,
      z: cell.z,
      kind: cell.hidden ? 'hidden' : 'snow',
    });
  }

  for (let i = 0; i < icePatches.length; i++) {
    const ice = icePatches[i];
    if (ice.cleared) continue;
    if (Math.abs(ice.x - centerX) > limit || Math.abs(ice.z - centerZ) > limit) continue;
    dots.push({
      x: ice.x,
      z: ice.z,
      kind: 'ice',
    });
  }

  if (activeRescue) {
    dots.push({
      x: activeRescue.x,
      z: activeRescue.z,
      kind: 'rescue',
    });
  }

  return {
    centerX,
    centerZ,
    range,
    truckX,
    truckZ,
    truckYaw,
    dots,
  };
}

export function stepUfoPhysics(
  state: VehiclePhysicsState,
  input: VehiclePhysicsInput,
): VehiclePhysicsStepResult {
  const dt = Math.max(0.0001, Math.min(0.05, input.dt));
  const { throttle, steerInput, isBoosting, isPlowingSnow, stats } = input;
  const weatherGrip = clampVal(input.weatherGripMultiplier ?? 1.0, 0.25, 1.0);
  const weatherAccel = clampVal(input.weatherAccelMultiplier ?? 1.0, 0.5, 1.0);

  // Hover saucer spins smoothly around its central axis even when completely stationary
  const targetSpin = clampVal(steerInput, -1, 1) * (stats.turnSpeed * 1.12);
  const yawRate = targetSpin;
  const nextYaw = state.yaw + yawRate * dt;
  const midYaw = state.yaw + yawRate * dt * 0.5;

  // Visual tilt/steerAngle indicator proportional to steer input
  const steerAngle = clampVal(steerInput, -1, 1) * 0.45;

  const snowPenalty = isPlowingSnow ? 0.94 : 1.0;
  const activeMaxSpeed =
    stats.maxSpeed * 1.05 * snowPenalty * (isBoosting ? stats.boostMultiplier : 1);
  const activeMaxReverse = stats.maxSpeed * 0.65;

  let nextSpeed = state.speed;
  const isBraking =
    (throttle > 0.01 && nextSpeed < -0.35) || (throttle < -0.01 && nextSpeed > 0.35);

  if (Math.abs(throttle) > 0.01) {
    const dir = throttle > 0 ? 1 : -0.78;
    const thrustBoost = isBoosting ? 1.38 : 1.0;
    const brakeBoost = isBraking ? 1.45 : 1.0;
    nextSpeed += dir * stats.accel * weatherAccel * thrustBoost * brakeBoost * dt;
  } else {
    const hoverDamp = (isPlowingSnow ? 4.8 : 3.6) * (0.7 + 0.3 * weatherGrip);
    nextSpeed = nextSpeed * Math.exp(-hoverDamp * dt);
    if (Math.abs(nextSpeed) < 0.04) nextSpeed = 0;
  }

  nextSpeed = clampVal(nextSpeed, -activeMaxReverse, activeMaxSpeed);
  const accelRate = (nextSpeed - state.speed) / dt;

  // Gentle hover inertia on sharp turns (amplified slightly in heavy blizzards)
  const centripetal = nextSpeed * yawRate;
  const slipGain = 0.08 / Math.max(0.45, weatherGrip);
  let nextLateral = state.lateralSpeed - centripetal * slipGain * dt;
  nextLateral = nextLateral * Math.exp(-10.5 * weatherGrip * dt);
  if (Math.abs(nextLateral) < 0.005) nextLateral = 0;

  const fwdX = Math.sin(midYaw);
  const fwdZ = Math.cos(midYaw);
  const rightX = Math.cos(midYaw);
  const rightZ = -Math.sin(midYaw);

  const worldVx = fwdX * nextSpeed + rightX * nextLateral;
  const worldVz = fwdZ * nextSpeed + rightZ * nextLateral;

  return {
    x: state.x + worldVx * dt,
    z: state.z + worldVz * dt,
    yaw: nextYaw,
    speed: nextSpeed,
    lateralSpeed: nextLateral,
    steerAngle,
    yawRate,
    accelRate,
    isBraking,
  };
}

export interface SpatialPose3D {
  x: number;
  y: number;
  z: number;
  forwardX: number;
  forwardY: number;
  forwardZ: number;
  upX: number;
  upY: number;
  upZ: number;
}

export function computeSpatialListenerFromCamera(
  camX: number,
  camY: number,
  camZ: number,
  lookAtX: number,
  lookAtY: number,
  lookAtZ: number,
  virtualDistance = 7.0,
): SpatialPose3D {
  const dx = lookAtX - camX;
  const dy = lookAtY - camY;
  const dz = lookAtZ - camZ;
  const len = Math.hypot(dx, dy, dz) || 1;
  const fx = dx / len;
  const fy = dy / len;
  const fz = dz / len;

  const rx = -fz;
  const rz = fx;
  const rLen = Math.hypot(rx, rz) || 1;
  const nrx = rx / rLen;
  const nrz = rz / rLen;

  const ux = -nrz * fy;
  const uy = nrz * fx - nrx * fz;
  const uz = nrx * fy;
  const uLen = Math.hypot(ux, uy, uz) || 1;

  return {
    x: lookAtX - fx * virtualDistance,
    y: lookAtY - fy * virtualDistance,
    z: lookAtZ - fz * virtualDistance,
    forwardX: fx,
    forwardY: fy,
    forwardZ: fz,
    upX: ux / uLen,
    upY: uy / uLen,
    upZ: uz / uLen,
  };
}

export function computeJoystickAxes(
  dx: number,
  dy: number,
  maxRadius: number,
  deadzone = 0.14,
): {
  throttle: number;
  steerInput: number;
  clampedX: number;
  clampedY: number;
} {
  const safeMax = Math.max(1, maxRadius);
  const dist = Math.hypot(dx, dy);
  const clampedDist = Math.min(dist, safeMax);
  const scale = dist > 1e-6 ? clampedDist / dist : 0;
  const clampedX = dx * scale;
  const clampedY = dy * scale;

  const normX = clampedX / safeMax; // -1 left .. +1 right
  const normY = clampedY / safeMax; // -1 up .. +1 down
  const mag = Math.hypot(normX, normY);

  if (mag < deadzone) {
    return { throttle: 0, steerInput: 0, clampedX, clampedY };
  }

  const rescaledMag = Math.min(1, (mag - deadzone) / (1 - deadzone));
  const unitX = normX / mag;
  const unitY = normY / mag;

  const rawSteer = -unitX * rescaledMag; // +1 = left, -1 = right
  const rawThrottle = -unitY * rescaledMag; // +1 = forward, -1 = reverse

  return {
    throttle: Math.abs(rawThrottle) < 0.08 ? 0 : rawThrottle,
    steerInput: Math.abs(rawSteer) < 0.08 ? 0 : rawSteer,
    clampedX,
    clampedY,
  };
}

export function stepSteeringWheelAngle(
  currentDegrees: number,
  prevPointerAngleRad: number | null,
  dxFromCenter: number,
  dyFromCenter: number,
  deadzoneDeg = 8,
  minHubRadiusPx = 10,
): {
  wheelDegrees: number;
  steerInput: number;
  pointerAngleRad: number | null;
} {
  const dist = Math.hypot(dxFromCenter, dyFromCenter);
  let nextDegrees = clampVal(currentDegrees, -180, 180);
  let nextAngleRad = prevPointerAngleRad;

  if (dist >= minHubRadiusPx) {
    const angleRad = Math.atan2(dyFromCenter, dxFromCenter);
    if (prevPointerAngleRad !== null) {
      // Unwrap shortest signed arc so crossing the +-PI seam never jumps or flips direction
      const deltaRad = Math.atan2(
        Math.sin(angleRad - prevPointerAngleRad),
        Math.cos(angleRad - prevPointerAngleRad),
      );
      nextDegrees = clampVal(nextDegrees + (deltaRad * 180) / Math.PI, -180, 180);
    }
    nextAngleRad = angleRad;
  }

  let steerInput = 0;
  if (Math.abs(nextDegrees) >= deadzoneDeg) {
    const fullSteerDeg = 180;
    const mag = Math.min(1, (Math.abs(nextDegrees) - deadzoneDeg) / (fullSteerDeg - deadzoneDeg));
    steerInput = -Math.sign(nextDegrees) * mag;
  }

  return {
    wheelDegrees: nextDegrees,
    steerInput,
    pointerAngleRad: nextAngleRad,
  };
}

export function computeSteeringWheelInput(
  dx: number,
  maxDragPx: number,
  deadzone = 0.08,
): {
  steerInput: number;
  wheelDegrees: number;
} {
  const safeMax = Math.max(1, maxDragPx);
  const ratio = clampVal(dx / safeMax, -1, 1); // -1 left .. +1 right
  if (Math.abs(ratio) < deadzone) {
    return { steerInput: 0, wheelDegrees: 0 };
  }
  const signedMag =
    Math.sign(ratio) * Math.min(1, (Math.abs(ratio) - deadzone) / (1 - deadzone));
  return {
    steerInput: -signedMag, // +1 left, -1 right
    wheelDegrees: signedMag * 180, // full +-180 degree wheel travel
  };
}

export function computeInfiniteDaylightElapsed(
  elapsedSeconds: number,
  halfCycleDuration = 72,
): number {
  const safePeriod = Math.max(10, halfCycleDuration);
  const fullCycle = safePeriod * 2;
  const phase = ((elapsedSeconds % fullCycle) + fullCycle) % fullCycle;
  return phase <= safePeriod ? phase : fullCycle - phase;
}

export function buildEndlessStage(): StageDef {
  const roadMap = new Map<string, number>();
  const obstacles: ObstacleDef[] = [];
  const pickups: PickupDef[] = [];

  // Broad interconnected alpine circuit with wide avenues for stranded cars and endless storms
  addRoadRect(roadMap, 5, 5, 26, 9, 2);
  addRoadRect(roadMap, 5, 22, 26, 26, 1);
  addRoadRect(roadMap, 5, 5, 9, 26, 2);
  addRoadRect(roadMap, 22, 5, 26, 26, 2);
  addRoadRect(roadMap, 13, 5, 18, 26, 1);
  addRoadRect(roadMap, 6, 13, 25, 17, 2);
  addRoadRect(roadMap, 14, 14, 17, 16, 3);

  const spawnGx = 15;
  const spawnGz = 25;
  const spawnYaw = Math.PI;
  const spawnWorld = cellToWorld(spawnGx, spawnGz);

  // Neighborhood cabins bordering the loop
  const cabinCoords: Array<[number, number, number, number]> = [
    [2, 11, Math.PI / 2, 0],
    [2, 20, Math.PI / 2, 1],
    [29, 11, -Math.PI / 2, 1],
    [29, 20, -Math.PI / 2, 0],
    [11, 2, 0, 0],
    [20, 2, 0, 1],
    [11, 19, Math.PI, 1],
    [20, 11, 0, 0],
  ];
  cabinCoords.forEach(([gx, gz, rot, variant], i) => {
    const p = cellToWorld(gx, gz);
    obstacles.push({
      id: `endless-cabin-${i}`,
      kind: 'cabin',
      x: p.x,
      z: p.z,
      radius: 2.3,
      rotation: rot,
      scale: 1,
      variant,
      destructible: false,
      destroyed: false,
      hp: CABIN_MAX_HP,
      maxHp: CABIN_MAX_HP,
    });
  });

  // Stranded parked cars on the snowy roads (solid property obstacles!)
  const carCoords: Array<[number, number, number, number]> = [
    [7, 10, 0.08, 0],
    [24, 18, Math.PI - 0.12, 1],
    [11, 7, Math.PI / 2 + 0.1, 2],
    [20, 24, -Math.PI / 2 - 0.08, 0],
    [17, 12, 0.25, 1],
  ];
  carCoords.forEach(([gx, gz, rot, variant], i) => {
    const p = cellToWorld(gx, gz);
    obstacles.push({
      id: `endless-car-${i}`,
      kind: 'car',
      x: p.x,
      z: p.z,
      radius: 1.42,
      rotation: rot,
      scale: 1,
      variant,
      destructible: false,
    });
  });

  // Destructible urban furniture (lamps, snowmen, boulders, pines)
  const props: Array<[number, number, 'lamp' | 'snowman' | 'boulder']> = [
    [12, 21, 'lamp'],
    [19, 21, 'lamp'],
    [12, 10, 'lamp'],
    [19, 10, 'lamp'],
    [10, 19, 'snowman'],
    [21, 11, 'boulder'],
    [4, 15, 'lamp'],
    [27, 15, 'lamp'],
  ];
  props.forEach(([gx, gz, kind], i) => {
    const p = cellToWorld(gx, gz);
    obstacles.push({
      id: `endless-prop-${i}`,
      kind,
      x: p.x,
      z: p.z,
      radius: kind === 'boulder' ? 0.92 : kind === 'lamp' ? 0.48 : 0.75,
      rotation: i * 0.7,
      scale: 1,
      variant: i % 3,
      destructible: true,
      destroyed: false,
    });
  });

  // Outer pine ring
  let pineId = 0;
  for (let gx = 0; gx < GRID_SIZE; gx += 2) {
    for (let gz = 0; gz < GRID_SIZE; gz += 2) {
      const isOuter = gx <= 2 || gx >= GRID_SIZE - 3 || gz <= 2 || gz >= GRID_SIZE - 3;
      if (!isOuter) continue;
      let nearRoad = false;
      for (let dx = -1; dx <= 1 && !nearRoad; dx++) {
        for (let dz = -1; dz <= 1 && !nearRoad; dz++) {
          if (roadMap.has(keyOf(gx + dx, gz + dz))) nearRoad = true;
        }
      }
      if (nearRoad) continue;
      const p = cellToWorld(gx, gz);
      if (obstacles.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < o.radius + 1.15)) continue;
      obstacles.push({
        id: `endless-pine-${pineId++}`,
        kind: 'pine',
        x: p.x,
        z: p.z,
        radius: 0.72,
        rotation: (gx * 0.4 + gz * 0.7) % (Math.PI * 2),
        scale: 0.95,
        variant: pineId % 3,
        destructible: true,
        destroyed: false,
      });
    }
  }

  const pickupCoords: Array<[number, number, 'cocoa' | 'starflake']> = [
    [15, 11, 'cocoa'],
    [7, 15, 'starflake'],
    [24, 15, 'cocoa'],
    [15, 6, 'starflake'],
  ];
  pickupCoords.forEach(([gx, gz, kind], i) => {
    const p = cellToWorld(gx, gz);
    pickups.push({ id: `endless-pickup-${i}`, x: p.x, z: p.z, collected: false, kind });
  });

  const snowCells: SnowCell[] = [];
  const roadTiles = new Set<string>();
  let index = 0;
  for (const [k, depth] of roadMap.entries()) {
    roadTiles.add(k);
    const [gxStr, gzStr] = k.split(',');
    const gx = Number(gxStr);
    const gz = Number(gzStr);
    if (Math.abs(gx - spawnGx) <= 1 && gz >= spawnGz - 1 && gz <= spawnGz + 1) continue;
    const pos = cellToWorld(gx, gz);
    if (obstacles.some((o) => Math.hypot(pos.x - o.x, pos.z - o.z) < o.radius + 0.55)) continue;
    snowCells.push({
      index: index++,
      gx,
      gz,
      x: pos.x,
      z: pos.z,
      initialDepth: depth,
      depth,
      visualHeight: 0.22 + depth * 0.14,
      cleared: false,
      regrowTimer: 0,
    });
  }

  const icePatches: IcePatchDef[] = [];
  addIcePatchCoords(
    icePatches,
    'endless',
    [
      [15, 11, 2.0],
      [7, 15, 1.9],
      [24, 15, 1.9],
      [15, 20, 1.85],
    ],
    obstacles,
    spawnWorld.x,
    spawnWorld.z,
  );

  return {
    id: 100,
    name: 'Tormenta Infinita',
    subtitle: 'La nieve vuelve a caer sin tregua: esquiva autos varados y evita atascarte',
    biome: 'alpine',
    difficulty: 'dificil',
    difficultyLabel: 'Infinito',
    targetPercent: 100,
    maxDestructionPercent: 100,
    daylightDuration: 72,
    gridSize: GRID_SIZE,
    cellSize: CELL_SIZE,
    spawnX: spawnWorld.x,
    spawnZ: spawnWorld.z,
    spawnYaw,
    roadTiles,
    snowCells,
    obstacles,
    icePatches,
    pickups,
  };
}

export function stepEndlessSnowRegrowth(
  snowCells: SnowCell[],
  truckX: number,
  truckZ: number,
  dt: number,
  weatherIntensity: number,
  elapsedSeconds: number,
): number {
  let regrownCount = 0;
  const escalation = 1 + Math.min(1.1, elapsedSeconds / 150);
  const weatherRate = (0.42 + weatherIntensity * 1.35) * escalation;
  const regrowThreshold = 8.5;

  for (let i = 0; i < snowCells.length; i++) {
    const cell = snowCells[i];
    const dist = Math.hypot(cell.x - truckX, cell.z - truckZ);

    if (cell.cleared) {
      // Buffer right under moving vehicle; still accumulates slowly if parked stationary in a storm
      const distGate = dist > 2.3 ? 1.0 : weatherIntensity >= 0.55 ? 0.42 : 0.15;
      cell.regrowTimer = (cell.regrowTimer ?? 0) + dt * weatherRate * distGate;
      if (cell.regrowTimer >= regrowThreshold) {
        cell.cleared = false;
        const targetDepth = weatherIntensity >= 0.68 ? 2 : 1;
        cell.depth = targetDepth;
        cell.initialDepth = targetDepth;
        cell.visualHeight = 0.04;
        cell.regrowTimer = 0;
        regrownCount++;
      }
    } else if (weatherIntensity >= 0.55 && cell.depth < 3 && dist > 2.6) {
      // Heavy snowstorms gradually pack drifts deeper if ignored
      cell.regrowTimer = (cell.regrowTimer ?? 0) + dt * weatherIntensity * 0.11;
      if (cell.regrowTimer >= 12.0) {
        cell.depth = Math.min(3, cell.depth + 1);
        cell.initialDepth = Math.max(cell.initialDepth, cell.depth);
        cell.regrowTimer = 0;
      }
    }
  }

  return regrownCount;
}

export interface StuckMeterInput {
  dt: number;
  speed: number;
  throttle: number;
  isBoosting: boolean;
  inSnowDepth: number; // 0 = cleared, 1..3 = snow depth under vehicle
  weatherIntensity: number; // 0..1
  heaterLevel: number;
  vehicleId?: VehicleId;
  isUfo?: boolean;
}

export function stepStuckMeter(
  currentStuckPercent: number,
  input: StuckMeterInput,
): {
  stuckPercent: number;
  isBoggedDown: boolean;
  isReversingInSnow: boolean;
  stuckHealthDamage: number;
} {
  const vehicleId: VehicleId = input.vehicleId ?? (input.isUfo ? 'ufo' : 'truck');
  // UFO hovers above snowdrifts and never gets stuck
  if (vehicleId === 'ufo') {
    return {
      stuckPercent: 0,
      isBoggedDown: false,
      isReversingInSnow: false,
      stuckHealthDamage: 0,
    };
  }

  const dt = Math.max(0.0001, Math.min(0.05, input.dt));
  const absSpeed = Math.abs(input.speed);
  const isReversingInSnow =
    input.inSnowDepth >= 1 && (input.speed < -0.35 || input.throttle < -0.15);
  const deepEnough =
    input.inSnowDepth >= 2 || (input.inSnowDepth >= 1 && input.weatherIntensity >= 0.65);

  const isForwardStalled = deepEnough && absSpeed < 2.35 && !input.isBoosting;
  const isBoggedDown = isReversingInSnow || isForwardStalled;

  let next = currentStuckPercent;
  if (isBoggedDown) {
    const baseRate = input.inSnowDepth >= 3 ? 28 : input.inSnowDepth === 2 ? 20 : 15;
    const reverseScale = isReversingInSnow ? 1.55 : 1.0;
    const vehicleBuildScale =
      vehicleId === 'snowmobile' ? 1.65 : vehicleId === 'crawler' ? 0.42 : 1.0;
    const stormScale = 1 + input.weatherIntensity * 0.45;
    const heaterMitigation = 1 - Math.min(0.45, input.heaterLevel * 0.11);
    const activeEffortScale = Math.abs(input.throttle) > 0.2 ? 0.88 : 0.72;
    const fillRate =
      baseRate *
      reverseScale *
      vehicleBuildScale *
      stormScale *
      heaterMitigation *
      activeEffortScale;
    next += fillRate * dt;
  } else {
    const baseDrain = input.isBoosting ? 90 : input.speed >= 2.2 ? 46 : input.throttle > 0.1 ? 30 : 22;
    const vehicleEscapeScale =
      vehicleId === 'snowmobile' ? 0.34 : vehicleId === 'crawler' ? 1.65 : 1.38;
    next -= baseDrain * vehicleEscapeScale * dt;
  }

  const clampedStuck = clampVal(next, 0, 100);

  // Staying heavily stuck damages vehicle integrity continuously until 0% life
  let stuckHealthDamage = 0;
  if (isBoggedDown && clampedStuck >= 55) {
    const stuckSeverity = (clampedStuck - 55) / 45;
    const baseDmgPerSec = 6 + stuckSeverity * 14; // 6%/s at 55% up to 20%/s at 100%
    const vehicleDmgScale =
      vehicleId === 'snowmobile' ? 1.15 : vehicleId === 'crawler' ? 0.75 : 1.0;
    stuckHealthDamage = baseDmgPerSec * vehicleDmgScale * dt;
  }

  return {
    stuckPercent: clampedStuck,
    isBoggedDown,
    isReversingInSnow,
    stuckHealthDamage,
  };
}

export interface RescueChunkData {
  chunkIndex: number;
  zMin: number;
  zMax: number;
  roadTiles: Array<{ x: number; z: number }>;
  snowCells: SnowCell[];
  obstacles: ObstacleDef[];
  icePatches: IcePatchDef[];
  pickups: PickupDef[];
  rescueMission: RescueMissionDef | null;
}

export function generateRescueChunk(
  chunkIndex: number,
  startCellIndex: number,
): RescueChunkData {
  const roadTiles: Array<{ x: number; z: number }> = [];
  const snowCells: SnowCell[] = [];
  const obstacles: ObstacleDef[] = [];
  const icePatches: IcePatchDef[] = [];
  const pickups: PickupDef[] = [];

  // Road goes forward toward -Z: chunk 0 covers gz = 4 down to -7; chunk k covers (-k*12 + 4) .. (-k*12 - 7)
  const gzStart = -chunkIndex * RESCUE_CHUNK_CELLS + 4;
  const gzEnd = gzStart - RESCUE_CHUNK_CELLS + 1;
  const zMax = (gzStart + 0.5) * CELL_SIZE;
  const zMin = (gzEnd - 0.5) * CELL_SIZE;

  const hash = (((chunkIndex + 1) * 2654435761) >>> 0);
  const cabinSide = chunkIndex % 2 === 0 ? -1 : 1;
  const isRescueChunk = chunkIndex >= 1;
  const missionKind: 'car' | 'cabin' = chunkIndex % 2 === 1 ? 'car' : 'cabin';
  const missionId = `rescue-m-${chunkIndex}`;

  const midGz = Math.round((gzStart + gzEnd) / 2);
  const midZ = midGz * CELL_SIZE;

  // Roadside Cabin (in every chunk >= 1; acts as rescue target on even chunks)
  let rescueX = 0;
  let rescueZ = midZ;
  if (chunkIndex >= 1) {
    const cabinX = cabinSide * 9.8;
    const cabinZ = midZ + (missionKind === 'cabin' ? 0 : (hash % 3 - 1) * 1.4);
    obstacles.push({
      id: `r-cabin-${chunkIndex}`,
      kind: 'cabin',
      x: cabinX,
      z: cabinZ,
      radius: 2.25,
      rotation: cabinSide < 0 ? Math.PI / 2 : -Math.PI / 2,
      scale: 0.96,
      variant: chunkIndex % 2,
      destructible: false,
      destroyed: false,
      hp: CABIN_MAX_HP,
      maxHp: CABIN_MAX_HP,
      chunkIndex,
    });
    if (missionKind === 'cabin') {
      rescueX = cabinSide * 5.6;
      rescueZ = cabinZ;
    }
  }

  // Stranded Cars on the road/shoulders
  if (chunkIndex >= 1) {
    const laneChoices = [-3.6, 0, 3.6];
    const primaryLane = laneChoices[(hash >> 3) % laneChoices.length];
    const carX = missionKind === 'car' ? (cabinSide * -1) * 3.1 : primaryLane;
    const carZ = midZ - 1.2;
    obstacles.push({
      id: `r-car-${chunkIndex}-a`,
      kind: 'car',
      x: carX,
      z: carZ,
      radius: 1.42,
      rotation: ((hash % 5) - 2) * 0.14 + (carX > 0 ? Math.PI : 0),
      scale: 1,
      variant: chunkIndex % 3,
      destructible: false,
      chunkIndex,
    });
    if (missionKind === 'car') {
      rescueX = carX;
      rescueZ = carZ;
    }

    // Secondary stranded car further ahead on even chunks for rich variety
    if (chunkIndex % 2 === 0) {
      const secX = (hash % 2 === 0 ? -1 : 1) * 3.8;
      const secZ = midZ - 5.2;
      if (Math.hypot(secX - carX, secZ - carZ) > 3.6) {
        obstacles.push({
          id: `r-car-${chunkIndex}-b`,
          kind: 'car',
          x: secX,
          z: secZ,
          radius: 1.42,
          rotation: secX > 0 ? Math.PI - 0.15 : 0.15,
          scale: 1,
          variant: (chunkIndex + 1) % 3,
          destructible: false,
          chunkIndex,
        });
      }
    }
  }

  // Roadside streetlamps, snowmen, boulders & pine trees
  if (chunkIndex >= 1) {
    obstacles.push({
      id: `r-lamp-${chunkIndex}-l`,
      kind: 'lamp',
      x: -7.5,
      z: midZ + 4.2,
      radius: 0.48,
      rotation: 0,
      scale: 1,
      variant: 0,
      destructible: true,
      destroyed: false,
      chunkIndex,
    });
    obstacles.push({
      id: `r-lamp-${chunkIndex}-r`,
      kind: 'lamp',
      x: 7.5,
      z: midZ - 4.2,
      radius: 0.48,
      rotation: 0,
      scale: 1,
      variant: 1,
      destructible: true,
      destroyed: false,
      chunkIndex,
    });

    const hazardKind: 'boulder' | 'snowman' = (hash >> 6) % 2 === 0 ? 'boulder' : 'snowman';
    const hazardX = (cabinSide * -1) * 6.9;
    const hazardZ = midZ + 2.8;
    if (!obstacles.some((o) => Math.hypot(o.x - hazardX, o.z - hazardZ) < o.radius + 1.6)) {
      obstacles.push({
        id: `r-haz-${chunkIndex}`,
        kind: hazardKind,
        x: hazardX,
        z: hazardZ,
        radius: hazardKind === 'boulder' ? 0.92 : 0.75,
        rotation: hash % 6,
        scale: 1,
        variant: chunkIndex % 3,
        destructible: true,
        destroyed: false,
        chunkIndex,
      });
    }
  }

  // Framing forest pines along far road edges
  for (let i = 0; i < 4; i++) {
    const pz = gzStart * CELL_SIZE - i * 4.2 - 1.5;
    [-13.5, 13.5].forEach((px, sideIdx) => {
      const jitterX = px + (((hash >> (i + sideIdx * 3)) % 10) / 10 - 0.5) * 1.4;
      if (Math.abs(pz) < 3.5 && chunkIndex === 0) return;
      if (obstacles.some((o) => Math.hypot(o.x - jitterX, o.z - pz) < o.radius + 1.4)) return;
      obstacles.push({
        id: `r-pine-${chunkIndex}-${i}-${sideIdx}`,
        kind: 'pine',
        x: jitterX,
        z: pz,
        radius: 0.72,
        rotation: (i + sideIdx) * 1.1,
        scale: 0.9 + ((i + sideIdx) % 3) * 0.1,
        variant: (chunkIndex + i + sideIdx) % 3,
        destructible: true,
        destroyed: false,
        chunkIndex,
      });
    });
  }

  // Pickups along road
  if (chunkIndex >= 1) {
    const px = ((hash >> 9) % 3 - 1) * 2.8;
    const pz = midZ + 4.6;
    if (!obstacles.some((o) => Math.hypot(o.x - px, o.z - pz) < o.radius + 1.0)) {
      pickups.push({
        id: `r-pickup-${chunkIndex}`,
        x: px,
        z: pz,
        collected: false,
        kind: chunkIndex % 2 === 1 ? 'cocoa' : 'starflake',
        chunkIndex,
      });
    }
  }

  // Build Road Tiles & Snow Cells (gx -4..+4 main highway + driveway bay on cabin side)
  let cellIdx = startCellIndex;
  let rescueCellCount = 0;

  for (let gz = gzStart; gz >= gzEnd; gz--) {
    const wz = gz * CELL_SIZE;
    const inCabinBay = chunkIndex >= 1 && Math.abs(wz - midZ) <= 2.4;
    const minGx = inCabinBay && cabinSide < 0 ? -6 : -4;
    const maxGx = inCabinBay && cabinSide > 0 ? 6 : 4;

    for (let gx = minGx; gx <= maxGx; gx++) {
      const wx = gx * CELL_SIZE;
      roadTiles.push({ x: wx, z: wz });

      // Keep spawn corridor clear at start of chunk 0
      if (chunkIndex === 0 && Math.abs(wx) <= 1.8 && wz >= -2.0 && wz <= 3.5) {
        continue;
      }

      // Skip snow underneath solid obstacles so every cell is reachable cleanly
      if (obstacles.some((o) => Math.hypot(wx - o.x, wz - o.z) < o.radius + 0.5)) {
        continue;
      }

      const cellDistToRescue = isRescueChunk ? Math.hypot(wx - rescueX, wz - rescueZ) : 999;
      const isRescueCell =
        isRescueChunk &&
        cellDistToRescue <= (missionKind === 'car' ? 3.25 : 2.95) &&
        rescueCellCount < 9;

      const cellHash = (((gx + 31) * 73856093) ^ ((gz + 97) * 19349663) ^ hash) >>> 0;
      const baseDepth =
        isRescueCell
          ? 2
          : Math.abs(gx) >= 3
          ? 2 + (cellHash % 2)
          : cellHash % 5 === 0
          ? 3
          : cellHash % 2 === 0
          ? 2
          : 1;

      if (isRescueCell) {
        rescueCellCount++;
      }

      snowCells.push({
        index: cellIdx++,
        gx,
        gz,
        x: wx,
        z: wz,
        initialDepth: baseDepth,
        depth: baseDepth,
        visualHeight: 0.22 + baseDepth * 0.14,
        cleared: false,
        rescueId: isRescueCell ? missionId : undefined,
      });
    }
  }

  const maxTime = Math.max(18, 28 - Math.min(8, Math.floor(chunkIndex / 3)));
  const rescueMission: RescueMissionDef | null =
    isRescueChunk && rescueCellCount > 0
      ? {
          id: missionId,
          chunkIndex,
          targetKind: missionKind,
          label: missionKind === 'car' ? 'Auto Varado' : 'Cabaña Aislada',
          x: rescueX,
          z: rescueZ,
          timeLeft: maxTime,
          maxTime,
          totalCells: rescueCellCount,
          clearedCells: 0,
          active: false,
          completed: false,
          failed: false,
        }
      : null;

  // Black ice patch on alternating road chunks
  if (chunkIndex >= 2 && chunkIndex % 2 === 0) {
    const ix = ((hash >> 5) % 2 === 0 ? -1 : 1) * 1.9;
    const iz = midZ + 3.4;
    if (!obstacles.some((o) => Math.hypot(o.x - ix, o.z - iz) < o.radius + 1.4)) {
      icePatches.push({
        id: `r-ice-${chunkIndex}`,
        x: ix,
        z: iz,
        radius: 1.9,
        hp: 3,
        maxHp: 3,
        cleared: false,
        chunkIndex,
      });
    }
  }

  return {
    chunkIndex,
    zMin,
    zMax,
    roadTiles,
    snowCells,
    obstacles,
    icePatches,
    pickups,
    rescueMission,
  };
}


