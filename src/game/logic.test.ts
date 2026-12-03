import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyCabinCollisionPenalty,
  applyCarCollisionPenalty,
  applyDestructionPenalty,
  applyUfoBeamPulse,
  buildEndlessStage,
  buildRadarSnapshot,
  buildStage,
  CABIN_DESTROY_SCORE_PENALTY,
  CABIN_HIT_SCORE_PENALTY,
  CABIN_MAX_HP,
  canAffordUpgrade,
  CAR_HIT_SCORE_PENALTY,
  computeCollisionVehicleDamage,
  computeComboMultiplier,
  computeDaylightCycle,
  computeDynamicWeather,
  computeEffectiveGrip,
  computeInfiniteDaylightElapsed,
  computeJoystickAxes,
  computeSpatialListenerFromCamera,
  computeSpeedCollisionPenalty,
  computeStarRating,
  computeStats,
  computeSteeringWheelInput,
  createInitialCombo,
  createInitialUpgrades,
  damageCabinObstacle,
  DESTRUCTION_SCORE_PENALTY,
  generateRescueChunk,
  getDestructionProgress,
  getPropSpanishLabel,
  getStageCatalog,
  getStageProgress,
  getUpgradeCost,
  HIGH_SPEED_COLLISION_THRESHOLD,
  isOnBlackIce,
  resolveObstacleCollisions,
  stepCombo,
  stepEndlessSnowRegrowth,
  stepSteeringWheelAngle,
  stepStuckMeter,
  stepUfoPhysics,
  stepVehiclePhysics,
  sweepBlackIcePatches,
  sweepSnowCells,
  VEHICLE_DEFS,
} from './logic';

test('all 6 stages across alpine, highway, christmas, and lunar biomes build cleanly', () => {
  for (let s = 0; s < 6; s++) {
    const stage = buildStage(s);
    assert.ok(stage.snowCells.length > 100, `Stage ${s} should have ample snow cells`);
    assert.ok(stage.obstacles.length > 10, `Stage ${s} should have scenic obstacles`);
    assert.ok(stage.pickups.length >= 4, `Stage ${s} should have pickups`);
    assert.ok(stage.icePatches.length >= 2, `Stage ${s} should include black ice patches`);
    const destructibles = stage.obstacles.filter((o) => o.destructible);
    assert.ok(destructibles.length >= 10, `Stage ${s} should have destructible urban props`);

    for (const obs of stage.obstacles) {
      const dist = Math.hypot(obs.x - stage.spawnX, obs.z - stage.spawnZ);
      assert.ok(
        dist > obs.radius + 1.2,
        `Stage ${s} obstacle ${obs.id} too close to spawn (${dist.toFixed(2)})`,
      );
    }

    const aheadSnow = stage.snowCells.some(
      (c) => Math.abs(c.x - stage.spawnX) < 1.6 && c.z < stage.spawnZ && c.z > stage.spawnZ - 5,
    );
    assert.equal(aheadSnow, true, `Stage ${s} should have snow ahead of spawn`);
  }
});

test('upgrade costs and truck stats scale monotonically', () => {
  const upgrades = createInitialUpgrades();
  const baseStats = computeStats(upgrades);
  const cost0 = getUpgradeCost('blade', 0);
  const cost1 = getUpgradeCost('blade', 1);
  assert.ok(cost1 > cost0);
  assert.equal(canAffordUpgrade('blade', upgrades, cost0 - 1), false);
  assert.equal(canAffordUpgrade('blade', upgrades, cost0), true);

  upgrades.blade = 2;
  upgrades.engine = 2;
  upgrades.heater = 2;
  upgrades.thermos = 2;
  const upgradedStats = computeStats(upgrades);
  assert.ok(upgradedStats.bladeHalfWidth > baseStats.bladeHalfWidth);
  assert.ok(upgradedStats.maxSpeed > baseStats.maxSpeed);
  assert.ok(upgradedStats.heatRadius > baseStats.heatRadius);
  assert.ok(upgradedStats.comboDuration > baseStats.comboDuration);
  assert.ok(upgradedStats.coinMultiplier > baseStats.coinMultiplier);
});

test('combo multiplier climbs up to 8x and resets after timer expires', () => {
  assert.equal(computeComboMultiplier(0), 1);
  assert.equal(computeComboMultiplier(4), 2);
  assert.equal(computeComboMultiplier(9), 3);
  assert.equal(computeComboMultiplier(16), 4);
  assert.equal(computeComboMultiplier(55), 8);

  let combo = createInitialCombo(3.0);
  const res1 = stepCombo(combo, 0.016, 5, 3.0);
  combo = res1.combo;
  assert.equal(combo.multiplier, 2);
  assert.equal(res1.tieredUp, true);

  combo = stepCombo(combo, 3.5, 0, 3.0).combo;
  assert.equal(combo.multiplier, 1);
  assert.equal(combo.streak, 0);
});

test('sweepSnowCells clears snow in front of plow', () => {
  const stage = buildStage(0);
  const upgrades = createInitialUpgrades();
  const baseStats = computeStats(upgrades);

  const res = sweepSnowCells(
    stage.snowCells,
    stage.spawnX,
    stage.spawnZ - 2.2,
    Math.PI,
    baseStats,
    2,
    0,
  );
  assert.ok(res.clearedCells.length >= 2);
  assert.ok(res.coinsEarned > 0);
  assert.ok(res.scoreEarned > 0);

  const progress = getStageProgress(stage.snowCells);
  assert.equal(progress.clearedCount, res.clearedCells.length);
  assert.ok(progress.clearedPercent >= 1);
});

