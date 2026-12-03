import * as THREE from 'three';
import type { UpgradeLevels } from '../game/types';
import type { ProceduralTextures } from './textures';

export interface PlowTruckRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  bladeGroup: THREE.Group;
  bladeWings: THREE.Mesh[];
  heatedEdgeMat: THREE.MeshStandardMaterial;
  exhaustStacks: THREE.Mesh[];
  beaconPivot: THREE.Group;
  frontWheelSteers: THREE.Group[];
  wheels: THREE.Group[];
  thermosBadge: THREE.Mesh;
  applyUpgrades: (upgrades: UpgradeLevels) => void;
  setLightingState: (
    headlightIntensity: number,
    headlightPoolOpacity: number,
    emissiveScale: number,
  ) => void;
  updateVisuals: (
    dt: number,
    speed: number,
    steerAngle: number,
    yawRate: number,
    accelRate: number,
    isBoosting: boolean,
    isPlowing: boolean,
    isBraking?: boolean,
  ) => void;
}

export function createPlowTruck(textures: ProceduralTextures): PlowTruckRig {
  const root = new THREE.Group();

  // Contact shadow grounding
  const shadowGeo = new THREE.PlaneGeometry(3.8, 4.6);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadow,
    transparent: true,
    depthWrite: false,
    opacity: 0.55,
  });
  const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
  shadowMesh.position.y = 0.025;
  root.add(shadowMesh);

  // Materials with strong roughness/metalness contrast
  const chassisMat = new THREE.MeshStandardMaterial({
    color: 0x262b36,
    roughness: 0.72,
    metalness: 0.35,
  });
  const cabPaintMat = new THREE.MeshPhysicalMaterial({
    color: 0xd9483b, // Warm alpine fire-engine crimson
    roughness: 0.28,
    metalness: 0.18,
    clearcoat: 0.65,
    clearcoatRoughness: 0.18,
  });
  const creamTrimMat = new THREE.MeshStandardMaterial({
    color: 0xf7efe2,
    roughness: 0.45,
    metalness: 0.05,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xffd796,
    emissive: 0xff9f43,
    emissiveIntensity: 0.42,
    roughness: 0.12,
    metalness: 0.2,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe6edf5,
    roughness: 0.18,
    metalness: 0.88,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x1e222b,
    roughness: 0.88,
    metalness: 0.04,
  });
  const bladeYellowMat = new THREE.MeshStandardMaterial({
    color: 0xf4a62a,
    roughness: 0.36,
    metalness: 0.28,
  });
  const heatedEdgeMat = new THREE.MeshStandardMaterial({
    color: 0x333842,
    emissive: 0xff6b1a,
    emissiveIntensity: 0.0,
    roughness: 0.45,
    metalness: 0.55,
  });
  const woodBedMat = new THREE.MeshStandardMaterial({
    map: textures.woodAlbedo,
    color: 0xffffff,
    roughness: 0.82,
    metalness: 0.02,
  });

  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  // 1. Heavy steel chassis frame
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.26, 2.75), chassisMat);
  chassis.position.set(0, 0.46, -0.05);
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  bodyGroup.add(chassis);

  // 2. Front hood & radiator grille
  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.58, 0.95), cabPaintMat);
  hood.position.set(0, 0.85, 0.72);
  hood.castShadow = true;
  hood.receiveShadow = true;
  bodyGroup.add(hood);

  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.36, 0.08), chromeMat);
  grille.position.set(0, 0.82, 1.21);
  bodyGroup.add(grille);

  // 3. Cozy Cab with cream roof & glowing warm windshield
  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.82, 1.02), cabPaintMat);
  cab.position.set(0, 1.18, -0.08);
  cab.castShadow = true;
  cab.receiveShadow = true;
  bodyGroup.add(cab);

  const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.14, 1.12), creamTrimMat);
  cabRoof.position.set(0, 1.62, -0.08);
  cabRoof.castShadow = true;
  bodyGroup.add(cabRoof);

  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.44, 0.06), glassMat);
  windshield.position.set(0, 1.32, 0.44);
  bodyGroup.add(windshield);

  const sideWindows = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.38, 0.74), glassMat);
  sideWindows.position.set(0, 1.32, -0.08);
  bodyGroup.add(sideWindows);

  // 4. Rear Timber Salt-Spreader Cargo Bed + Tail/Brake Lights
  const cargoBed = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.48, 1.1), woodBedMat);
  cargoBed.position.set(0, 0.82, -1.04);
  cargoBed.castShadow = true;
  cargoBed.receiveShadow = true;
  bodyGroup.add(cargoBed);

  const tailLightMat = new THREE.MeshStandardMaterial({
    color: 0xb91c1c,
    emissive: 0xef4444,
    emissiveIntensity: 0.35,
    roughness: 0.2,
  });
  const tlGeo = new THREE.BoxGeometry(0.24, 0.12, 0.06);
  [-0.52, 0.52].forEach((tx) => {
    const tl = new THREE.Mesh(tlGeo, tailLightMat);
    tl.position.set(tx, 0.72, -1.59);
    bodyGroup.add(tl);
  });

  // Warm Cocoa Thermos / Salt Hopper on cargo bed (scales with Thermos upgrade)
  const thermosBadge = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.36, 0.56, 14),
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.25,
      roughness: 0.3,
      metalness: 0.5,
    }),
  );
  thermosBadge.position.set(0, 1.16, -1.04);
  thermosBadge.castShadow = true;
  bodyGroup.add(thermosBadge);

  // 5. Twin Headlights (warm amber-white) + Forward SpotLight Beam
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfff3d1,
    emissive: 0xffd275,
    emissiveIntensity: 1.6,
    roughness: 0.1,
  });
  const hlGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.08, 12);
  hlGeo.rotateX(Math.PI / 2);
  [-0.5, 0.5].forEach((x) => {
    const hl = new THREE.Mesh(hlGeo, headlightMat);
    hl.position.set(x, 0.82, 1.21);
    bodyGroup.add(hl);
  });

  const headlightSpot = new THREE.SpotLight(0xffe6a3, 0, 26, Math.PI / 4.2, 0.58, 1.35);
  headlightSpot.position.set(0, 1.12, 1.32);
  headlightSpot.target.position.set(0, 0.0, 10.5);
  headlightSpot.castShadow = false;
  root.add(headlightSpot);
  root.add(headlightSpot.target);

  const beamCanvas = document.createElement('canvas');
  beamCanvas.width = 64;
  beamCanvas.height = 64;
  const bCtx = beamCanvas.getContext('2d');
  if (bCtx) {
    const grad = bCtx.createRadialGradient(32, 8, 2, 32, 34, 34);
    grad.addColorStop(0, 'rgba(255, 240, 185, 0.95)');
    grad.addColorStop(0.45, 'rgba(255, 224, 140, 0.45)');
    grad.addColorStop(1, 'rgba(255, 210, 110, 0)');
    bCtx.fillStyle = grad;
    bCtx.fillRect(0, 0, 64, 64);
  }
  const beamTex = new THREE.CanvasTexture(beamCanvas);
  beamTex.colorSpace = THREE.SRGBColorSpace;

  const headlightPoolMat = new THREE.MeshBasicMaterial({
    map: beamTex,
    color: 0xffe8a3,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const poolGeo = new THREE.PlaneGeometry(7.6, 10.5);
  poolGeo.rotateX(-Math.PI / 2);
  const headlightPool = new THREE.Mesh(poolGeo, headlightPoolMat);
  headlightPool.position.set(0, 0.06, 6.4);
  root.add(headlightPool);

  // 6. Roof Amber Beacon (rotates)
  const beaconBase = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.08, 12), chassisMat);
  beaconBase.position.set(0, 1.73, 0.05);
  bodyGroup.add(beaconBase);

  const beaconPivot = new THREE.Group();
  beaconPivot.position.set(0, 1.85, 0.05);
  const beaconDomeMat = new THREE.MeshStandardMaterial({
    color: 0xffb703,
    emissive: 0xff9500,
    emissiveIntensity: 1.8,
    roughness: 0.15,
  });
  const beaconDome = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.12, 0.18, 12),
    beaconDomeMat,
  );
  beaconPivot.add(beaconDome);
  const beaconBar = new THREE.Mesh(
    new THREE.BoxGeometry(0.34, 0.05, 0.06),
    new THREE.MeshBasicMaterial({ color: 0xffe066 }),
  );
  beaconPivot.add(beaconBar);
  bodyGroup.add(beaconPivot);

  // 7. Twin Chrome Exhaust Stacks (grow with Engine upgrades)
  const exhaustStacks: THREE.Mesh[] = [];
  const stackGeo = new THREE.CylinderGeometry(0.06, 0.07, 0.85, 10);
  [-0.64, 0.64].forEach((x) => {
    const stack = new THREE.Mesh(stackGeo, chromeMat);
    stack.position.set(x, 1.25, -0.56);
    stack.castShadow = true;
    bodyGroup.add(stack);
    exhaustStacks.push(stack);
  });

  // 8. 4 Knobby Wheels (front 2 steer)
  const wheelGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.28, 16);
  wheelGeo.rotateZ(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.3, 12);
  hubGeo.rotateZ(Math.PI / 2);

  const wheels: THREE.Group[] = [];
  const frontWheelSteers: THREE.Group[] = [];
  const wheelCoords: Array<[number, number, boolean]> = [
    [-0.84, 0.78, true],
    [0.84, 0.78, true],
    [-0.84, -0.82, false],
    [0.84, -0.82, false],
  ];

  wheelCoords.forEach(([wx, wz, isFront]) => {
    const steerPivot = new THREE.Group();
    steerPivot.position.set(wx, 0.38, wz);

    const spinGroup = new THREE.Group();
    const tire = new THREE.Mesh(wheelGeo, tireMat);
    tire.castShadow = true;
    const hub = new THREE.Mesh(hubGeo, creamTrimMat);
    spinGroup.add(tire, hub);

    steerPivot.add(spinGroup);
    root.add(steerPivot);
    wheels.push(spinGroup);
    if (isFront) frontWheelSteers.push(steerPivot);
  });

  // 9. Articulated Curved Snow Plow Blade (ExtrudeGeometry) + Expandable Wings
  const bladeGroup = new THREE.Group();
  bladeGroup.position.set(0, 0.14, 1.48);

  // Hydraulic push arms
  const armGeo = new THREE.BoxGeometry(0.12, 0.12, 0.55);
  [-0.48, 0.48].forEach((ax) => {
    const arm = new THREE.Mesh(armGeo, chassisMat);
    arm.position.set(ax, 0.28, -0.18);
    bladeGroup.add(arm);
  });

  // Curved scoop profile extruded across X
  const scoopShape = new THREE.Shape();
  scoopShape.moveTo(0, 0);
  scoopShape.lineTo(0.24, 0.05);
  scoopShape.quadraticCurveTo(0.16, 0.42, 0.34, 0.72);
  scoopShape.lineTo(0.18, 0.76);
  scoopShape.quadraticCurveTo(-0.04, 0.42, 0, 0);

  const bladeWidth = 2.45;
  const scoopGeo = new THREE.ExtrudeGeometry(scoopShape, {
    depth: bladeWidth,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.025,
    bevelSegments: 2,
    steps: 1,
  });
  scoopGeo.rotateY(Math.PI / 2);
  scoopGeo.translate(-bladeWidth / 2, 0, 0);

  const mainBlade = new THREE.Mesh(scoopGeo, bladeYellowMat);
  mainBlade.castShadow = true;
  mainBlade.receiveShadow = true;
  bladeGroup.add(mainBlade);

  // Heated bottom edge strip
  const edgeStrip = new THREE.Mesh(
    new THREE.BoxGeometry(bladeWidth + 0.04, 0.11, 0.14),
    heatedEdgeMat,
  );
  edgeStrip.position.set(0, 0.055, 0.22);
  bladeGroup.add(edgeStrip);

  // Left & Right expandable plow wings (reveal/extend with Wide Plow upgrades)
  const bladeWings: THREE.Mesh[] = [];
  const wingGeo = new THREE.BoxGeometry(0.62, 0.68, 0.12);
  [-1, 1].forEach((side) => {
    const wing = new THREE.Mesh(wingGeo, bladeYellowMat);
    wing.position.set(side * 1.38, 0.36, 0.18);
    wing.rotation.y = side * -0.35;
    wing.castShadow = true;
    wing.visible = false;
    bladeGroup.add(wing);
    bladeWings.push(wing);
  });

  root.add(bladeGroup);

  const applyUpgrades = (upgrades: UpgradeLevels) => {
    // Wide plow wings & scale
    const bladeScaleX = 1 + upgrades.blade * 0.24;
    mainBlade.scale.set(bladeScaleX, 1, 1);
    edgeStrip.scale.set(bladeScaleX, 1, 1);
    bladeWings.forEach((wing, i) => {
      const side = i === 0 ? -1 : 1;
      wing.visible = upgrades.blade >= 1;
      wing.scale.set(0.65 + upgrades.blade * 0.25, 1, 1);
      wing.position.x = side * (1.22 * bladeScaleX + 0.22);
    });

    // Engine twin exhaust stacks height
    exhaustStacks.forEach((stack) => {
      stack.scale.set(1 + upgrades.engine * 0.1, 0.75 + upgrades.engine * 0.25, 1 + upgrades.engine * 0.1);
      stack.position.y = 1.18 + upgrades.engine * 0.12;
    });

    // Heated edge emissive glow
    heatedEdgeMat.emissiveIntensity = upgrades.heater > 0 ? 0.45 + upgrades.heater * 0.45 : 0;
    heatedEdgeMat.color.setHex(upgrades.heater > 0 ? 0x5c2d16 : 0x333842);

    // Thermos hopper size
    const tScale = 0.7 + upgrades.thermos * 0.16;
    thermosBadge.scale.set(tScale, tScale, tScale);
  };

  let beaconAngle = 0;
  let bobPhase = 0;

  const updateVisuals = (
    dt: number,
    speed: number,
    steerAngle: number,
    yawRate: number,
    accelRate: number,
    isBoosting: boolean,
    isPlowing: boolean,
    isBraking = false,
  ) => {
    beaconAngle += dt * (isBoosting ? 12 : 5.5);
    beaconPivot.rotation.y = beaconAngle;

    // Spin wheels proportionally to forward distance
    const wheelSpin = (speed / 0.38) * dt;
    for (let i = 0; i < wheels.length; i++) {
      wheels[i].rotation.x += wheelSpin;
    }

    // Align front wheels directly with the true Ackermann steer angle
    for (let i = 0; i < frontWheelSteers.length; i++) {
      frontWheelSteers[i].rotation.y = THREE.MathUtils.damp(
        frontWheelSteers[i].rotation.y,
        steerAngle,
        22,
        dt,
      );
    }

    // Rear brake & reverse lights
    if (speed < -0.25) {
      tailLightMat.color.setHex(0xf8fafc);
      tailLightMat.emissive.setHex(0xe2e8f0);
      tailLightMat.emissiveIntensity = 1.65;
    } else if (isBraking) {
      tailLightMat.color.setHex(0xef4444);
      tailLightMat.emissive.setHex(0xff2a2a);
      tailLightMat.emissiveIntensity = 2.1;
    } else {
      tailLightMat.color.setHex(0xb91c1c);
      tailLightMat.emissive.setHex(0xef4444);
      tailLightMat.emissiveIntensity = 0.35;
    }

    // Distance-synced gentle suspension rumble + physics-driven roll & pitch
    bobPhase += dt * (4 + Math.abs(speed) * 2.2);
    const rumble = Math.sin(bobPhase) * (0.012 + (isPlowing ? 0.016 : 0)) * Math.min(1, Math.abs(speed) / 1.5);
    bodyGroup.position.y = rumble;

    // Centrifugal body roll only occurs when turning while rolling (speed * yawRate)
    const targetRoll = THREE.MathUtils.clamp(speed * yawRate * 0.0045, -0.09, 0.09);
    bodyGroup.rotation.z = THREE.MathUtils.damp(bodyGroup.rotation.z, targetRoll, 11, dt);

    // Squat nose up on acceleration, dive nose down on braking/plowing
    const targetPitch = THREE.MathUtils.clamp(
      -accelRate * 0.0022 + (isBraking ? 0.045 : 0) + (isPlowing ? 0.022 : 0),
      -0.06,
      0.065,
    );
    bodyGroup.rotation.x = THREE.MathUtils.damp(bodyGroup.rotation.x, targetPitch, 11, dt);

    bladeGroup.position.y = THREE.MathUtils.damp(
      bladeGroup.position.y,
      isPlowing ? 0.1 : 0.15,
      14,
      dt,
    );
  };

  const setLightingState = (
    headlightIntensity: number,
    headlightPoolOpacity: number,
    emissiveScale: number,
  ) => {
    headlightSpot.intensity = headlightIntensity;
    headlightPoolMat.opacity = headlightPoolOpacity;
    headlightMat.emissiveIntensity = 1.4 + emissiveScale * 1.1;
    beaconDomeMat.emissiveIntensity = 1.5 + emissiveScale * 0.9;
    glassMat.emissiveIntensity = 0.35 + (emissiveScale - 1) * 0.45;
  };

  return {
    root,
    bodyGroup,
    bladeGroup,
    bladeWings,
    heatedEdgeMat,
    exhaustStacks,
    beaconPivot,
    frontWheelSteers,
    wheels,
    thermosBadge,
    applyUpgrades,
    setLightingState,
    updateVisuals,
  };
}

