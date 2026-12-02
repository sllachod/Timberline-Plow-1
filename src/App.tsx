import { useCallback, useEffect, useRef, useState } from 'react';
import { CozyAudioEngine } from './audio/synth';
import { GameHud } from './components/GameHud';
import { HowToPlayModal } from './components/HowToPlayModal';
import { LevelSelectModal } from './components/LevelSelectModal';
import type { MobileControlMode } from './components/MobileControls';
import { StatusModal } from './components/StatusModal';
import { TitleOverlay } from './components/TitleOverlay';
import { VehicleSelectModal } from './components/VehicleSelectModal';
import { createInitialUpgrades } from './game/logic';
import type { GameMode, HudSnapshot, StageSummaryItem, UpgradeKey, VehicleId } from './game/types';
import { SnowWorld } from './scene/SnowWorld';

const MOBILE_CONTROL_STORAGE_KEY = 'timberline_mobile_ctrl_v1';

function readViewportInfo(): { isMobileLayout: boolean; isLandscapeCompact: boolean } {
  if (typeof window === 'undefined') {
    return { isMobileLayout: false, isLandscapeCompact: false };
  }
  const w = window.innerWidth;
  const h = window.innerHeight;
  const coarse =
    typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  const isLandscapeCompact = w > h && h < 580;
  const isMobileLayout = coarse || w < 1024 || h < 580;
  return { isMobileLayout, isLandscapeCompact };
}