test('destroying destructible props deducts points, resets x8 combo, and tracks urban destruction', () => {
  const obstacles = [
    {
      id: 'lamp-1',
      kind: 'lamp' as const,
      x: 0,
      z: 0,
      radius: 0.6,
      rotation: 0,
      scale: 1,
      variant: 0,
      destructible: true,
      destroyed: false,
    },
    {
      id: 'cabin-1',
      kind: 'cabin' as const,
      x: 10,
      z: 0,
      radius: 2.0,
      rotation: 0,
      scale: 1,
      variant: 0,
      destructible: false,
    },
  ];

  // Colliding with destructible lamp destroys it without pushing back
  const col1 = resolveObstacleCollisions(0.4, 0, 1.0, obstacles, 20);
  assert.equal(col1.destroyedObstacles.length, 1);
  assert.equal(obstacles[0].destroyed, true);

  // Subsequent pass over destroyed lamp does not re-destroy it
  const col2 = resolveObstacleCollisions(0.4, 0, 1.0, obstacles, 20);
  assert.equal(col2.destroyedObstacles.length, 0);

  // Colliding with solid cabin pushes truck back
  const colCabin = resolveObstacleCollisions(9.0, 0, 1.0, obstacles, 20);
  assert.equal(colCabin.hitHard, true);
  assert.ok(colCabin.x <= 7.01);

  // Penalty deducts points and resets x8 combo to 1x / streak 0
  const highCombo = {
    streak: 60,
    multiplier: 8,
    timer: 2.5,
    maxTimer: 3.4,
    bestMultiplier: 8,
  };
  const penalized = applyDestructionPenalty(500, highCombo, 1);
  assert.equal(penalized.score, 380);
  assert.equal(penalized.combo.multiplier, 1);
  assert.equal(penalized.combo.streak, 0);
  assert.equal(penalized.combo.timer, 0);
  assert.equal(penalized.combo.bestMultiplier, 8);

  // Score clamps at 0
  const floorZero = applyDestructionPenalty(50, highCombo, 1);
  assert.equal(floorZero.score, 0);

  const dest = getDestructionProgress(obstacles);
  assert.equal(dest.destroyedCount, 1);
  assert.equal(dest.totalDestructible, 1);
  assert.equal(dest.destructionPercent, 100);
});

test('computeStarRating evaluates 0-3 stars based on urban destruction percent', () => {
  assert.equal(computeStarRating(0, 30, false), 3);
  assert.equal(computeStarRating(5, 30, false), 3);
  assert.equal(computeStarRating(12, 30, false), 2);
  assert.equal(computeStarRating(25, 30, false), 1);
  assert.equal(computeStarRating(30, 30, false), 0);
  assert.equal(computeStarRating(10, 30, true), 0);
});

test('computeDaylightCycle progressively darkens lighting and activates headlights', () => {
  const morning = computeDaylightCycle(0, 80);
  const sunset = computeDaylightCycle(24, 80);
  const twilight = computeDaylightCycle(50, 80);
  const night = computeDaylightCycle(80, 80);
  const overtime = computeDaylightCycle(200, 80);

  assert.equal(morning.phaseId, 'morning');
  assert.equal(morning.phaseLabel, 'Mañana');
  assert.equal(morning.visibilityPercent, 100);
  assert.equal(morning.headlightIntensity, 0);

  assert.equal(sunset.phaseId, 'sunset');
  assert.equal(sunset.phaseLabel, 'Atardecer');
  assert.ok(sunset.dirIntensity < morning.dirIntensity);
  assert.ok(sunset.hemiIntensity < morning.hemiIntensity);
  assert.ok(sunset.envIntensity < morning.envIntensity);
  assert.ok(sunset.fogDensity > morning.fogDensity);
  assert.ok(sunset.headlightIntensity > 0);

  assert.equal(twilight.phaseId, 'twilight');
  assert.equal(twilight.phaseLabel, 'Crepúsculo');
  assert.ok(twilight.dirIntensity < sunset.dirIntensity);
  assert.ok(twilight.headlightIntensity > sunset.headlightIntensity);

  assert.equal(night.phaseId, 'night');
  assert.equal(night.phaseLabel, 'Noche');
  assert.equal(night.visibilityPercent, 25);
  assert.ok(night.dirIntensity < twilight.dirIntensity);
  assert.ok(night.hemiIntensity < twilight.hemiIntensity);
  assert.ok(night.fogDensity > twilight.fogDensity);
  assert.ok(night.headlightIntensity > twilight.headlightIntensity);
  assert.ok(night.emissiveScale > morning.emissiveScale);

  // Progress clamps cleanly at 1.0 beyond stage cycle duration
  assert.equal(overtime.progress, 1);
  assert.equal(overtime.visibilityPercent, 25);
});

test('cabin collisions report hitCabin and deduct more points than prop destruction', () => {
  assert.ok(CABIN_HIT_SCORE_PENALTY > DESTRUCTION_SCORE_PENALTY);
  const stage = buildStage(0);
  const cabin = stage.obstacles.find((o) => o.kind === 'cabin');
  assert.ok(cabin, 'Stage 0 should have cabins');

  const hit = resolveObstacleCollisions(cabin.x, cabin.z + cabin.radius + 0.3, 1.12, stage.obstacles, 22);
  assert.equal(hit.hitHard, true);
  assert.equal(hit.hitCabin?.id, cabin.id);

  const pen = applyCabinCollisionPenalty(400);
  assert.equal(pen.pointsLost, CABIN_HIT_SCORE_PENALTY);
  assert.equal(pen.score, 400 - CABIN_HIT_SCORE_PENALTY);

  const zeroFloor = applyCabinCollisionPenalty(50);
  assert.equal(zeroFloor.score, 0);
});