export function createUfoPlow(textures: ProceduralTextures): PlowTruckRig {
  const root = new THREE.Group();

  // Ground shadow + glowing antigravity tractor ring
  const shadowGeo = new THREE.PlaneGeometry(4.0, 4.4);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadow,
    transparent: true,
    depthWrite: false,
    opacity: 0.45,
  });
  const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
  shadowMesh.position.y = 0.025;
  root.add(shadowMesh);

  const hoverRingMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.45,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const hoverRing = new THREE.Mesh(new THREE.RingGeometry(0.85, 1.38, 28), hoverRingMat);
  hoverRing.rotation.x = -Math.PI / 2;
  hoverRing.position.y = 0.045;
  root.add(hoverRing);

  const hullMat = new THREE.MeshPhysicalMaterial({
    color: 0x94a3b8,
    roughness: 0.22,
    metalness: 0.72,
    clearcoat: 0.7,
    clearcoatRoughness: 0.14,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.42,
    metalness: 0.5,
  });
  const domeMat = new THREE.MeshPhysicalMaterial({
    color: 0xcffafe,
    emissive: 0x0891b2,
    emissiveIntensity: 0.18,
    roughness: 0.08,
    metalness: 0.05,
    transparent: true,
    opacity: 0.42,
    clearcoat: 0.9,
  });
  const martianSkinMat = new THREE.MeshStandardMaterial({
    color: 0x4ade80,
    roughness: 0.48,
    metalness: 0.05,
  });
  const martianSuitMat = new THREE.MeshStandardMaterial({
    color: 0x7c3aed,
    roughness: 0.55,
    metalness: 0.15,
  });
  const martianEyeMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.1,
    metalness: 0.3,
  });
  const bladeYellowMat = new THREE.MeshStandardMaterial({
    color: 0xf4a62a,
    roughness: 0.36,
    metalness: 0.28,
  });
  const heatedEdgeMat = new THREE.MeshStandardMaterial({
    color: 0x333842,
    emissive: 0xff6b1a,
    emissiveIntensity: 0.0,
    roughness: 0.45,
    metalness: 0.55,
  });

  const bodyGroup = new THREE.Group();
  bodyGroup.position.y = 0.62;
  root.add(bodyGroup);

  // Lower saucer emitter disc
  const lowerHull = new THREE.Mesh(
    new THREE.CylinderGeometry(1.42, 0.92, 0.36, 28),
    trimMat,
  );
  lowerHull.position.y = -0.14;
  lowerHull.castShadow = true;
  lowerHull.receiveShadow = true;
  bodyGroup.add(lowerHull);

  // Main upper metallic saucer disc
  const upperHull = new THREE.Mesh(
    new THREE.CylinderGeometry(0.95, 1.54, 0.38, 28),
    hullMat,
  );
  upperHull.position.y = 0.18;
  upperHull.castShadow = true;
  upperHull.receiveShadow = true;
  bodyGroup.add(upperHull);

  // Glowing cyan energy core underneath
  const emitterMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });
  const emitter = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.42, 0.12, 18), emitterMat);
  emitter.position.y = -0.32;
  bodyGroup.add(emitter);

  // Cockpit interior + Cute Green Martian Pilot!
  const cockpitSeat = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.72, 0.12, 18), trimMat);
  cockpitSeat.position.y = 0.36;
  bodyGroup.add(cockpitSeat);

  const martianGroup = new THREE.Group();
  martianGroup.position.set(0, 0.42, 0.04);
  bodyGroup.add(martianGroup);

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 0.32, 12), martianSuitMat);
  torso.position.y = 0.16;
  martianGroup.add(torso);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.27, 16, 14), martianSkinMat);
  head.scale.set(1.06, 0.96, 1.0);
  head.position.y = 0.48;
  martianGroup.add(head);

  // Cute large dark alien eyes with glossy catchlight
  [-0.105, 0.105].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.072, 10, 10), martianEyeMat);
    eye.scale.set(0.85, 1.15, 0.65);
    eye.position.set(ex, 0.49, 0.23);
    martianGroup.add(eye);
  });

  // Twin bouncing Martian antennae
  const antennaTipMat = new THREE.MeshStandardMaterial({
    color: 0xbef264,
    emissive: 0x84cc16,
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });
  [-0.14, 0.14].forEach((ax) => {
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.22, 8), martianSkinMat);
    stalk.position.set(ax, 0.76, -0.02);
    stalk.rotation.z = ax > 0 ? -0.28 : 0.28;
    martianGroup.add(stalk);

    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 10), antennaTipMat);
    bulb.position.set(ax * 1.45, 0.87, -0.02);
    martianGroup.add(bulb);
  });

  // Transparent glass dome over the Martian
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(0.76, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.56),
    domeMat,
  );
  dome.position.y = 0.34;
  bodyGroup.add(dome);

  // Beacon/rim ring lights (8 perimeter pods)
  const beaconPivot = new THREE.Group();
  bodyGroup.add(beaconPivot);
  const rimLightMats: THREE.MeshStandardMaterial[] = [];
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2;
    const isAmber = i % 2 === 0;
    const rMat = new THREE.MeshStandardMaterial({
      color: isAmber ? 0xfbbf24 : 0x38bdf8,
      emissive: isAmber ? 0xf59e0b : 0x0ea5e9,
      emissiveIntensity: 1.4,
      roughness: 0.2,
    });
    rimLightMats.push(rMat);
    const pod = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 10), rMat);
    pod.position.set(Math.sin(angle) * 1.46, 0.04, Math.cos(angle) * 1.46);
    beaconPivot.add(pod);
  }

  // Rear Ion Thruster Pods (scale with Engine upgrades)
  const exhaustStacks: THREE.Mesh[] = [];
  const thrusterMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 1.3,
    roughness: 0.25,
  });
  [-0.58, 0.58].forEach((tx) => {
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 0.42, 12), thrusterMat);
    pod.rotation.x = Math.PI / 2;
    pod.position.set(tx, 0.08, -1.32);
    bodyGroup.add(pod);
    exhaustStacks.push(pod);
  });

  // Cosmic Cocoa Canister on rear saucer deck (scales with Thermos upgrades)
  const thermosBadge = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.28, 0.42, 14),
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.35,
      roughness: 0.25,
      metalness: 0.5,
    }),
  );
  thermosBadge.position.set(0, 0.42, -1.04);
  bodyGroup.add(thermosBadge);

  // Forward SpotLight Headlight Beam
  const headlightSpot = new THREE.SpotLight(0xcffafe, 0, 26, Math.PI / 4.2, 0.58, 1.35);
  headlightSpot.position.set(0, 1.05, 1.32);
  headlightSpot.target.position.set(0, 0.0, 10.5);
  headlightSpot.castShadow = false;
  root.add(headlightSpot);
  root.add(headlightSpot.target);

  const beamCanvas = document.createElement('canvas');
  beamCanvas.width = 64;
  beamCanvas.height = 64;
  const bCtx = beamCanvas.getContext('2d');
  if (bCtx) {
    const grad = bCtx.createRadialGradient(32, 8, 2, 32, 34, 34);
    grad.addColorStop(0, 'rgba(186, 230, 253, 0.95)');
    grad.addColorStop(0.45, 'rgba(125, 211, 252, 0.45)');
    grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
    bCtx.fillStyle = grad;
    bCtx.fillRect(0, 0, 64, 64);
  }
  const beamTex = new THREE.CanvasTexture(beamCanvas);
  beamTex.colorSpace = THREE.SRGBColorSpace;
  const headlightPoolMat = new THREE.MeshBasicMaterial({
    map: beamTex,
    color: 0xbae6fd,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const poolGeo = new THREE.PlaneGeometry(7.6, 10.5);
  poolGeo.rotateX(-Math.PI / 2);
  const headlightPool = new THREE.Mesh(poolGeo, headlightPoolMat);
  headlightPool.position.set(0, 0.06, 6.4);
  root.add(headlightPool);

  // Front Articulated Snowplow Blade
  const bladeGroup = new THREE.Group();
  bladeGroup.position.set(0, 0.14, 1.48);

  [-0.48, 0.48].forEach((ax) => {
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.62), trimMat);
    strut.position.set(ax, 0.3, -0.22);
    bladeGroup.add(strut);
  });

  const scoopShape = new THREE.Shape();
  scoopShape.moveTo(0, 0);
  scoopShape.lineTo(0.24, 0.05);
  scoopShape.quadraticCurveTo(0.16, 0.42, 0.34, 0.72);
  scoopShape.lineTo(0.18, 0.76);
  scoopShape.quadraticCurveTo(-0.04, 0.42, 0, 0);

  const bladeWidth = 2.45;
  const scoopGeo = new THREE.ExtrudeGeometry(scoopShape, {
    depth: bladeWidth,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.025,
    bevelSegments: 2,
    steps: 1,
  });
  scoopGeo.rotateY(Math.PI / 2);
  scoopGeo.translate(-bladeWidth / 2, 0, 0);

  const mainBlade = new THREE.Mesh(scoopGeo, bladeYellowMat);
  mainBlade.castShadow = true;
  mainBlade.receiveShadow = true;
  bladeGroup.add(mainBlade);

  const edgeStrip = new THREE.Mesh(
    new THREE.BoxGeometry(bladeWidth + 0.04, 0.11, 0.14),
    heatedEdgeMat,
  );
  edgeStrip.position.set(0, 0.055, 0.22);
  bladeGroup.add(edgeStrip);

  const bladeWings: THREE.Mesh[] = [];
  const wingGeo = new THREE.BoxGeometry(0.62, 0.68, 0.12);
  [-1, 1].forEach((side) => {
    const wing = new THREE.Mesh(wingGeo, bladeYellowMat);
    wing.position.set(side * 1.38, 0.36, 0.18);
    wing.rotation.y = side * -0.35;
    wing.castShadow = true;
    wing.visible = false;
    bladeGroup.add(wing);
    bladeWings.push(wing);
  });
  root.add(bladeGroup);

  const frontWheelSteers: THREE.Group[] = [];
  const wheels: THREE.Group[] = [];

  const applyUpgrades = (upgrades: UpgradeLevels) => {
    const bladeScaleX = 1 + upgrades.blade * 0.24;
    mainBlade.scale.set(bladeScaleX, 1, 1);
    edgeStrip.scale.set(bladeScaleX, 1, 1);
    bladeWings.forEach((wing, i) => {
      const side = i === 0 ? -1 : 1;
      wing.visible = upgrades.blade >= 1;
      wing.scale.set(0.65 + upgrades.blade * 0.25, 1, 1);
      wing.position.x = side * (1.22 * bladeScaleX + 0.22);
    });

    exhaustStacks.forEach((pod) => {
      const s = 0.9 + upgrades.engine * 0.22;
      pod.scale.set(s, s, s);
    });

    heatedEdgeMat.emissiveIntensity = upgrades.heater > 0 ? 0.45 + upgrades.heater * 0.45 : 0;
    heatedEdgeMat.color.setHex(upgrades.heater > 0 ? 0x5c2d16 : 0x333842);

    const tScale = 0.75 + upgrades.thermos * 0.16;
    thermosBadge.scale.set(tScale, tScale, tScale);
  };

  let hoverPhase = 0;
  let rimPhase = 0;

  const updateVisuals = (
    dt: number,
    speed: number,
    steerAngle: number,
    yawRate: number,
    accelRate: number,
    isBoosting: boolean,
    isPlowing: boolean,
  ) => {
    hoverPhase += dt * (3.2 + (isBoosting ? 2.4 : 0));
    rimPhase += dt * (isBoosting ? 10 : 4.5);

    // Smooth antigravity levitation & Martian bounce
    bodyGroup.position.y = 0.62 + Math.sin(hoverPhase) * 0.065;
    hoverRing.scale.setScalar(0.95 + Math.sin(hoverPhase * 1.4) * 0.08);
    hoverRingMat.opacity = 0.34 + (isBoosting ? 0.28 : 0.1);

    // Martian looks slightly into the turn & bobs happily
    martianGroup.rotation.y = THREE.MathUtils.damp(martianGroup.rotation.y, steerAngle * 0.85, 10, dt);
    martianGroup.position.y = 0.42 + Math.sin(hoverPhase * 2) * 0.02;

    // Gentle saucer shimmer on perimeter rim lights
    beaconPivot.rotation.y += dt * (isBoosting ? 2.2 : 0.6);
    for (let i = 0; i < rimLightMats.length; i++) {
      rimLightMats[i].emissiveIntensity = 1.1 + 0.6 * Math.sin(rimPhase + i * 0.9);
    }

    thrusterMat.emissiveIntensity = isBoosting ? 2.8 : 1.1 + Math.min(1, Math.abs(speed) / 8) * 0.8;

    // Responsive saucer banking into turns and acceleration pitch
    const targetRoll = THREE.MathUtils.clamp(yawRate * 0.045, -0.14, 0.14);
    bodyGroup.rotation.z = THREE.MathUtils.damp(bodyGroup.rotation.z, targetRoll, 10, dt);

    const targetPitch = THREE.MathUtils.clamp(
      (isBoosting ? 0.09 : 0) + speed * 0.01 - accelRate * 0.002,
      -0.1,
      0.13,
    );
    bodyGroup.rotation.x = THREE.MathUtils.damp(bodyGroup.rotation.x, targetPitch, 10, dt);

    bladeGroup.position.y = THREE.MathUtils.damp(
      bladeGroup.position.y,
      isPlowing ? 0.1 : 0.15,
      14,
      dt,
    );
  };

  const setLightingState = (
    headlightIntensity: number,
    headlightPoolOpacity: number,
    emissiveScale: number,
  ) => {
    headlightSpot.intensity = headlightIntensity;
    headlightPoolMat.opacity = headlightPoolOpacity;
    emitterMat.emissiveIntensity = 1.2 + emissiveScale * 0.8;
    domeMat.emissiveIntensity = 0.16 + (emissiveScale - 1) * 0.18;
  };

  return {
    root,
    bodyGroup,
    bladeGroup,
    bladeWings,
    heatedEdgeMat,
    exhaustStacks,
    beaconPivot,
    frontWheelSteers,
    wheels,
    thermosBadge,
    applyUpgrades,
    setLightingState,
    updateVisuals,
  };
}