const INITIAL_HUD: HudSnapshot = {
  phase: 'title',
  outcome: 'none',
  gameMode: 'campaign',
  defeatReason: 'none',
  stageIndex: 0,
  stageName: 'Callejón del Pino',
  stageSubtitle: 'Despeja la nieve matutina sin destruir el mobiliario urbano',
  biome: 'alpine',
  difficultyLabel: 'Fácil',
  vehicleId: 'truck',
  vehicleName: 'Camión Timberline',
  unlockedVehicles: ['truck', 'ufo'],
  clearedCount: 0,
  totalCount: 1,
  clearedPercent: 0,
  targetPercent: 90,
  hiddenClearedCount: 0,
  hiddenTotalCount: 0,
  destroyedCount: 0,
  totalDestructible: 1,
  destructionPercent: 0,
  maxDestructionPercent: 30,
  vehicleHealth: 100,
  stuckPercent: 0,
  isBoggedDown: false,
  onBlackIce: false,
  rescuesCompleted: 0,
  distanceMeters: 0,
  totalBlocksCleared: 0,
  activeRescue: null,
  stars: 3,
  coins: 0,
  bankedCoins: 0,
  stageCoinsEarned: 0,
  score: 0,
  bestScore: 0,
  comboMultiplier: 1,
  comboStreak: 0,
  comboTimerRatio: 0,
  bestCombo: 1,
  boostCharge: 1,
  isBoosting: false,
  ufoBeamCharge: 1,
  elapsedSeconds: 0,
  lightPhase: 'morning',
  lightPhaseLabel: 'Mañana',
  weatherKind: 'clear',
  weatherLabel: 'Despejado',
  weatherIntensity: 0,
  gripPercent: 100,
  visibilityPercent: 100,
  darknessProgress: 0,
  upgrades: createInitialUpgrades(),
  muted: false,
  cameraPreset: 0,
  lastEventBanner: null,
  radar: {
    centerX: 0,
    centerZ: 0,
    range: 24,
    truckX: 0,
    truckZ: 0,
    truckYaw: 0,
    dots: [],
  },
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const worldRef = useRef<SnowWorld | null>(null);
  const audioRef = useRef<CozyAudioEngine | null>(null);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [viewport, setViewport] = useState(() => readViewportInfo());
  const [dockOpen, setDockOpen] = useState(false);
  const [radarOpen, setRadarOpen] = useState(() => !readViewportInfo().isLandscapeCompact);
  const [mobileControlMode, setMobileControlMode] = useState<MobileControlMode>(() => {
    try {
      const saved = window.localStorage.getItem(MOBILE_CONTROL_STORAGE_KEY);
      if (saved === 'wheel' || saved === 'joystick') return saved;
    } catch {
      // ignore
    }
    return 'joystick';
  });
  const [levelSelectOpen, setLevelSelectOpen] = useState(false);
  const [vehicleSelectOpen, setVehicleSelectOpen] = useState(false);
  const [howToPlayOpen, setHowToPlayOpen] = useState(false);
  const [stageCatalog, setStageCatalog] = useState<StageSummaryItem[]>([]);
  const levelSelectOpenRef = useRef(false);
  levelSelectOpenRef.current = levelSelectOpen;
  const vehicleSelectOpenRef = useRef(false);
  vehicleSelectOpenRef.current = vehicleSelectOpen;
  const howToPlayOpenRef = useRef(false);
  howToPlayOpenRef.current = howToPlayOpen;
  const resumeAfterHelpRef = useRef(false);

  useEffect(() => {
    const onResize = () => {
      const next = readViewportInfo();
      setViewport(next);
      if (next.isLandscapeCompact) {
        setDockOpen(false);
      }
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
    };
  }, []);

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const params = new URLSearchParams(window.location.search);
    const autostart = params.get('autostart') === '1';
    const rawTime = Number(params.get('time') ?? '0');
    const initialElapsed = Number.isFinite(rawTime) && rawTime > 0 ? rawTime : 0;
    const rawVehicle = params.get('vehicle');
    const initialVehicle: VehicleId | undefined =
      rawVehicle === 'ufo' ||
      rawVehicle === 'truck' ||
      rawVehicle === 'snowmobile' ||
      rawVehicle === 'crawler'
        ? rawVehicle
        : undefined;
    const rawMode = params.get('mode');
    const initialMode: GameMode =
      rawMode === 'endless' || rawMode === 'rescue' ? rawMode : 'campaign';

    const audio = new CozyAudioEngine();
    audioRef.current = audio;

    const world = new SnowWorld(
      mount,
      audio,
      (snapshot) => {
        setHud(snapshot);
      },
      autostart,
      initialElapsed,
      initialVehicle,
      initialMode,
    );
    worldRef.current = world;
    setStageCatalog(world.getStageCatalog());

    const onKeyDown = (e: KeyboardEvent) => {
      const w = worldRef.current;
      if (!w) return;
      const snap = w.getSnapshot();

      if (howToPlayOpenRef.current) {
        if (e.code === 'Escape') {
          e.preventDefault();
          setHowToPlayOpen(false);
          if (resumeAfterHelpRef.current && snap.phase === 'paused') {
            resumeAfterHelpRef.current = false;
            w.togglePause();
          }
        }
        return;
      }

      if (snap.phase === 'title') {
        if (levelSelectOpenRef.current || vehicleSelectOpenRef.current) {
          if (e.code === 'Escape') {
            e.preventDefault();
            setLevelSelectOpen(false);
            setVehicleSelectOpen(false);
          }
          return;
        }
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          w.startGame();
        }
        return;
      }

      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (snap.phase === 'playing' || snap.phase === 'paused') {
          e.preventDefault();
          w.togglePause();
        }
        return;
      }

      if (e.code === 'KeyM') {
        w.toggleMute();
        return;
      }

      if (snap.phase === 'gameover') {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          if (snap.outcome === 'victory') {
            w.nextStage();
          } else {
            w.restartStage(false);
          }
        }
        return;
      }

      if (snap.phase !== 'playing') return;

      // Prevent browser scrolling on gameplay keys
      if (
        e.code === 'Space' ||
        e.code === 'ArrowUp' ||
        e.code === 'ArrowDown' ||
        e.code === 'ArrowLeft' ||
        e.code === 'ArrowRight'
      ) {
        e.preventDefault();
      }

      audioRef.current?.unlock();

      if (!e.repeat) {
        if (e.code === 'Digit1') {
          w.buyUpgrade('blade');
          return;
        }
        if (e.code === 'Digit2') {
          w.buyUpgrade('engine');
          return;
        }
        if (e.code === 'Digit3') {
          w.buyUpgrade('heater');
          return;
        }
        if (e.code === 'Digit4') {
          w.buyUpgrade('thermos');
          return;
        }
        if (e.code === 'KeyQ') {
          w.rotateCamera(-Math.PI / 4);
          return;
        }
        if (e.code === 'KeyC') {
          w.cycleCameraPreset();
          return;
        }
        if (e.code === 'KeyV') {
          w.toggleOverheadView();
          return;
        }
        if (e.code === 'KeyE') {
          w.honkHorn();
          return;
        }
        if (e.code === 'KeyF') {
          w.triggerUfoBeam();
          return;
        }
        if (e.code === 'Tab') {
          e.preventDefault();
          setRadarOpen((prev) => !prev);
          return;
        }
        if (e.code === 'KeyR') {
          w.restartStage(false);
          return;
        }
        if (e.code === 'KeyH') {
          setDockOpen((prev) => !prev);
          return;
        }
      }

      w.setKeyHeld(e.code, true);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      worldRef.current?.setKeyHeld(e.code, false);
    };

    const onBlur = () => {
      worldRef.current?.clearHeldInputs();
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        worldRef.current?.clearHeldInputs();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      world.dispose();
      audio.dispose();
      worldRef.current = null;
      audioRef.current = null;
    };
  }, []);

  const handleStart = () => {
    setLevelSelectOpen(false);
    setVehicleSelectOpen(false);
    worldRef.current?.startGame();
  };
  const handleStartEndless = () => {
    setLevelSelectOpen(false);
    setVehicleSelectOpen(false);
    worldRef.current?.startMode('endless');
  };
  const handleStartRescue = () => {
    setLevelSelectOpen(false);
    setVehicleSelectOpen(false);
    worldRef.current?.startMode('rescue');
  };
  const handleOpenLevelSelect = () => {
    if (worldRef.current) {
      setStageCatalog(worldRef.current.getStageCatalog());
    }
    setVehicleSelectOpen(false);
    setLevelSelectOpen(true);
  };
  const handleOpenVehicleSelect = () => {
    setLevelSelectOpen(false);
    setVehicleSelectOpen(true);
  };
  const handleOpenHowToPlay = () => {
    setLevelSelectOpen(false);
    setVehicleSelectOpen(false);
    const snap = worldRef.current?.getSnapshot();
    if (snap?.phase === 'playing') {
      resumeAfterHelpRef.current = true;
      worldRef.current?.togglePause();
    } else {
      resumeAfterHelpRef.current = false;
    }
    setHowToPlayOpen(true);
  };
  const handleCloseHowToPlay = () => {
    setHowToPlayOpen(false);
    const snap = worldRef.current?.getSnapshot();
    if (resumeAfterHelpRef.current && snap?.phase === 'paused') {
      resumeAfterHelpRef.current = false;
      worldRef.current?.togglePause();
    } else {
      resumeAfterHelpRef.current = false;
    }
  };
  const handleSelectVehicle = (id: VehicleId) => {
    worldRef.current?.setVehicle(id);
  };
  const handleUnlockVehicle = (id: VehicleId) => {
    worldRef.current?.unlockVehicle(id);
  };
  const handlePlayWithVehicle = (id: VehicleId) => {
    worldRef.current?.setVehicle(id);
    setVehicleSelectOpen(false);
    worldRef.current?.startGame();
  };
  const handlePlaySelectedStage = (stageId: number) => {
    setLevelSelectOpen(false);
    worldRef.current?.selectStage(stageId);
  };
  const handleTogglePause = () => worldRef.current?.togglePause();
  const handleRestart = () => worldRef.current?.restartStage(false);
  const handleNextStage = () => worldRef.current?.nextStage();
  const handleReturnToTitle = () => {
    worldRef.current?.returnToTitle();
    if (worldRef.current) {
      setStageCatalog(worldRef.current.getStageCatalog());
    }
  };
  const handleBuyUpgrade = (key: UpgradeKey) => worldRef.current?.buyUpgrade(key);
  const handleTriggerUfoBeam = useCallback(() => {
    worldRef.current?.triggerUfoBeam();
  }, []);
  const handleToggleMute = () => worldRef.current?.toggleMute();
  const handleRotateCameraLeft = () => worldRef.current?.rotateCamera(-Math.PI / 4);
  const handleCycleCamera = () => worldRef.current?.cycleCameraPreset();
  const handleToggleOverhead = () => worldRef.current?.toggleOverheadView();
  const handleHonk = () => worldRef.current?.honkHorn();
  const handleTouchControl = useCallback(
    (control: 'up' | 'down' | 'left' | 'right' | 'boost', isDown: boolean) =>
      worldRef.current?.setTouchControl(control, isDown),
    [],
  );
  const handleAnalogControl = useCallback((throttle: number, steerInput: number) => {
    worldRef.current?.setAnalogControl(throttle, steerInput);
  }, []);
  const handleMobileControlModeChange = useCallback((mode: MobileControlMode) => {
    setMobileControlMode(mode);
    try {
      window.localStorage.setItem(MOBILE_CONTROL_STORAGE_KEY, mode);
    } catch {
      // ignore
    }
  }, []);

  return (
    <main className="relative h-screen w-screen overflow-hidden">
      {/* Isolated WebGL Canvas Mount */}
      <div
        ref={canvasMountRef}
        data-testid="game-canvas-container"
        className="fixed inset-0 h-full w-full"
      />

      {hud.phase === 'title' && (
        <TitleOverlay
          bestScore={hud.bestScore}
          vehicleName={hud.vehicleName}
          isMobileLayout={viewport.isMobileLayout}
          onStart={handleStart}
          onStartEndless={handleStartEndless}
          onStartRescue={handleStartRescue}
          onOpenLevelSelect={handleOpenLevelSelect}
          onOpenVehicleSelect={handleOpenVehicleSelect}
          onOpenHowToPlay={handleOpenHowToPlay}
        />
      )}

      {hud.phase === 'title' && (
        <LevelSelectModal
          open={levelSelectOpen}
          stages={stageCatalog}
          onPlayStage={handlePlaySelectedStage}
          onClose={() => setLevelSelectOpen(false)}
        />
      )}

      {hud.phase === 'title' && (
        <VehicleSelectModal
          open={vehicleSelectOpen}
          selectedVehicle={hud.vehicleId}
          unlockedVehicles={hud.unlockedVehicles}
          bankedCoins={hud.bankedCoins}
          onSelectVehicle={handleSelectVehicle}
          onUnlockVehicle={handleUnlockVehicle}
          onPlayWithVehicle={handlePlayWithVehicle}
          onClose={() => setVehicleSelectOpen(false)}
        />
      )}

      {hud.phase !== 'title' && (
        <GameHud
          hud={hud}
          dockOpen={dockOpen}
          radarOpen={radarOpen}
          isMobileLayout={viewport.isMobileLayout}
          isLandscapeCompact={viewport.isLandscapeCompact}
          mobileControlMode={mobileControlMode}
          onMobileControlModeChange={handleMobileControlModeChange}
          onToggleDock={() => setDockOpen((prev) => !prev)}
          onToggleRadar={() => setRadarOpen((prev) => !prev)}
          onBuyUpgrade={handleBuyUpgrade}
          onTriggerUfoBeam={handleTriggerUfoBeam}
          onToggleMute={handleToggleMute}
          onRotateCameraLeft={handleRotateCameraLeft}
          onCycleCamera={handleCycleCamera}
          onToggleOverhead={handleToggleOverhead}
          onTogglePause={handleTogglePause}
          onRestart={handleRestart}
          onHonk={handleHonk}
          onOpenHowToPlay={handleOpenHowToPlay}
          onTouchControl={handleTouchControl}
          onAnalogControl={handleAnalogControl}
        />
      )}

      {!howToPlayOpen && (
        <StatusModal
          hud={hud}
          onResume={handleTogglePause}
          onRestart={handleRestart}
          onNextStage={handleNextStage}
          onReturnToTitle={handleReturnToTitle}
        />
      )}

      <HowToPlayModal
        open={howToPlayOpen}
        isMobileLayout={viewport.isMobileLayout}
        onClose={handleCloseHowToPlay}
      />
    </main>
  );
}