test('all 6 stages contain unobstructed hidden snow pockets and catalog maps difficulty tiers & biomes', () => {
  for (let s = 0; s < 6; s++) {
    const stage = buildStage(s);
    const hidden = stage.snowCells.filter((c) => c.hidden);
    assert.ok(hidden.length >= 6, `Stage ${s} should have hidden snow cells`);

    for (const hc of hidden) {
      for (const obs of stage.obstacles) {
        const dist = Math.hypot(hc.x - obs.x, hc.z - obs.z);
        assert.ok(
          dist > obs.radius + 0.45,
          `Hidden snow (${hc.gx},${hc.gz}) overlaps ${obs.id} in stage ${s}`,
        );
      }
    }

    const firstHidden = hidden[0];
    const stats = computeStats(createInitialUpgrades());
    const sweep = sweepSnowCells(
      stage.snowCells,
      firstHidden.x,
      firstHidden.z - 1.48,
      0,
      stats,
      1,
      2,
    );
    assert.ok(sweep.hiddenClearedCount >= 1);
  }

  const catalog = getStageCatalog({
    1: { bestScore: 2450, bestStars: 3, cleared: true },
  });
  assert.equal(catalog.length, 6);
  assert.deepEqual(
    catalog.map((c) => c.difficulty),
    ['facil', 'medio', 'dificil', 'medio', 'dificil', 'dificil'],
  );
  assert.deepEqual(
    catalog.map((c) => c.biome),
    ['alpine', 'alpine', 'alpine', 'highway', 'christmas', 'lunar'],
  );
  assert.equal(catalog[1].bestScore, 2450);
  assert.equal(catalog[1].bestStars, 3);
  assert.equal(catalog[1].cleared, true);
});

test('vehicle physics cannot spin in place when stationary and curves realistically in forward and reverse', () => {
  const stats = computeStats(createInitialUpgrades());
  let state = {
    x: 0,
    z: 0,
    yaw: 0,
    speed: 0,
    lateralSpeed: 0,
    steerAngle: 0,
  };

  // Holding Left while parked turns front wheels only; chassis yaw stays 0
  for (let i = 0; i < 15; i++) {
    const res = stepVehiclePhysics(state, {
      throttle: 0,
      steerInput: 1,
      isBoosting: false,
      isPlowingSnow: false,
      dt: 0.02,
      stats,
    });
    state = res;
    assert.equal(res.yaw, 0, 'Stationary truck must not spin on its own axis');
    assert.equal(res.yawRate, 0);
  }
  assert.ok(state.steerAngle > 0.4, 'Front wheels should turn toward left lock while stationary');

  // Accelerating forward with left steering curves yaw positively (+yaw) and moves forward-left
  for (let i = 0; i < 20; i++) {
    state = stepVehiclePhysics(state, {
      throttle: 1,
      steerInput: 1,
      isBoosting: false,
      isPlowingSnow: false,
      dt: 0.02,
      stats,
    });
  }
  assert.ok(state.speed > 3, 'Truck should accelerate forward');
  assert.ok(state.yaw > 0.25, 'Turning left while moving forward should rotate yaw positively');
  assert.ok(state.x > 0 && state.z > 0, 'Truck should advance forward-left');

  // Pressing reverse while moving forward engages braking before moving backward
  const brakeStep = stepVehiclePhysics(state, {
    throttle: -1,
    steerInput: 0,
    isBoosting: false,
    isPlowingSnow: false,
    dt: 0.02,
    stats,
  });
  assert.equal(brakeStep.isBraking, true);
  assert.ok(brakeStep.speed < state.speed);

  // Reversing with left steering swings nose right (yaw decreases)
  let revState = {
    x: 0,
    z: 0,
    yaw: 0,
    speed: -3.0,
    lateralSpeed: 0,
    steerAngle: 0.5,
  };
  const revStep = stepVehiclePhysics(revState, {
    throttle: -1,
    steerInput: 1,
    isBoosting: false,
    isPlowingSnow: false,
    dt: 0.03,
    stats,
  });
  assert.ok(revStep.yaw < 0, 'Reversing with left wheel lock should swing nose right (-yaw)');
});