export function createAlienHabitat(variant: number, textures: ProceduralTextures): THREE.Group {
  const group = new THREE.Group();
  const isSaucerPod = variant % 2 === 1;

  // 1. Contact shadow
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(5.6, 5.2).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      depthWrite: false,
      opacity: 0.48,
    }),
  );
  shadow.position.y = 0.02;
  group.add(shadow);

  const hullMat = new THREE.MeshStandardMaterial({
    color: isSaucerPod ? 0x2c344d : 0x3b425c,
    roughness: 0.34,
    metalness: 0.72,
  });
  const trimChromeMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.24,
    metalness: 0.85,
  });
  const darkPadMat = new THREE.MeshStandardMaterial({
    color: 0x1e2233,
    roughness: 0.65,
    metalness: 0.45,
  });
  const cyanNeonMat = new THREE.MeshStandardMaterial({
    name: 'night-emissive',
    color: 0x67e8f9,
    emissive: 0x22d3ee,
    emissiveIntensity: 1.5,
    roughness: 0.18,
  });
  const plasmaAccentMat = new THREE.MeshStandardMaterial({
    name: 'night-emissive',
    color: isSaucerPod ? 0x6ee7b7 : 0xf0abfc,
    emissive: isSaucerPod ? 0x10b981 : 0xd946ef,
    emissiveIntensity: 1.45,
    roughness: 0.18,
  });

  // 2. Octagonal landing deck base (flush at y=0)
  const deckBase = new THREE.Mesh(
    new THREE.CylinderGeometry(2.12, 2.34, 0.38, 8),
    darkPadMat,
  );
  deckBase.position.y = 0.19;
  deckBase.castShadow = true;
  deckBase.receiveShadow = true;
  group.add(deckBase);

  const deckGlowRing = new THREE.Mesh(
    new THREE.TorusGeometry(2.14, 0.055, 6, 16),
    cyanNeonMat,
  );
  deckGlowRing.rotation.x = Math.PI / 2;
  deckGlowRing.position.y = 0.38;
  group.add(deckGlowRing);

  if (!isSaucerPod) {
    // Variant A: Translucent Geodesic Cyan/Violet Alien Biodome
    const domeGlassMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.22,
      roughness: 0.14,
      metalness: 0.25,
      transparent: true,
      opacity: 0.56,
    });

    const floorPlinth = new THREE.Mesh(
      new THREE.CylinderGeometry(1.78, 1.9, 0.2, 10),
      hullMat,
    );
    floorPlinth.position.y = 0.48;
    floorPlinth.receiveShadow = true;
    group.add(floorPlinth);

    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(1.76, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2),
      domeGlassMat,
    );
    dome.position.y = 0.54;
    dome.castShadow = true;
    group.add(dome);

    // Interior alien plasma crystal & ring visible inside the dome
    const innerCore = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.46, 0),
      plasmaAccentMat,
    );
    innerCore.position.y = 1.28;
    group.add(innerCore);

    const innerConsole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.48, 0.62, 0.34, 8),
      trimChromeMat,
    );
    innerConsole.position.y = 0.72;
    group.add(innerConsole);

    // External metallic exoskeleton ribs over the dome
    [0, Math.PI / 3, (Math.PI * 2) / 3].forEach((rotY) => {
      const rib = new THREE.Mesh(
        new THREE.TorusGeometry(1.79, 0.065, 6, 16, Math.PI),
        trimChromeMat,
      );
      rib.position.y = 0.54;
      rib.rotation.y = rotY;
      rib.castShadow = true;
      group.add(rib);
    });

    // Top alien comms spire & magenta beacon
    const spireCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.46, 0.28, 8),
      hullMat,
    );
    spireCap.position.y = 2.34;
    group.add(spireCap);

    const spireMast = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.09, 0.88, 6),
      trimChromeMat,
    );
    spireMast.position.y = 2.86;
    group.add(spireMast);

    const beaconOrb = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 8, 8),
      plasmaAccentMat,
    );
    beaconOrb.position.y = 3.36;
    group.add(beaconOrb);
  } else {
    // Variant B: Tiered Emerald/Cyan Hover-Saucer Alien Pod
    const lowerCore = new THREE.Mesh(
      new THREE.CylinderGeometry(1.34, 1.56, 1.25, 8),
      hullMat,
    );
    lowerCore.position.y = 1.0;
    lowerCore.castShadow = true;
    lowerCore.receiveShadow = true;
    group.add(lowerCore);

    // Glowing panoramic plasma viewport band
    const viewportBand = new THREE.Mesh(
      new THREE.CylinderGeometry(1.42, 1.44, 0.34, 8),
      plasmaAccentMat,
    );
    viewportBand.position.y = 1.18;
    group.add(viewportBand);

    // Upper flying-saucer overhang roof
    const saucerLower = new THREE.Mesh(
      new THREE.CylinderGeometry(2.24, 1.26, 0.42, 12),
      hullMat,
    );
    saucerLower.position.y = 1.78;
    saucerLower.castShadow = true;
    group.add(saucerLower);

    const saucerUpper = new THREE.Mesh(
      new THREE.CylinderGeometry(0.95, 2.24, 0.46, 12),
      trimChromeMat,
    );
    saucerUpper.position.y = 2.22;
    saucerUpper.castShadow = true;
    group.add(saucerUpper);

    // 6 glowing plasma rim pods around the saucer edge
    const nodeGeo = new THREE.SphereGeometry(0.13, 8, 6);
    for (let k = 0; k < 6; k++) {
      const ang = (k / 6) * Math.PI * 2;
      const node = new THREE.Mesh(nodeGeo, k % 2 === 0 ? cyanNeonMat : plasmaAccentMat);
      node.position.set(Math.cos(ang) * 2.1, 1.98, Math.sin(ang) * 2.1);
      group.add(node);
    }

    // Translucent top cupola & twin alien telemetry antennas
    const cupola = new THREE.Mesh(
      new THREE.SphereGeometry(0.86, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshStandardMaterial({
        color: 0x34d399,
        emissive: 0x059669,
        emissiveIntensity: 0.25,
        roughness: 0.16,
        metalness: 0.2,
        transparent: true,
        opacity: 0.62,
      }),
    );
    cupola.position.y = 2.42;
    group.add(cupola);

    [-0.45, 0.45].forEach((ax) => {
      const ant = new THREE.Mesh(
        new THREE.CylinderGeometry(0.04, 0.06, 0.72, 6),
        trimChromeMat,
      );
      ant.position.set(ax, 3.05, -0.2);
      ant.rotation.z = ax * -0.28;
      group.add(ant);

      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.1, 6, 6), cyanNeonMat);
      tip.position.set(ax * 1.18, 3.4, -0.2);
      group.add(tip);
    });
  }

  // 3. Pressurized Front Airlock Tunnel + Glowing Portal Hatch (shared silhouette cue)
  const airlockShell = new THREE.Mesh(
    new THREE.BoxGeometry(1.06, 1.24, 0.74),
    hullMat,
  );
  airlockShell.position.set(0, 0.98, 1.68);
  airlockShell.castShadow = true;
  group.add(airlockShell);

  const airlockTrim = new THREE.Mesh(
    new THREE.BoxGeometry(1.14, 0.16, 0.78),
    trimChromeMat,
  );
  airlockTrim.position.set(0, 1.6, 1.68);
  group.add(airlockTrim);

  const airlockDoorGlow = new THREE.Mesh(
    new THREE.BoxGeometry(0.68, 0.96, 0.1),
    cyanNeonMat,
  );
  airlockDoorGlow.position.set(0, 0.92, 2.04);
  group.add(airlockDoorGlow);

  return group;
}