test('dynamic weather triggers snowstorms that lower visibility, increase fog, and reduce tire grip', () => {
  const clear = computeDynamicWeather(2, 0);
  const flurry = computeDynamicWeather(16, 0);
  const storm = computeDynamicWeather(27, 0);

  assert.equal(clear.kind, 'clear');
  assert.equal(clear.gripMultiplier, 1);
  assert.equal(clear.visibilityScale, 1);

  assert.equal(flurry.kind, 'flurry');
  assert.ok(flurry.gripMultiplier < clear.gripMultiplier);

  assert.equal(storm.kind, 'snowstorm');
  assert.ok(storm.intensity >= 0.9);
  assert.ok(storm.visibilityScale < 0.65);
  assert.ok(storm.fogBoost > 0.01);
  assert.ok(storm.gripMultiplier <= 0.45);

  // Verify snowstorm grip visibly produces stronger lateral slide & longer braking distance
  const stats = computeStats(createInitialUpgrades());
  const baseState = {
    x: 0,
    z: 0,
    yaw: 0,
    speed: 8.5,
    lateralSpeed: 0,
    steerAngle: 0.45,
  };

  let clearTurn = baseState;
  let stormTurn = baseState;
  for (let i = 0; i < 12; i++) {
    clearTurn = stepVehiclePhysics(clearTurn, {
      throttle: 1,
      steerInput: 1,
      isBoosting: false,
      isPlowingSnow: false,
      weatherGripMultiplier: clear.gripMultiplier,
      weatherAccelMultiplier: clear.accelMultiplier,
      dt: 0.03,
      stats,
    });
    stormTurn = stepVehiclePhysics(stormTurn, {
      throttle: 1,
      steerInput: 1,
      isBoosting: false,
      isPlowingSnow: false,
      weatherGripMultiplier: storm.gripMultiplier,
      weatherAccelMultiplier: storm.accelMultiplier,
      dt: 0.03,
      stats,
    });
  }
  assert.ok(
    Math.abs(stormTurn.lateralSpeed) > Math.abs(clearTurn.lateralSpeed) * 1.5,
    'Snowstorm should produce stronger lateral drift than clear weather',
  );

  const clearBrake = stepVehiclePhysics(baseState, {
    throttle: -1,
    steerInput: 0,
    isBoosting: false,
    isPlowingSnow: false,
    weatherGripMultiplier: clear.gripMultiplier,
    dt: 0.05,
    stats,
  });
  const stormBrake = stepVehiclePhysics(baseState, {
    throttle: -1,
    steerInput: 0,
    isBoosting: false,
    isPlowingSnow: false,
    weatherGripMultiplier: storm.gripMultiplier,
    dt: 0.05,
    stats,
  });
  assert.ok(
    stormBrake.speed > clearBrake.speed,
    'Braking in a snowstorm should retain more speed (longer stopping distance)',
  );
});

test('vehicle catalog lists 4 distinct vehicles with UFO pivot, Snowmobile agility, and Crawler deep-snow & ice traits', () => {
  assert.equal(VEHICLE_DEFS.length, 4);
  assert.deepEqual(
    VEHICLE_DEFS.map((v) => v.id),
    ['truck', 'ufo', 'snowmobile', 'crawler'],
  );
  assert.equal(VEHICLE_DEFS[0].canPivotInPlace, false);
  assert.equal(VEHICLE_DEFS[1].canPivotInPlace, true);
  assert.equal(VEHICLE_DEFS[1].hasSpecialBeam, true);
  assert.equal(VEHICLE_DEFS[2].unlockCost, 80);
  assert.equal(VEHICLE_DEFS[3].unlockCost, 160);
  assert.equal(VEHICLE_DEFS[3].iceImmune, true);
  assert.equal(VEHICLE_DEFS[3].deepSnowBreaker, true);

  const up = createInitialUpgrades();
  const truckStats = computeStats(up, 'truck');
  const snowStats = computeStats(up, 'snowmobile');
  const crawlerStats = computeStats(up, 'crawler');

  assert.ok(snowStats.maxSpeed > truckStats.maxSpeed);
  assert.ok(snowStats.bladeHalfWidth < truckStats.bladeHalfWidth);
  assert.ok(crawlerStats.bladeHalfWidth > truckStats.bladeHalfWidth);
  assert.ok(crawlerStats.maxSpeed < truckStats.maxSpeed);
  assert.equal(crawlerStats.deepSnowBreaker, true);

  // Crawler clears depth-3 snow in 1 pass even with heater level 0
  const stage = buildStage(2);
  const deepCell = stage.snowCells.find((c) => c.depth === 3);
  assert.ok(deepCell, 'Mirador de la Cumbre should have depth-3 banks');
  const sweepCrawler = sweepSnowCells(
    [deepCell],
    deepCell.x,
    deepCell.z - 1.48,
    0,
    crawlerStats,
    1,
    0,
  );
  assert.equal(sweepCrawler.clearedCells.length, 1);

  let ufoState = {
    x: 4,
    z: -3,
    yaw: 0,
    speed: 0,
    lateralSpeed: 0,
    steerAngle: 0,
  };

  for (let i = 0; i < 15; i++) {
    ufoState = stepUfoPhysics(ufoState, {
      throttle: 0,
      steerInput: 1,
      isBoosting: false,
      isPlowingSnow: false,
      dt: 0.02,
      stats: computeStats(createInitialUpgrades(), 'ufo'),
    });
  }

  assert.equal(ufoState.x, 4, 'Stationary UFO pivot keeps x position');
  assert.equal(ufoState.z, -3, 'Stationary UFO pivot keeps z position');
  assert.ok(ufoState.yaw > 0.9, 'UFO must spin freely on its own axis while stationary');
});

test('high-speed collisions increase penalty points and spatial listener aligns with camera view', () => {
  const slowProp = computeSpeedCollisionPenalty(DESTRUCTION_SCORE_PENALTY, 3.2);
  assert.equal(slowProp.isHighSpeed, false);
  assert.equal(slowProp.pointsLost, DESTRUCTION_SCORE_PENALTY);

  const fastProp = computeSpeedCollisionPenalty(
    DESTRUCTION_SCORE_PENALTY,
    HIGH_SPEED_COLLISION_THRESHOLD + 2.0,
  );
  assert.equal(fastProp.isHighSpeed, true);
  assert.ok(fastProp.pointsLost > DESTRUCTION_SCORE_PENALTY);

  const turboProp = computeSpeedCollisionPenalty(DESTRUCTION_SCORE_PENALTY, 12.0);
  assert.ok(turboProp.pointsLost >= fastProp.pointsLost);

  const combo = {
    streak: 25,
    multiplier: 5,
    timer: 2.0,
    maxTimer: 3.4,
    bestMultiplier: 5,
  };
  const slowDestruct = applyDestructionPenalty(1000, combo, 1, 2.5);
  const fastDestruct = applyDestructionPenalty(1000, combo, 1, 10.5);
  assert.equal(slowDestruct.isHighSpeed, false);
  assert.equal(fastDestruct.isHighSpeed, true);
  assert.ok(fastDestruct.pointsLost > slowDestruct.pointsLost);
  assert.ok(fastDestruct.score < slowDestruct.score);

  const slowCabin = applyCabinCollisionPenalty(1000, 2.0);
  const fastCabin = applyCabinCollisionPenalty(1000, 10.5);
  assert.equal(slowCabin.isHighSpeed, false);
  assert.equal(fastCabin.isHighSpeed, true);
  assert.ok(fastCabin.pointsLost > slowCabin.pointsLost);
  assert.ok(fastCabin.pointsLost > fastDestruct.pointsLost);

  assert.equal(getPropSpanishLabel('lamp'), 'Farol');
  assert.equal(getPropSpanishLabel('boulder'), 'Roca');
  assert.equal(getPropSpanishLabel('pine'), 'Pino');
  assert.equal(getPropSpanishLabel('snowman'), 'Muñeco de nieve');
  assert.equal(getPropSpanishLabel('cabin'), 'Cabaña');

  const pose = computeSpatialListenerFromCamera(0, 10, 10, 0, 0, 0, 7.0);
  const fwdLen = Math.hypot(pose.forwardX, pose.forwardY, pose.forwardZ);
  const upLen = Math.hypot(pose.upX, pose.upY, pose.upZ);
  const dot = pose.forwardX * pose.upX + pose.forwardY * pose.upY + pose.forwardZ * pose.upZ;
  assert.ok(Math.abs(fwdLen - 1) < 1e-6);
  assert.ok(Math.abs(upLen - 1) < 1e-6);
  assert.ok(Math.abs(dot) < 1e-6, 'Listener forward and up vectors must be orthogonal');
  assert.ok(pose.z > 0 && pose.y > 0, 'Virtual listener should sit behind lookAt toward camera');
});

test('mobile joystick and steering wheel helpers enforce deadzones, radial clamping, and steering direction', () => {
  const idleJoy = computeJoystickAxes(3, -3, 50);
  assert.equal(idleJoy.throttle, 0);
  assert.equal(idleJoy.steerInput, 0);

  const fwdJoy = computeJoystickAxes(0, -100, 50);
  assert.equal(fwdJoy.throttle, 1);
  assert.equal(fwdJoy.steerInput, 0);
  assert.equal(fwdJoy.clampedY, -50);

  const leftJoy = computeJoystickAxes(-50, 0, 50);
  assert.equal(leftJoy.throttle, 0);
  assert.equal(leftJoy.steerInput, 1);

  const rightRevJoy = computeJoystickAxes(35, 35, 50);
  assert.ok(rightRevJoy.throttle < 0);
  assert.ok(rightRevJoy.steerInput < 0);

  const idleWheel = computeSteeringWheelInput(2, 60);
  assert.equal(idleWheel.steerInput, 0);
  assert.equal(idleWheel.wheelDegrees, 0);

  const leftWheel = computeSteeringWheelInput(-60, 60);
  assert.equal(leftWheel.steerInput, 1);
  assert.ok(leftWheel.wheelDegrees < -100);

  const rightWheel = computeSteeringWheelInput(60, 60);
  assert.equal(rightWheel.steerInput, -1);
  assert.ok(rightWheel.wheelDegrees > 100);
});

test('endless stage includes stranded cars, regrows snow over time, and applies car collision penalties & vehicle damage', () => {
  const endless = buildEndlessStage();
  const cars = endless.obstacles.filter((o) => o.kind === 'car');
  assert.ok(cars.length >= 4, 'Endless stage must include stranded cars');
  assert.equal(getPropSpanishLabel('car'), 'Auto Varado');

  // Verify spawn corridor is clear of cars and cabins
  for (const obs of endless.obstacles) {
    assert.ok(Math.hypot(obs.x - endless.spawnX, obs.z - endless.spawnZ) > obs.radius + 1.2);
  }

  // Colliding with a stranded car reports hitCar and penalizes score/combo + damages vehicle
  const firstCar = cars[0];
  const hit = resolveObstacleCollisions(firstCar.x, firstCar.z + firstCar.radius + 0.3, 1.12, endless.obstacles, 22);
  assert.equal(hit.hitHard, true);
  assert.equal(hit.hitCar?.id, firstCar.id);

  const highCombo = { streak: 30, multiplier: 5, timer: 2.0, maxTimer: 3.4, bestMultiplier: 5 };
  const carPen = applyCarCollisionPenalty(800, highCombo, 8.5);
  assert.ok(carPen.pointsLost > CAR_HIT_SCORE_PENALTY);
  assert.equal(carPen.combo.multiplier, 1);
  assert.equal(carPen.combo.streak, 0);

  assert.ok(computeCollisionVehicleDamage('car', 9.0) > computeCollisionVehicleDamage('car', 2.0));
  assert.ok(computeCollisionVehicleDamage('cabin', 9.0) >= computeCollisionVehicleDamage('lamp', 9.0));

  // Clear first 10 snow cells and confirm snow regrows during a storm
  const sampleCells = endless.snowCells.slice(0, 10);
  sampleCells.forEach((c) => {
    c.cleared = true;
    c.depth = 0;
  });

  let totalRegrown = 0;
  for (let i = 0; i < 12; i++) {
    totalRegrown += stepEndlessSnowRegrowth(sampleCells, 99, 99, 1.0, 1.0, 40);
  }
  assert.ok(totalRegrown >= 8, 'Cleared snow should regrow during endless snowstorm');
  assert.ok(sampleCells.some((c) => !c.cleared && c.depth >= 1));

  // Infinite daylight ping-pongs cleanly
  assert.equal(computeInfiniteDaylightElapsed(0, 70), 0);
  assert.equal(computeInfiniteDaylightElapsed(70, 70), 70);
  assert.equal(computeInfiniteDaylightElapsed(100, 70), 40);
});