export function createCabin(
  variant: number,
  textures: ProceduralTextures,
  isLunar = false,
): THREE.Group {
  if (isLunar) {
    return createAlienHabitat(variant, textures);
  }
  const group = new THREE.Group();

  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0x6c7587,
    roughness: 0.9,
    metalness: 0.05,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    map: textures.woodAlbedo,
    color: variant === 0 ? 0xffe4c4 : 0xdcb898,
    roughness: 0.85,
    metalness: 0.02,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: variant === 0 ? 0x9c3d35 : 0x3b5c4f,
    roughness: 0.72,
    metalness: 0.06,
  });
  const snowCapMat = new THREE.MeshStandardMaterial({
    color: 0xf4f8ff,
    roughness: 0.65,
    metalness: 0.02,
  });
  const glowWindowMat = new THREE.MeshStandardMaterial({
    name: 'night-emissive',
    color: 0xffe4a0,
    emissive: 0xff9f2e,
    emissiveIntensity: 1.15,
    roughness: 0.2,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x452b1a,
    roughness: 0.78,
  });

  // 1. Contact shadow
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(5.6, 5.2).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      depthWrite: false,
      opacity: 0.45,
    }),
  );
  shadow.position.y = 0.02;
  group.add(shadow);

  // 2. Stone foundation
  const base = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.45, 3.4), stoneMat);
  base.position.y = 0.225;
  base.castShadow = true;
  base.receiveShadow = true;
  group.add(base);

  // 3. Log cabin body
  const body = new THREE.Mesh(new THREE.BoxGeometry(3.5, 2.0, 3.1), wallMat);
  body.position.y = 1.45;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // 4. Pitched Roof (ExtrudeGeometry triangle gable)
  const roofShape = new THREE.Shape();
  roofShape.moveTo(-2.15, 0);
  roofShape.lineTo(0, 1.55);
  roofShape.lineTo(2.15, 0);
  roofShape.closePath();

  const roofGeo = new THREE.ExtrudeGeometry(roofShape, {
    depth: 3.7,
    bevelEnabled: false,
  });
  roofGeo.translate(0, 0, -1.85);
  const roof = new THREE.Mesh(roofGeo, roofMat);
  roof.position.y = 2.4;
  roof.castShadow = true;
  roof.receiveShadow = true;
  group.add(roof);

  // 5. Thick Snow Cap resting atop gable roof
  const snowShape = new THREE.Shape();
  snowShape.moveTo(-2.22, 0.06);
  snowShape.lineTo(0, 1.66);
  snowShape.lineTo(2.22, 0.06);
  snowShape.lineTo(2.1, -0.08);
  snowShape.lineTo(0, 1.44);
  snowShape.lineTo(-2.1, -0.08);
  snowShape.closePath();

  const snowGeo = new THREE.ExtrudeGeometry(snowShape, {
    depth: 3.82,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.05,
    bevelSegments: 2,
  });
  snowGeo.translate(0, 0, -1.91);
  const snowCap = new THREE.Mesh(snowGeo, snowCapMat);
  snowCap.position.y = 2.48;
  snowCap.castShadow = true;
  snowCap.receiveShadow = true;
  group.add(snowCap);

  // 6. Brick Chimney
  const chimney = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 1.35, 0.55),
    new THREE.MeshStandardMaterial({ color: 0x8a4236, roughness: 0.88 }),
  );
  chimney.position.set(1.0, 3.4, -0.65);
  chimney.castShadow = true;
  group.add(chimney);

  // 7. Glowing Windows with timber cross-mullions (front & sides)
  const winGeo = new THREE.BoxGeometry(0.66, 0.68, 0.1);
  const frameBarH = new THREE.BoxGeometry(0.7, 0.06, 0.13);
  const frameBarV = new THREE.BoxGeometry(0.06, 0.72, 0.13);
  [-0.95, 0.95].forEach((wx) => {
    const win = new THREE.Mesh(winGeo, glowWindowMat);
    win.position.set(wx, 1.52, 1.55);
    const fh = new THREE.Mesh(frameBarH, trimMat);
    fh.position.set(wx, 1.52, 1.55);
    const fv = new THREE.Mesh(frameBarV, trimMat);
    fv.position.set(wx, 1.52, 1.55);
    group.add(win, fh, fv);
  });
  const sideWinGeo = new THREE.BoxGeometry(0.1, 0.65, 0.72);
  [-1.75, 1.75].forEach((sx) => {
    const win = new THREE.Mesh(sideWinGeo, glowWindowMat);
    win.position.set(sx, 1.52, 0);
    group.add(win);
  });

  // 8. Front Timber Door
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.72, 1.25, 0.12), trimMat);
  door.position.set(0, 1.07, 1.56);
  group.add(door);

  return group;
}