test('stuck meter climbs in deep snow when stalled and drains when boosting or driving fast', () => {
  let stuck = 0;
  let bogged = false;
  for (let i = 0; i < 80; i++) {
    const res = stepStuckMeter(stuck, {
      dt: 0.05,
      speed: 0.4,
      throttle: 0.5,
      isBoosting: false,
      inSnowDepth: 3,
      weatherIntensity: 0.9,
      heaterLevel: 0,
      isUfo: false,
    });
    stuck = res.stuckPercent;
    bogged = res.isBoggedDown;
  }
  assert.equal(bogged, true);
  assert.ok(stuck >= 90, `Stuck meter should climb toward 100 when bogged down (got ${stuck})`);

  // Turbo immediately clears bogging and drains stuck meter rapidly
  for (let i = 0; i < 40; i++) {
    const res = stepStuckMeter(stuck, {
      dt: 0.05,
      speed: 4.5,
      throttle: 1,
      isBoosting: true,
      inSnowDepth: 2,
      weatherIntensity: 0.9,
      heaterLevel: 0,
      isUfo: false,
    });
    stuck = res.stuckPercent;
    bogged = res.isBoggedDown;
  }
  assert.equal(bogged, false);
  assert.equal(stuck, 0, 'Turbo / speed should drain stuck meter back to zero');
});

test('infinite rescue road generates contiguous chunks with alternating car and cabin rescue missions', () => {
  const c0 = generateRescueChunk(0, 0);
  const c1 = generateRescueChunk(1, c0.snowCells.length);
  const c2 = generateRescueChunk(2, c0.snowCells.length + c1.snowCells.length);

  assert.equal(c0.rescueMission, null);
  assert.ok(c1.rescueMission && c1.rescueMission.targetKind === 'car');
  assert.ok(c2.rescueMission && c2.rescueMission.targetKind === 'cabin');
  assert.ok(c1.zMax <= c0.zMin + 1.5 && c1.zMin < c0.zMin, 'Chunks advance continuously along -Z');
  assert.ok(c2.zMin < c1.zMin);

  // Every rescue cell in chunk 1 is reachable without touching solid obstacles
  const mission1 = c1.rescueMission!;
  const rescueCells1 = c1.snowCells.filter((cell) => cell.rescueId === mission1.id);
  assert.equal(rescueCells1.length, mission1.totalCells);
  assert.ok(rescueCells1.length >= 3);

  for (const cell of rescueCells1) {
    for (const obs of c1.obstacles) {
      assert.ok(
        Math.hypot(cell.x - obs.x, cell.z - obs.z) > obs.radius + 0.4,
        `Rescue snow cell overlaps ${obs.id}`,
      );
    }
  }
});

test('cabins have HP, degrade across repeated hits, collapse at 0 HP, and lower stars & increase destruction', () => {
  const stage = buildStage(0);
  const cabin = stage.obstacles.find((o) => o.kind === 'cabin');
  assert.ok(cabin, 'Stage 0 should contain cabins');
  assert.equal(cabin.hp, CABIN_MAX_HP);
  assert.equal(cabin.maxHp, CABIN_MAX_HP);
  assert.equal(cabin.destroyed, false);

  let combo = {
    streak: 30,
    multiplier: 5,
    timer: 2.5,
    maxTimer: 3.4,
    bestMultiplier: 5,
  };
  let score = 2000;

  // First moderate hit damages cabin without destroying it
  const hit1 = damageCabinObstacle(cabin, 4.0, score, combo);
  assert.equal(hit1.destroyed, false);
  assert.ok(hit1.remainingHp > 0 && hit1.remainingHp < CABIN_MAX_HP);
  assert.equal(cabin.destroyed, false);
  assert.equal(hit1.pointsLost, CABIN_HIT_SCORE_PENALTY);
  score = hit1.score;
  combo = hit1.combo;

  // Subsequent high-speed hits bring HP down to 0 and collapse the cabin
  let finalHit = hit1;
  for (let i = 0; i < 4 && !finalHit.destroyed; i++) {
    finalHit = damageCabinObstacle(cabin, 9.5, score, combo);
    score = finalHit.score;
    combo = finalHit.combo;
  }

  assert.equal(finalHit.destroyed, true);
  assert.equal(finalHit.remainingHp, 0);
  assert.equal(cabin.destroyed, true);
  assert.ok(finalHit.pointsLost >= CABIN_DESTROY_SCORE_PENALTY);
  assert.equal(finalHit.combo.multiplier, 1);
  assert.equal(finalHit.combo.streak, 0);

  // Collapsed cabin counts toward urban destruction and drops star rating
  const destAfterOne = getDestructionProgress(stage.obstacles);
  assert.ok(destAfterOne.destructionPercent > 5);
  assert.ok(computeStarRating(destAfterOne.destructionPercent, stage.maxDestructionPercent, false) < 3);

  // Once destroyed, player passes through the collapsed cabin footprint
  const postHit = resolveObstacleCollisions(cabin.x, cabin.z, 1.12, stage.obstacles, 22);
  assert.equal(postHit.hitCabin, null);
});