export function createPineTree(
  variant: number,
  textures: ProceduralTextures,
  festive = false,
): THREE.Group {
  const group = new THREE.Group();

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 2.6).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      depthWrite: false,
      opacity: 0.36,
    }),
  );
  shadow.position.y = 0.02;
  group.add(shadow);

  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3a24, roughness: 0.9 });
  const pineColors = [0x264d3b, 0x2d5a43, 0x1f4234];
  const foliageMat = new THREE.MeshStandardMaterial({
    color: pineColors[variant % pineColors.length],
    roughness: 0.78,
  });
  const snowMat = new THREE.MeshStandardMaterial({
    color: 0xf4f8ff,
    roughness: 0.6,
  });

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.25, 1.0, 8), trunkMat);
  trunk.position.y = 0.5;
  trunk.castShadow = true;
  group.add(trunk);

  const tiers = [
    { y: 1.45, r: 1.15, h: 1.45 },
    { y: 2.35, r: 0.9, h: 1.3 },
    { y: 3.15, r: 0.62, h: 1.1 },
  ];

  tiers.forEach((tier) => {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(tier.r, tier.h, 8), foliageMat);
    cone.position.y = tier.y;
    cone.castShadow = true;
    cone.receiveShadow = true;
    group.add(cone);

    const snowCap = new THREE.Mesh(
      new THREE.ConeGeometry(tier.r * 0.72, tier.h * 0.52, 8),
      snowMat,
    );
    snowCap.position.y = tier.y + tier.h * 0.28;
    group.add(snowCap);
  });

  if (festive) {
    const ornamentPalette = [0xef4444, 0xfbbf24, 0x38bdf8, 0x22c55e];
    const bulbGeo = new THREE.SphereGeometry(0.09, 8, 8);
    tiers.forEach((tier, tIdx) => {
      const count = 4 - tIdx;
      for (let k = 0; k < count; k++) {
        const ang = (k / count) * Math.PI * 2 + tIdx * 0.8 + variant;
        const hex = ornamentPalette[(k + tIdx + variant) % ornamentPalette.length];
        const bulbMat = new THREE.MeshStandardMaterial({
          name: 'night-emissive',
          color: hex,
          emissive: hex,
          emissiveIntensity: 1.5,
          roughness: 0.2,
        });
        const bulb = new THREE.Mesh(bulbGeo, bulbMat);
        bulb.position.set(
          Math.cos(ang) * tier.r * 0.72,
          tier.y - tier.h * 0.2,
          Math.sin(ang) * tier.r * 0.72,
        );
        group.add(bulb);
      }
    });

    const starMat = new THREE.MeshStandardMaterial({
      name: 'night-emissive',
      color: 0xfde047,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.85,
      roughness: 0.2,
    });
    const topper = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), starMat);
    topper.position.y = 3.82;
    group.add(topper);
  }

  return group;
}