test('black ice slicks drop tire grip except on Crawler, UFO beam clears nearby snow & pickups, and radar captures remaining objectives', () => {
  const highway = buildStage(3);
  assert.equal(highway.biome, 'highway');
  assert.ok(highway.obstacles.some((o) => o.kind === 'car'), 'Highway should feature stranded cars');

  const ice = highway.icePatches[0];
  assert.equal(isOnBlackIce(ice.x, ice.z, highway.icePatches), true);
  assert.equal(isOnBlackIce(highway.spawnX, highway.spawnZ, highway.icePatches), false);

  assert.equal(computeEffectiveGrip(1.0, true, 'truck'), 0.24);
  assert.equal(computeEffectiveGrip(0.4, true, 'snowmobile'), 0.24);
  assert.equal(computeEffectiveGrip(0.35, true, 'crawler'), 1.0);

  // UFO Abductor Beam clears surrounding snow & collects nearby pickups
  const ufoStats = computeStats(createInitialUpgrades(), 'ufo');
  const targetPickup = highway.pickups[0];
  const beamRes = applyUfoBeamPulse(
    highway.snowCells,
    highway.pickups,
    targetPickup.x,
    targetPickup.z,
    4.2,
    ufoStats,
    2,
  );
  assert.ok(beamRes.clearedCells.length >= 1 || targetPickup.collected);
  assert.equal(targetPickup.collected, true);
  assert.ok(beamRes.coinsEarned > 0);
  assert.ok(beamRes.boostBonus > 0);

  // Radar reports remaining snow, hidden pockets, ice slicks, and active rescue beacon
  const radar = buildRadarSnapshot(
    highway.snowCells,
    highway.icePatches,
    { x: 2, z: -4 },
    highway.spawnX,
    highway.spawnZ,
    Math.PI,
    0,
    0,
    24,
  );
  assert.ok(radar.dots.some((d) => d.kind === 'snow'));
  assert.ok(radar.dots.some((d) => d.kind === 'hidden'));
  assert.ok(radar.dots.some((d) => d.kind === 'ice'));
  assert.ok(radar.dots.some((d) => d.kind === 'rescue'));
});

test('steering wheel rotates smoothly up to +-180 degrees without jumping', () => {
  // Start at top (0, -40) => -PI/2, drag clockwise 160 degrees toward bottom-right
  let deg = 0;
  let prevRad: number | null = null;
  let steer = 0;
  const steps = 10;
  for (let i = 0; i <= steps; i++) {
    const theta = -Math.PI / 2 + (i / steps) * (Math.PI * 0.9); // ~162 degrees clockwise
    const res = stepSteeringWheelAngle(deg, prevRad, Math.cos(theta) * 42, Math.sin(theta) * 42);
    deg = res.wheelDegrees;
    prevRad = res.pointerAngleRad;
    steer = res.steerInput;
  }
  assert.ok(deg > 150 && deg <= 180, `Expected near 162 deg clockwise rotation, got ${deg}`);
  assert.ok(steer < -0.8, 'Clockwise wheel turn maps to strong right steer');

  // Further clockwise drag clamps cleanly at +180 and delivers full -1 steer
  const over = stepSteeringWheelAngle(175, 0, Math.cos(0.4) * 42, Math.sin(0.4) * 42);
  assert.equal(over.wheelDegrees, 180);
  assert.equal(over.steerInput, -1);

  // Counter-clockwise drag clamps cleanly at -180 and delivers full +1 steer
  const leftOver = stepSteeringWheelAngle(-175, Math.PI, Math.cos(Math.PI - 0.4) * 42, Math.sin(Math.PI - 0.4) * 42);
  assert.equal(leftOver.wheelDegrees, -180);
  assert.equal(leftOver.steerInput, 1);

  // Near-center hub touch (< 10px) keeps angle steady without atan2 jitter
  const hubHold = stepSteeringWheelAngle(-140, 1.2, 2, -3);
  assert.equal(hubHold.wheelDegrees, -140);
  assert.equal(hubHold.pointerAngleRad, 1.2);
});

test('black ice blocks resist clearing across hits, damage non-crawler vehicles, and clear from radar once shattered', () => {
  const highway = buildStage(3);
  const ice = highway.icePatches[0];
  const truckStats = computeStats(createInitialUpgrades(), 'truck');
  const crawlerStats = computeStats(createInitialUpgrades(), 'crawler');

  // First scrape on Truck chips HP, deals minor damage, slows truck, and keeps patch active
  const hit1 = sweepBlackIcePatches(highway.icePatches, ice.x, ice.z, 0, truckStats, 'truck', 0);
  assert.equal(hit1.hitPatches.length, 1);
  assert.equal(hit1.clearedPatches.length, 0);
  assert.ok(hit1.vehicleDamage > 0);
  assert.ok(hit1.scoreDelta < 0);
  assert.ok(hit1.speedScale < 0.75);
  assert.equal(isOnBlackIce(ice.x, ice.z, highway.icePatches), true);

  // Crawler takes 0 damage and breaks remaining HP cleanly
  const hit2 = sweepBlackIcePatches(highway.icePatches, ice.x, ice.z, 0, crawlerStats, 'crawler', 0);
  assert.equal(hit2.vehicleDamage, 0);
  assert.equal(hit2.clearedPatches.length, 1);
  assert.ok(hit2.coinsEarned > 0);
  assert.equal(isOnBlackIce(ice.x, ice.z, highway.icePatches), false);

  const radarAfter = buildRadarSnapshot(
    highway.snowCells,
    highway.icePatches,
    null,
    highway.spawnX,
    highway.spawnZ,
    Math.PI,
    0,
    0,
    24,
  );
  assert.ok(!radarAfter.dots.some((d) => d.kind === 'ice' && Math.hypot(d.x - ice.x, d.z - ice.z) < 0.1));
});

test('snowmobile skims over medium/deep snow and reverse-into-snow stuck system scales by vehicle & drains health', () => {
  const snowStats = computeStats(createInitialUpgrades(), 'snowmobile');
  assert.equal(snowStats.weakPlow, true);

  const deepCell = {
    index: 0,
    gx: 0,
    gz: 0,
    x: 0,
    z: 1.5,
    initialDepth: 2,
    depth: 2,
    visualHeight: 0.5,
    cleared: false,
  };
  const lightCell = {
    index: 1,
    gx: 1,
    gz: 0,
    x: 0.2,
    z: 1.5,
    initialDepth: 1,
    depth: 1,
    visualHeight: 0.36,
    cleared: false,
  };

  // Throttled tick: snowmobile rides over both without clearing
  const glideSweep = sweepSnowCells([deepCell, lightCell], 0, 0, 0, snowStats, 1, 0, false);
  assert.equal(glideSweep.clearedCells.length, 0);
  assert.equal(deepCell.depth, 2);
  assert.equal(lightCell.depth, 1);

  // Even on a shave tick, snowmobile leaves depth>=2 untouched and shaves only powder
  const shaveSweep = sweepSnowCells([deepCell, lightCell], 0, 0, 0, snowStats, 1, 0, true);
  assert.equal(deepCell.depth, 2);
  assert.equal(lightCell.cleared, true);

  // Reverse into snow: UFO stays 0% and takes 0 health damage; Snowmobile gets stuck faster than Truck
  const ufoRev = stepStuckMeter(40, {
    dt: 0.05,
    speed: -2.0,
    throttle: -1,
    isBoosting: false,
    inSnowDepth: 3,
    weatherIntensity: 1,
    heaterLevel: 0,
    vehicleId: 'ufo',
  });
  assert.equal(ufoRev.stuckPercent, 0);
  assert.equal(ufoRev.isReversingInSnow, false);
  assert.equal(ufoRev.stuckHealthDamage, 0);

  let snowStuck = 0;
  let truckStuck = 0;
  for (let i = 0; i < 20; i++) {
    const sRes = stepStuckMeter(snowStuck, {
      dt: 0.05,
      speed: -1.4,
      throttle: -1,
      isBoosting: false,
      inSnowDepth: 1,
      weatherIntensity: 0,
      heaterLevel: 0,
      vehicleId: 'snowmobile',
    });
    assert.equal(sRes.isReversingInSnow, true);
    snowStuck = sRes.stuckPercent;

    const tRes = stepStuckMeter(truckStuck, {
      dt: 0.05,
      speed: -1.4,
      throttle: -1,
      isBoosting: false,
      inSnowDepth: 1,
      weatherIntensity: 0,
      heaterLevel: 0,
      vehicleId: 'truck',
    });
    truckStuck = tRes.stuckPercent;
  }
  assert.ok(snowStuck > truckStuck, `Snowmobile (${snowStuck}) should bog faster than Truck (${truckStuck})`);

  // Staying stuck drains vehicle health down to 0%
  let hp = 100;
  let stuck = 70;
  for (let i = 0; i < 200 && hp > 0; i++) {
    const res = stepStuckMeter(stuck, {
      dt: 0.05,
      speed: -0.2,
      throttle: -0.5,
      isBoosting: false,
      inSnowDepth: 3,
      weatherIntensity: 0.8,
      heaterLevel: 0,
      vehicleId: 'truck',
    });
    stuck = res.stuckPercent;
    hp = Math.max(0, hp - res.stuckHealthDamage);
  }
  assert.equal(hp, 0, 'Remaining stuck in snow should drain vehicle health all the way to 0');

  // Escape forward: Truck recovers much faster than Snowmobile from the same 60% stuck
  let snowEscape = 60;
  let truckEscape = 60;
  for (let i = 0; i < 15; i++) {
    snowEscape = stepStuckMeter(snowEscape, {
      dt: 0.05,
      speed: 2.5,
      throttle: 1,
      isBoosting: false,
      inSnowDepth: 0,
      weatherIntensity: 0,
      heaterLevel: 0,
      vehicleId: 'snowmobile',
    }).stuckPercent;
    truckEscape = stepStuckMeter(truckEscape, {
      dt: 0.05,
      speed: 2.5,
      throttle: 1,
      isBoosting: false,
      inSnowDepth: 0,
      weatherIntensity: 0,
      heaterLevel: 0,
      vehicleId: 'truck',
    }).stuckPercent;
  }
  assert.ok(truckEscape < snowEscape, `Truck (${truckEscape}) should escape faster than Snowmobile (${snowEscape})`);
});