export function createStreetLamp(): THREE.Group {
  const group = new THREE.Group();
  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x262c36,
    roughness: 0.48,
    metalness: 0.65,
  });
  const bulbMat = new THREE.MeshStandardMaterial({
    name: 'night-emissive',
    color: 0xffe8a3,
    emissive: 0xffaa33,
    emissiveIntensity: 1.8,
    roughness: 0.15,
  });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 0.35, 8), ironMat);
  base.position.y = 0.175;
  base.castShadow = true;
  group.add(base);

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 2.7, 8), ironMat);
  pole.position.y = 1.6;
  pole.castShadow = true;
  group.add(pole);

  const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.16, 0.34, 6), bulbMat);
  lantern.position.y = 3.05;
  group.add(lantern);

  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.2, 6), ironMat);
  cap.position.y = 3.3;
  group.add(cap);

  // Warm golden lantern pool on snow
  const halo = new THREE.Mesh(
    new THREE.CircleGeometry(1.65, 20).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      name: 'night-halo',
      color: 0xffcc66,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    }),
  );
  halo.position.y = 0.04;
  group.add(halo);

  return group;
}

export function createSnowman(): THREE.Group {
  const group = new THREE.Group();
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xf7faff, roughness: 0.65 });
  const hatMat = new THREE.MeshStandardMaterial({ color: 0x222630, roughness: 0.55 });
  const scarfMat = new THREE.MeshStandardMaterial({ color: 0xd9483b, roughness: 0.75 });
  const carrotMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.6 });

  const b1 = new THREE.Mesh(new THREE.SphereGeometry(0.5, 14, 12), snowMat);
  b1.position.y = 0.45;
  b1.castShadow = true;
  group.add(b1);

  const b2 = new THREE.Mesh(new THREE.SphereGeometry(0.36, 14, 12), snowMat);
  b2.position.y = 1.1;
  b2.castShadow = true;
  group.add(b2);

  const b3 = new THREE.Mesh(new THREE.SphereGeometry(0.25, 14, 12), snowMat);
  b3.position.y = 1.62;
  b3.castShadow = true;
  group.add(b3);

  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.065, 8, 16), scarfMat);
  scarf.rotation.x = Math.PI / 2;
  scarf.position.y = 1.38;
  group.add(scarf);

  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.24, 8), carrotMat);
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, 1.62, 0.3);
  group.add(nose);

  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.04, 12), hatMat);
  brim.position.y = 1.85;
  group.add(brim);

  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.19, 0.28, 12), hatMat);
  crown.position.y = 2.0;
  group.add(crown);

  return group;
}

export function createBoulder(lunar = false): THREE.Group {
  const group = new THREE.Group();
  const rockMat = new THREE.MeshStandardMaterial({
    color: lunar ? 0x4b4663 : 0x6f798a,
    roughness: lunar ? 0.92 : 0.88,
    metalness: lunar ? 0.14 : 0.05,
    flatShading: true,
  });
  const snowMat = new THREE.MeshStandardMaterial({
    color: lunar ? 0xc7d2fe : 0xf1f6fd,
    emissive: lunar ? 0x312e81 : 0x000000,
    emissiveIntensity: lunar ? 0.35 : 0,
    roughness: 0.55,
  });

  const main = new THREE.Mesh(new THREE.DodecahedronGeometry(0.75, 1), rockMat);
  main.scale.set(1.15, 0.82, 1.0);
  main.position.y = 0.45;
  main.castShadow = true;
  main.receiveShadow = true;
  group.add(main);

  const side = new THREE.Mesh(new THREE.DodecahedronGeometry(0.45, 0), rockMat);
  side.position.set(0.48, 0.3, 0.32);
  side.castShadow = true;
  group.add(side);

  const snowCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.55, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.48),
    snowMat,
  );
  snowCap.scale.set(1.1, 0.55, 0.95);
  snowCap.position.y = 0.72;
  group.add(snowCap);

  return group;
}

export function createPickupMesh(kind: 'cocoa' | 'starflake'): THREE.Group {
  const group = new THREE.Group();

  const goldMat = new THREE.MeshStandardMaterial({
    color: kind === 'cocoa' ? 0xf59e0b : 0x38bdf8,
    emissive: kind === 'cocoa' ? 0xd97706 : 0x0284c7,
    emissiveIntensity: 0.85,
    roughness: 0.22,
    metalness: 0.55,
  });
  const creamMat = new THREE.MeshStandardMaterial({
    color: 0xfff8eb,
    roughness: 0.35,
  });

  if (kind === 'cocoa') {
    const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.24, 0.5, 14), goldMat);
    mug.position.y = 0.55;
    group.add(mug);

    const foam = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 10), creamMat);
    foam.scale.y = 0.55;
    foam.position.y = 0.82;
    group.add(foam);

    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.04, 8, 12), goldMat);
    handle.position.set(0.28, 0.55, 0);
    group.add(handle);
  } else {
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), goldMat);
    core.position.y = 0.65;
    group.add(core);

    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.04, 8, 20), creamMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.65;
    group.add(ring);
  }

  const baseRing = new THREE.Mesh(
    new THREE.RingGeometry(0.38, 0.52, 20).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      color: kind === 'cocoa' ? 0xfbbf24 : 0x7dd3fc,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
    }),
  );
  baseRing.position.y = 0.04;
  group.add(baseRing);

  return group;
}

export function createStrandedCar(variant: number, textures: ProceduralTextures): THREE.Group {
  const group = new THREE.Group();

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(3.2, 3.8).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      depthWrite: false,
      opacity: 0.48,
    }),
  );
  shadow.position.y = 0.025;
  group.add(shadow);

  const carPalette = [0x3b82f6, 0x0f766e, 0xd97706];
  const paintMat = new THREE.MeshStandardMaterial({
    color: carPalette[variant % carPalette.length],
    roughness: 0.28,
    metalness: 0.24,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.16,
    metalness: 0.4,
  });
  const snowMat = new THREE.MeshStandardMaterial({
    color: 0xf4f8ff,
    roughness: 0.68,
    metalness: 0.02,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x181c24,
    roughness: 0.88,
  });
  const hubMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.35,
    metalness: 0.65,
  });
  const hazardMat = new THREE.MeshStandardMaterial({
    name: 'night-emissive',
    color: 0xfbbf24,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.5,
    roughness: 0.2,
  });

  // Lower chassis / body
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.52, 2.58), paintMat);
  chassis.position.y = 0.48;
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  group.add(chassis);

  // Upper passenger cabin
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.46, 1.38), paintMat);
  cabin.position.set(0, 0.94, -0.14);
  cabin.castShadow = true;
  group.add(cabin);

  // Windshield + rear/side glazing
  const glazing = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.32, 1.24), glassMat);
  glazing.position.set(0, 0.94, -0.14);
  group.add(glazing);

  // Snow drifts resting on roof and hood (clearly looks stranded in snow!)
  const roofSnow = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.16, 1.28), snowMat);
  roofSnow.position.set(0, 1.22, -0.14);
  roofSnow.castShadow = true;
  group.add(roofSnow);

  const hoodSnow = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.14, 0.72), snowMat);
  hoodSnow.position.set(0, 0.78, 0.78);
  group.add(hoodSnow);

  // 4 Wheels
  const wheelGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.2, 14);
  wheelGeo.rotateZ(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.22, 10);
  hubGeo.rotateZ(Math.PI / 2);
  [
    [-0.78, 0.78],
    [0.78, 0.78],
    [-0.78, -0.82],
    [0.78, -0.82],
  ].forEach(([wx, wz]) => {
    const tire = new THREE.Mesh(wheelGeo, tireMat);
    tire.position.set(wx, 0.28, wz);
    tire.castShadow = true;
    const hub = new THREE.Mesh(hubGeo, hubMat);
    hub.position.set(wx, 0.28, wz);
    group.add(tire, hub);
  });

  // Front & rear amber hazard lights
  const lightGeo = new THREE.BoxGeometry(0.22, 0.12, 0.08);
  [-0.52, 0.52].forEach((lx) => {
    const front = new THREE.Mesh(lightGeo, hazardMat);
    front.position.set(lx, 0.5, 1.3);
    const rear = new THREE.Mesh(lightGeo, hazardMat);
    rear.position.set(lx, 0.5, -1.3);
    group.add(front, rear);
  });

  return group;
}

export function createRescueBeaconRing(): THREE.Group {
  const group = new THREE.Group();

  const outerRing = new THREE.Mesh(
    new THREE.RingGeometry(2.65, 3.1, 36).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  outerRing.position.y = 0.09;
  group.add(outerRing);

  const innerRing = new THREE.Mesh(
    new THREE.RingGeometry(1.75, 2.05, 32).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.5,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  innerRing.position.y = 0.08;
  group.add(innerRing);

  const beaconMarker = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.42, 0),
    new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.8,
      roughness: 0.2,
    }),
  );
  beaconMarker.position.y = 2.95;
  beaconMarker.name = 'rescue-beacon-diamond';
  group.add(beaconMarker);

  return group;
}

export function createBlackIceMesh(radius: number): THREE.Group {
  const group = new THREE.Group();

  const baseMat = new THREE.MeshPhysicalMaterial({
    color: 0x0b1626,
    roughness: 0.08,
    metalness: 0.45,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    reflectivity: 1.0,
    transparent: true,
    opacity: 0.86,
    depthWrite: false,
  });

  const iceDisc = new THREE.Mesh(
    new THREE.CircleGeometry(radius, 24).rotateX(-Math.PI / 2),
    baseMat,
  );
  iceDisc.position.y = 0.075;
  iceDisc.receiveShadow = true;
  group.add(iceDisc);

  const frostRim = new THREE.Mesh(
    new THREE.RingGeometry(radius * 0.84, radius * 1.02, 24).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      color: 0x60a5fa,
      transparent: true,
      opacity: 0.44,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  frostRim.position.y = 0.08;
  group.add(frostRim);

  // Dark frozen ice/snow blocks protruding above the road (chipped down across passes)
  const blockCluster = new THREE.Group();
  blockCluster.name = 'ice-blocks-cluster';
  const darkBlockMat = new THREE.MeshPhysicalMaterial({
    color: 0x102238,
    emissive: 0x071324,
    emissiveIntensity: 0.35,
    roughness: 0.14,
    metalness: 0.32,
    clearcoat: 0.95,
    clearcoatRoughness: 0.08,
  });
  const crystalEdgeMat = new THREE.MeshStandardMaterial({
    color: 0x3b82f6,
    emissive: 0x1d4ed8,
    emissiveIntensity: 0.3,
    roughness: 0.2,
    metalness: 0.35,
    transparent: true,
    opacity: 0.72,
  });

  const slabSpecs: Array<[number, number, number, number, number, number, number]> = [
    [0, 0, radius * 0.72, 0.46, radius * 0.64, 0.22, -0.08],
    [-radius * 0.34, radius * 0.22, radius * 0.48, 0.36, radius * 0.44, -0.45, 0.12],
    [radius * 0.34, -radius * 0.24, radius * 0.46, 0.38, radius * 0.42, 0.52, -0.1],
    [radius * 0.24, radius * 0.34, radius * 0.38, 0.3, radius * 0.36, -0.3, 0.08],
  ];

  slabSpecs.forEach(([sx, sz, w, h, d, ry, rx], idx) => {
    const slab = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      idx === 0 ? darkBlockMat : crystalEdgeMat,
    );
    slab.position.set(sx, h * 0.44 + 0.05, sz);
    slab.rotation.set(rx, ry, rx * 0.6);
    slab.castShadow = true;
    slab.receiveShadow = true;
    blockCluster.add(slab);
  });

  group.add(blockCluster);
  return group;
}

export function createSnowmobilePlow(textures: ProceduralTextures): PlowTruckRig {
  const root = new THREE.Group();

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.7, 3.8).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      depthWrite: false,
      opacity: 0.48,
    }),
  );
  shadow.position.y = 0.025;
  root.add(shadow);

  const cowlMat = new THREE.MeshPhysicalMaterial({
    color: 0xf97316, // Agile racing tangerine
    roughness: 0.22,
    metalness: 0.25,
    clearcoat: 0.72,
    clearcoatRoughness: 0.14,
  });
  const slateMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.65,
    metalness: 0.35,
  });
  const shieldMat = new THREE.MeshPhysicalMaterial({
    color: 0x7dd3fc,
    emissive: 0x0284c7,
    emissiveIntensity: 0.28,
    roughness: 0.08,
    transparent: true,
    opacity: 0.65,
  });
  const bladeYellowMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    roughness: 0.34,
    metalness: 0.3,
  });
  const heatedEdgeMat = new THREE.MeshStandardMaterial({
    color: 0x333842,
    emissive: 0xff6b1a,
    emissiveIntensity: 0,
    roughness: 0.45,
    metalness: 0.55,
  });

  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  // Rear caterpillar track
  const track = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.34, 1.45), slateMat);
  track.position.set(0, 0.2, -0.58);
  track.castShadow = true;
  bodyGroup.add(track);

  // Main sleek cowling & nose
  const hull = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.44, 1.56), cowlMat);
  hull.position.set(0, 0.56, 0.22);
  hull.castShadow = true;
  bodyGroup.add(hull);

  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.26, 0.96), slateMat);
  seat.position.set(0, 0.84, -0.45);
  seat.castShadow = true;
  bodyGroup.add(seat);

  const windshield = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.36, 0.08), shieldMat);
  windshield.position.set(0, 0.96, 0.38);
  windshield.rotation.x = -0.55;
  bodyGroup.add(windshield);

  // Rider wearing warm winter jacket & goggles
  const riderTorso = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.46, 0.34),
    new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.65 }),
  );
  riderTorso.position.set(0, 1.12, -0.25);
  riderTorso.rotation.x = 0.22;
  riderTorso.castShadow = true;
  bodyGroup.add(riderTorso);

  const helmet = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 12, 10),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.28 }),
  );
  helmet.position.set(0, 1.44, -0.18);
  helmet.castShadow = true;
  bodyGroup.add(helmet);

  const thermosBadge = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.16, 0.36, 12),
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.3,
      roughness: 0.3,
      metalness: 0.5,
    }),
  );
  thermosBadge.position.set(0, 0.88, -1.06);
  bodyGroup.add(thermosBadge);

  // Twin turbo exhausts
  const exhaustStacks: THREE.Mesh[] = [];
  const pipeGeo = new THREE.CylinderGeometry(0.06, 0.075, 0.45, 10);
  const pipeMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.82, roughness: 0.2 });
  [-0.24, 0.24].forEach((px) => {
    const pipe = new THREE.Mesh(pipeGeo, pipeMat);
    pipe.position.set(px, 0.72, -1.0);
    pipe.rotation.x = -0.7;
    bodyGroup.add(pipe);
    exhaustStacks.push(pipe);
  });

  // Amber beacon
  const beaconPivot = new THREE.Group();
  beaconPivot.position.set(0, 1.06, -0.95);
  bodyGroup.add(beaconPivot);
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.5,
  });
  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.16, 10), beaconMat);
  beaconPivot.add(beacon);

  // Front Steering Skis
  const frontWheelSteers: THREE.Group[] = [];
  const wheels: THREE.Group[] = [];
  const skiGeo = new THREE.BoxGeometry(0.2, 0.07, 1.05);
  [-0.58, 0.58].forEach((sx) => {
    const steerGroup = new THREE.Group();
    steerGroup.position.set(sx, 0.08, 0.92);
    const ski = new THREE.Mesh(skiGeo, slateMat);
    ski.castShadow = true;
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.07, 0.22), cowlMat);
    tip.position.set(0, 0.06, 0.58);
    tip.rotation.x = -0.5;
    steerGroup.add(ski, tip);
    root.add(steerGroup);
    frontWheelSteers.push(steerGroup);
  });

  // Headlight + ground light pool
  const headlightSpot = new THREE.SpotLight(0xffe6a3, 0, 26, Math.PI / 4.2, 0.58, 1.35);
  headlightSpot.position.set(0, 0.85, 0.98);
  headlightSpot.target.position.set(0, 0, 10);
  root.add(headlightSpot, headlightSpot.target);

  const headlightPoolMat = new THREE.MeshBasicMaterial({
    color: 0xffeba8,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const headlightPool = new THREE.Mesh(
    new THREE.ConeGeometry(3.2, 8.8, 22, 1, true).rotateX(Math.PI / 2),
    headlightPoolMat,
  );
  headlightPool.position.set(0, 0.08, 5.2);
  headlightPool.scale.set(1, 0.02, 1);
  root.add(headlightPool);

  // Compact agile snow blade
  const bladeGroup = new THREE.Group();
  bladeGroup.position.set(0, 0.1, 1.56);
  root.add(bladeGroup);

  const bladeMain = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.48, 0.14), bladeYellowMat);
  bladeMain.position.y = 0.24;
  bladeMain.castShadow = true;
  bladeGroup.add(bladeMain);

  const bladeEdge = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.1, 0.16), heatedEdgeMat);
  bladeEdge.position.y = 0.05;
  bladeGroup.add(bladeEdge);

  const bladeWings: THREE.Mesh[] = [];
  [-1.28, 1.28].forEach((wx, idx) => {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.46, 0.14), bladeYellowMat);
    wing.position.set(wx, 0.23, 0.08);
    wing.rotation.y = idx === 0 ? 0.35 : -0.35;
    bladeGroup.add(wing);
    bladeWings.push(wing);
  });

  const applyUpgrades = (upgrades: UpgradeLevels) => {
    const scaleX = 0.82 + upgrades.blade * 0.24;
    bladeGroup.scale.set(scaleX, 1, 1);
    exhaustStacks.forEach((p) => {
      const s = 0.9 + upgrades.engine * 0.2;
      p.scale.set(s, s, s);
    });
    heatedEdgeMat.emissiveIntensity = upgrades.heater > 0 ? 0.45 + upgrades.heater * 0.45 : 0;
    heatedEdgeMat.color.setHex(upgrades.heater > 0 ? 0x5c2d16 : 0x333842);
    thermosBadge.scale.setScalar(0.8 + upgrades.thermos * 0.18);
  };

  const updateVisuals = (
    dt: number,
    speed: number,
    steerAngle: number,
    yawRate: number,
    accelRate: number,
    isBoosting: boolean,
    isPlowing: boolean,
  ) => {
    frontWheelSteers.forEach((g) => {
      g.rotation.y = THREE.MathUtils.damp(g.rotation.y, steerAngle * 0.9, 14, dt);
    });
    bodyGroup.rotation.z = THREE.MathUtils.damp(
      bodyGroup.rotation.z,
      THREE.MathUtils.clamp(-yawRate * 0.065, -0.22, 0.22),
      10,
      dt,
    );
    bodyGroup.rotation.x = THREE.MathUtils.damp(
      bodyGroup.rotation.x,
      THREE.MathUtils.clamp(-accelRate * 0.008 - (isBoosting ? 0.05 : 0), -0.1, 0.1),
      10,
      dt,
    );
    bladeGroup.position.y = THREE.MathUtils.damp(bladeGroup.position.y, isPlowing ? 0.06 : 0.11, 14, dt);
    beaconPivot.rotation.y += dt * (isBoosting ? 12 : 6 + Math.abs(speed) * 0.4);
  };

  const setLightingState = (
    headlightIntensity: number,
    headlightPoolOpacity: number,
    emissiveScale: number,
  ) => {
    headlightSpot.intensity = headlightIntensity;
    headlightPoolMat.opacity = headlightPoolOpacity;
    beaconMat.emissiveIntensity = 1.2 + emissiveScale * 0.7;
  };

  return {
    root,
    bodyGroup,
    bladeGroup,
    bladeWings,
    heatedEdgeMat,
    exhaustStacks,
    beaconPivot,
    frontWheelSteers,
    wheels,
    thermosBadge,
    applyUpgrades,
    setLightingState,
    updateVisuals,
  };
}

export function createCrawlerPlow(textures: ProceduralTextures): PlowTruckRig {
  const root = new THREE.Group();

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(4.2, 4.9).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      depthWrite: false,
      opacity: 0.58,
    }),
  );
  shadow.position.y = 0.025;
  root.add(shadow);

  const armorMat = new THREE.MeshPhysicalMaterial({
    color: 0xd97706, // Heavy industrial amber-ochre armor
    roughness: 0.36,
    metalness: 0.32,
    clearcoat: 0.45,
  });
  const treadMat = new THREE.MeshStandardMaterial({
    color: 0x181c24,
    roughness: 0.9,
    metalness: 0.15,
  });
  const darkSteelMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.55,
    metalness: 0.65,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xffd796,
    emissive: 0xffa73b,
    emissiveIntensity: 0.48,
    roughness: 0.15,
  });
  const heatedEdgeMat = new THREE.MeshStandardMaterial({
    color: 0x333842,
    emissive: 0xff6b1a,
    emissiveIntensity: 0,
    roughness: 0.45,
    metalness: 0.55,
  });
  const bladeYellowMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.35,
    metalness: 0.35,
  });

  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  // Heavy twin armored caterpillar treads + bogie rollers
  const wheels: THREE.Group[] = [];
  const frontWheelSteers: THREE.Group[] = [];
  const rollerGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.42, 12);
  rollerGeo.rotateZ(Math.PI / 2);

  [-0.92, 0.92].forEach((tx) => {
    const treadBelt = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.58, 2.86), treadMat);
    treadBelt.position.set(tx, 0.32, -0.05);
    treadBelt.castShadow = true;
    treadBelt.receiveShadow = true;
    root.add(treadBelt);

    const armorSkirt = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.22, 2.7), darkSteelMat);
    armorSkirt.position.set(tx, 0.62, -0.05);
    bodyGroup.add(armorSkirt);

    [-1.1, -0.35, 0.35, 1.05].forEach((rz) => {
      const rollerGroup = new THREE.Group();
      rollerGroup.position.set(tx, 0.28, rz);
      const roller = new THREE.Mesh(rollerGeo, darkSteelMat);
      rollerGroup.add(roller);
      root.add(rollerGroup);
      wheels.push(rollerGroup);
    });
  });

  // Heavy armored lower hull & cab
  const deck = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.45, 2.65), darkSteelMat);
  deck.position.set(0, 0.72, -0.05);
  deck.castShadow = true;
  bodyGroup.add(deck);

  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.55, 1.05), armorMat);
  hood.position.set(0, 1.06, 0.72);
  hood.castShadow = true;
  bodyGroup.add(hood);

  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.88, 1.18), armorMat);
  cab.position.set(0, 1.38, -0.18);
  cab.castShadow = true;
  bodyGroup.add(cab);

  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.42, 0.08), glassMat);
  windshield.position.set(0, 1.5, 0.42);
  bodyGroup.add(windshield);

  const thermosBadge = new THREE.Mesh(
    new THREE.BoxGeometry(1.18, 0.55, 0.85),
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.25,
      roughness: 0.35,
      metalness: 0.45,
    }),
  );
  thermosBadge.position.set(0, 1.22, -1.04);
  thermosBadge.castShadow = true;
  bodyGroup.add(thermosBadge);

  // Twin heavy exhaust stacks
  const exhaustStacks: THREE.Mesh[] = [];
  const stackGeo = new THREE.CylinderGeometry(0.08, 0.1, 0.85, 10);
  [-0.78, 0.78].forEach((sx) => {
    const stack = new THREE.Mesh(stackGeo, darkSteelMat);
    stack.position.set(sx, 1.65, -0.78);
    stack.castShadow = true;
    bodyGroup.add(stack);
    exhaustStacks.push(stack);
  });

  // Roof beacon
  const beaconPivot = new THREE.Group();
  beaconPivot.position.set(0, 1.9, -0.15);
  bodyGroup.add(beaconPivot);
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.6,
  });
  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 0.2, 12), beaconMat);
  beaconPivot.add(beacon);

  // Powerful headlight spotlight
  const headlightSpot = new THREE.SpotLight(0xffe6a3, 0, 28, Math.PI / 4, 0.55, 1.3);
  headlightSpot.position.set(0, 1.45, 1.25);
  headlightSpot.target.position.set(0, 0, 11);
  root.add(headlightSpot, headlightSpot.target);

  const headlightPoolMat = new THREE.MeshBasicMaterial({
    color: 0xffeba8,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const headlightPool = new THREE.Mesh(
    new THREE.ConeGeometry(4.2, 10.5, 22, 1, true).rotateX(Math.PI / 2),
    headlightPoolMat,
  );
  headlightPool.position.set(0, 0.08, 6.0);
  headlightPool.scale.set(1, 0.02, 1);
  root.add(headlightPool);

  // Heavy V-Plow front blade
  const bladeGroup = new THREE.Group();
  bladeGroup.position.set(0, 0.12, 1.72);
  root.add(bladeGroup);

  const bladeWings: THREE.Mesh[] = [];
  [-0.95, 0.95].forEach((wx, idx) => {
    const vSide = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.68, 0.18), bladeYellowMat);
    vSide.position.set(wx, 0.34, 0.12);
    vSide.rotation.y = idx === 0 ? 0.24 : -0.24;
    vSide.castShadow = true;
    bladeGroup.add(vSide);

    const edge = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.12, 0.2), heatedEdgeMat);
    edge.position.set(wx, 0.07, 0.13);
    edge.rotation.y = idx === 0 ? 0.24 : -0.24;
    bladeGroup.add(edge);
    bladeWings.push(vSide);
  });

  const applyUpgrades = (upgrades: UpgradeLevels) => {
    const scaleX = 1.14 + upgrades.blade * 0.25;
    bladeGroup.scale.set(scaleX, 1, 1);
    exhaustStacks.forEach((s) => {
      const sc = 1 + upgrades.engine * 0.18;
      s.scale.set(sc, sc, sc);
    });
    heatedEdgeMat.emissiveIntensity = upgrades.heater > 0 ? 0.5 + upgrades.heater * 0.45 : 0;
    heatedEdgeMat.color.setHex(upgrades.heater > 0 ? 0x5c2d16 : 0x333842);
    thermosBadge.scale.setScalar(0.85 + upgrades.thermos * 0.14);
  };

  const updateVisuals = (
    dt: number,
    speed: number,
    _steerAngle: number,
    _yawRate: number,
    accelRate: number,
    isBoosting: boolean,
    isPlowing: boolean,
  ) => {
    wheels.forEach((w) => {
      w.rotation.x += speed * dt * 2.1;
    });
    bodyGroup.rotation.x = THREE.MathUtils.damp(
      bodyGroup.rotation.x,
      THREE.MathUtils.clamp(-accelRate * 0.004, -0.05, 0.05),
      8,
      dt,
    );
    bladeGroup.position.y = THREE.MathUtils.damp(bladeGroup.position.y, isPlowing ? 0.08 : 0.14, 12, dt);
    beaconPivot.rotation.y += dt * (isBoosting ? 10 : 5);
  };

  const setLightingState = (
    headlightIntensity: number,
    headlightPoolOpacity: number,
    emissiveScale: number,
  ) => {
    headlightSpot.intensity = headlightIntensity;
    headlightPoolMat.opacity = headlightPoolOpacity;
    beaconMat.emissiveIntensity = 1.2 + emissiveScale * 0.7;
  };

  return {
    root,
    bodyGroup,
    bladeGroup,
    bladeWings,
    heatedEdgeMat,
    exhaustStacks,
    beaconPivot,
    frontWheelSteers,
    wheels,
    thermosBadge,
    applyUpgrades,
    setLightingState,
    updateVisuals,
  };
}


