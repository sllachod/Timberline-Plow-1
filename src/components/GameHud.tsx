import React from 'react';
import { canAffordUpgrade, getUpgradeCost, UPGRADE_DEFS } from '../game/logic';
import type { HudSnapshot, LightPhaseId, UpgradeKey, WeatherKind } from '../game/types';
import { MiniRadar } from './MiniRadar';
import { MobileControls, type MobileControlMode } from './MobileControls';

interface GameHudProps {
  hud: HudSnapshot;
  dockOpen: boolean;
  radarOpen: boolean;
  isMobileLayout: boolean;
  isLandscapeCompact: boolean;
  mobileControlMode: MobileControlMode;
  onMobileControlModeChange: (mode: MobileControlMode) => void;
  onToggleDock: () => void;
  onToggleRadar: () => void;
  onBuyUpgrade: (key: UpgradeKey) => void;
  onTriggerUfoBeam: () => void;
  onToggleMute: () => void;
  onRotateCameraLeft: () => void;
  onCycleCamera: () => void;
  onToggleOverhead: () => void;
  onTogglePause: () => void;
  onRestart: () => void;
  onHonk: () => void;
  onOpenHowToPlay: () => void;
  onTouchControl: (key: 'up' | 'down' | 'left' | 'right' | 'boost', isDown: boolean) => void;
  onAnalogControl: (throttle: number, steerInput: number) => void;
}

function UpgradeIcon({ kind }: { kind: UpgradeKey }) {
  if (kind === 'blade') {
    return (
      <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
        <path
          d="M3 14 L8 8 H16 L21 14 L19 18 H5 Z"
          fill="#f59e0b"
          stroke="#2c1f18"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <path d="M6 13 H18" stroke="#fef3c7" strokeWidth="1.4" strokeLinecap="round" />
      </svg>
    );
  }
  if (kind === 'engine') {
    return (
      <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
        <path
          d="M13 3 L6 13 H12 L11 21 L18 11 H12 Z"
          fill="#ef4444"
          stroke="#2c1f18"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  if (kind === 'heater') {
    return (
      <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
        <path
          d="M12 3 C15 7 18 10 18 14 A6 6 0 1 1 6 14 C6 10 9 7 12 3 Z"
          fill="#fb923c"
          stroke="#2c1f18"
          strokeWidth="1.5"
        />
        <circle cx="12" cy="15" r="2.2" fill="#fef3c7" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
      <rect
        x="6"
        y="7"
        width="10"
        height="13"
        rx="2.5"
        fill="#38bdf8"
        stroke="#2c1f18"
        strokeWidth="1.5"
      />
      <path d="M16 10 H18.5 A1.5 1.5 0 0 1 20 11.5 V14.5 A1.5 1.5 0 0 1 18.5 16 H16" fill="none" stroke="#e0f2fe" strokeWidth="1.8" />
      <path d="M9 4 Q10 2 11 4 M12.5 4 Q13.5 2 14.5 4" stroke="#fef3c7" strokeWidth="1.5" strokeLinecap="round" fill="none" />
    </svg>
  );
}

function StarIcon({ filled }: { filled: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="h-3 w-3 sm:h-3.5 sm:w-3.5" aria-hidden="true">
      <path
        d="M12 2.5 L14.9 8.4 L21.4 9.3 L16.7 13.9 L17.8 20.4 L12 17.3 L6.2 20.4 L7.3 13.9 L2.6 9.3 L9.1 8.4 Z"
        fill={filled ? '#fbbf24' : '#231812'}
        stroke={filled ? '#fef3c7' : '#785c45'}
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function LightPhaseIcon({ phase }: { phase: LightPhaseId }) {
  if (phase === 'morning') {
    return (
      <svg viewBox="0 0 24 24" className="h-3 w-3 shrink-0" aria-hidden="true">
        <circle cx="12" cy="12" r="4.5" fill="#fde047" stroke="#b45309" strokeWidth="1.4" />
        <path
          d="M12 2.5 V5 M12 19 V21.5 M2.5 12 H5 M19 12 H21.5 M5.3 5.3 L7.1 7.1 M16.9 16.9 L18.7 18.7 M18.7 5.3 L16.9 7.1 M7.1 16.9 L5.3 18.7"
          stroke="#fde047"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  if (phase === 'sunset') {
    return (
      <svg viewBox="0 0 24 24" className="h-3 w-3 shrink-0" aria-hidden="true">
        <path d="M5 16 A7 7 0 0 1 19 16 Z" fill="#fb923c" stroke="#7c2d12" strokeWidth="1.4" />
        <path d="M3 16.5 H21 M6 20 H18" stroke="#fdba74" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className="h-3 w-3 shrink-0" aria-hidden="true">
      <path
        d="M15 4 A8 8 0 1 0 20 16 A6.2 6.2 0 1 1 15 4 Z"
        fill="#cbd5e1"
        stroke="#0f172a"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <circle cx="17.5" cy="6.5" r="1.1" fill="#fde047" />
    </svg>
  );
}

function WeatherIcon({ kind }: { kind: WeatherKind }) {
  if (kind === 'clear') {
    return (
      <svg viewBox="0 0 24 24" className="h-3 w-3 shrink-0" aria-hidden="true">
        <path
          d="M12 3 V21 M3 12 H21 M5.6 5.6 L18.4 18.4 M18.4 5.6 L5.6 18.4"
          stroke="#bae6fd"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <circle cx="12" cy="12" r="2.2" fill="#e0f2fe" />
      </svg>
    );
  }
  if (kind === 'flurry') {
    return (
      <svg viewBox="0 0 24 24" className="h-3 w-3 shrink-0" aria-hidden="true">
        <path
          d="M6.5 14 H17.5 A3.5 3.5 0 0 0 18 7.1 A5 5 0 0 0 8.4 6 A3.8 3.8 0 0 0 6.5 14 Z"
          fill="#cbd5e1"
          stroke="#475569"
          strokeWidth="1.3"
        />
        <circle cx="9" cy="18" r="1.2" fill="#93c5fd" />
        <circle cx="15" cy="18.5" r="1.2" fill="#93c5fd" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className="h-3 w-3 shrink-0" aria-hidden="true">
      <path
        d="M3 9 H16 A2.5 2.5 0 1 0 13.5 6.5 M2 13 H19 A2.5 2.5 0 1 1 16.5 15.5"
        fill="none"
        stroke="#7dd3fc"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <circle cx="7" cy="18.5" r="1.2" fill="#e0f2fe" />
      <circle cx="14" cy="19" r="1.2" fill="#e0f2fe" />
    </svg>
  );
}

function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  dockOpen,
  radarOpen,
  isMobileLayout,
  isLandscapeCompact,
  mobileControlMode,
  onMobileControlModeChange,
  onToggleDock,
  onToggleRadar,
  onBuyUpgrade,
  onTriggerUfoBeam,
  onToggleMute,
  onRotateCameraLeft,
  onCycleCamera,
  onToggleOverhead,
  onTogglePause,
  onRestart,
  onHonk,
  onOpenHowToPlay,
  onTouchControl,
  onAnalogControl,
}) => {
  const handleBoostChange = React.useCallback(
    (isDown: boolean) => onTouchControl('boost', isDown),
    [onTouchControl],
  );

  const progressRatio = Math.min(100, Math.round((hud.clearedPercent / hud.targetPercent) * 100));
  const destructionRatio = Math.min(
    100,
    Math.round((hud.destructionPercent / Math.max(1, hud.maxDestructionPercent)) * 100),
  );
  const dangerDestruction = hud.destructionPercent >= hud.maxDestructionPercent * 0.65;
  const anyAffordable = UPGRADE_DEFS.some((def) =>
    canAffordUpgrade(def.key, hud.upgrades, hud.coins),
  );

  const modeSwitcher = (
    <div
      className="lodge-panel flex items-center rounded-lg border p-0.5 text-[10px] font-bold"
      role="group"
      aria-label="Tipo de control móvil"
    >
      <button
        type="button"
        tabIndex={-1}
        data-testid="mobile-ctrl-mode-joystick"
        onClick={(e) => {
          e.currentTarget.blur();
          onMobileControlModeChange('joystick');
        }}
        className={`cursor-pointer whitespace-nowrap rounded-md px-2 py-0.5 transition-colors ${
          mobileControlMode === 'joystick'
            ? 'bg-[#c83e31] text-[#fffbeb]'
            : 'text-[#e7d8c1] hover:text-[#fffbeb]'
        }`}
      >
        Joystick
      </button>
      <button
        type="button"
        tabIndex={-1}
        data-testid="mobile-ctrl-mode-wheel"
        onClick={(e) => {
          e.currentTarget.blur();
          onMobileControlModeChange('wheel');
        }}
        className={`cursor-pointer whitespace-nowrap rounded-md px-2 py-0.5 transition-colors ${
          mobileControlMode === 'wheel'
            ? 'bg-[#38bdf8] text-[#1c140f]'
            : 'text-[#e7d8c1] hover:text-[#fffbeb]'
        }`}
      >
        Timón
      </button>
    </div>
  );

  const upgradeBar = (
    <div className="lodge-panel flex items-center justify-center gap-1.5 rounded-t-lg border-x border-t px-2.5 py-1 text-[11px] text-[#fef3c7]">
      {!isMobileLayout && (
        <>
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#fbbf24]">
              TURBO [ESPACIO]
            </span>
            <div className="h-1.5 w-14 overflow-hidden rounded-full bg-[#1f1611]">
              <div
                className="h-full rounded-full transition-all duration-75"
                style={{
                  width: `${Math.round(hud.boostCharge * 100)}%`,
                  backgroundColor: hud.isBoosting ? '#ef4444' : '#f59e0b',
                }}
              />
            </div>
          </div>
          {hud.vehicleId === 'ufo' && (
            <>
              <span className="text-[#a89078]/50">|</span>
              <button
                type="button"
                tabIndex={-1}
                data-testid="desktop-ufo-beam-btn"
                disabled={hud.ufoBeamCharge < 0.99}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onTriggerUfoBeam();
                }}
                className={`flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider transition-colors ${
                  hud.ufoBeamCharge >= 0.99
                    ? 'cursor-pointer bg-[#0284c7] text-[#fffbeb] hover:bg-[#0369a1]'
                    : 'cursor-not-allowed bg-[#1f1611] text-[#94a3b8]'
                }`}
              >
                <span>RAYO [F]</span>
                <span className="tabular-nums text-[#bae6fd]">
                  {Math.round(hud.ufoBeamCharge * 100)}%
                </span>
              </button>
            </>
          )}
          <span className="text-[#a89078]/50">|</span>
        </>
      )}
      <button
        type="button"
        tabIndex={-1}
        data-testid="toggle-upgrades-dock"
        onClick={(e) => {
          e.currentTarget.blur();
          onToggleDock();
        }}
        aria-expanded={dockOpen}
        className={`cursor-pointer whitespace-nowrap font-bold transition-colors ${
          anyAffordable && !dockOpen
            ? 'text-[#fbbf24] hover:text-[#fde68a]'
            : 'text-[#fef3c7] hover:text-[#fbbf24]'
        }`}
      >
        {dockOpen
          ? isMobileLayout
            ? '▾ Ocultar'
            : '▾ Ocultar Mejoras [H]'
          : isMobileLayout
          ? anyAffordable
            ? '▴ Mejoras (!)'
            : '▴ Mejoras'
          : anyAffordable
          ? '▴ Mejoras [H] · Disponible'
          : '▴ Mejoras [H]'}
      </button>
    </div>
  );

  const upgradeGrid = dockOpen && (
    <div
      className={`lodge-panel grid gap-1 rounded-xl border p-1 sm:p-1.5 ${
        isLandscapeCompact
          ? 'grid-cols-4 max-w-[90vw]'
          : 'grid-cols-2 sm:grid-cols-4 max-w-[94vw]'
      }`}
    >
      {UPGRADE_DEFS.map((def) => {
        const level = hud.upgrades[def.key];
        const isMax = level >= def.maxLevel;
        const cost = getUpgradeCost(def.key, level);
        const affordable = canAffordUpgrade(def.key, hud.upgrades, hud.coins);

        return (
          <button
            key={def.key}
            type="button"
            tabIndex={-1}
            data-upgrade={def.key}
            disabled={!affordable}
            onClick={(e) => {
              e.currentTarget.blur();
              onBuyUpgrade(def.key);
            }}
            className={`flex min-w-0 ${
              isLandscapeCompact
                ? 'w-[116px] px-1.5 py-1'
                : 'px-2 py-1 sm:min-w-[144px] sm:px-2.5 sm:py-1.5'
            } cursor-pointer items-center gap-1.5 rounded-lg border text-left transition-transform duration-100 ${
              isMax
                ? 'border-[#7dd3fc]/40 bg-[#1e1510]/70 text-[#a89078] cursor-default'
                : affordable
                ? 'border-[#fbbf24] bg-[#4b3526] text-[#fff8eb] hover:-translate-y-0.5 hover:bg-[#5b4130]'
                : 'border-[#8a6d53]/40 bg-[#211712]/70 text-[#a89078] opacity-80 cursor-not-allowed'
            }`}
          >
            <UpgradeIcon kind={def.key} />
            <div className="flex flex-1 flex-col min-w-0">
              <div className="flex items-center justify-between gap-1">
                <span className="truncate text-[10px] sm:text-[11px] font-bold text-[#fff8eb]">
                  {def.name}
                </span>
                {!isMobileLayout && (
                  <span className="text-[9px] font-bold text-[#e8b86d]">[{def.hotkey}]</span>
                )}
              </div>
              <div className="mt-0.5 flex items-center justify-between gap-1">
                <div className="flex items-center gap-0.5" aria-label={`Nivel ${level} de ${def.maxLevel}`}>
                  {Array.from({ length: def.maxLevel }).map((_, i) => (
                    <span
                      key={i}
                      className="h-1 w-2 sm:w-2.5 rounded-sm"
                      style={{
                        backgroundColor: i < level ? def.accentHex : '#4a3629',
                      }}
                    />
                  ))}
                </div>
                <span
                  className={`tabular-nums text-[10px] font-extrabold ${
                    isMax ? 'text-[#7dd3fc]' : affordable ? 'text-[#fbbf24]' : 'text-[#8a6d53]'
                  }`}
                >
                  {isMax ? 'MÁX' : `${cost}`}
                </span>
              </div>
            </div>
          </button>
        );
      })}
    </div>
  );

  return (
    <div
      className={`pointer-events-none fixed inset-0 z-10 flex flex-col justify-between ${
        isLandscapeCompact ? 'p-1.5' : 'p-2 sm:p-3.5'
      }`}
      aria-label="Interfaz de Juego"
    >
      {/* TOP BAR + CENTER FLOW BANNER */}
      <div className="flex flex-col gap-1">
        <div className="flex items-start justify-between gap-2">
          {/* Top-Left Stack: Compact Alpine Telemetry Plaque + Toggleable Snow Radar */}
          <div className="flex flex-col items-start gap-1.5">
            <div
              className={`lodge-panel rounded-xl border text-[#fff8eb] ${
                isLandscapeCompact
                  ? 'w-[236px] px-2.5 py-1.5'
                  : isMobileLayout
                  ? 'w-[206px] px-2.5 py-1.5'
                  : 'w-[264px] px-3 py-2'
              }`}
            >
            {/* Line 1: Stage Name & Target / Survival Clock */}
            <div className="flex items-baseline justify-between gap-1.5">
              <div className="flex items-baseline gap-1 min-w-0">
                <span
                  className={`font-display truncate font-bold tracking-wide text-[#fef3c7] ${
                    isMobileLayout ? 'text-xs' : 'text-sm'
                  }`}
                >
                  {hud.stageName}
                </span>
                {!isMobileLayout && hud.gameMode === 'campaign' && (
                  <span className="whitespace-nowrap shrink-0 text-[9px] font-bold uppercase tracking-wider text-[#e8b86d]">
                    · {hud.difficultyLabel}
                  </span>
                )}
              </div>
              {hud.gameMode === 'campaign' ? (
                <span className="tabular-nums shrink-0 text-[11px] font-bold text-[#7dd3fc]">
                  {Math.round(hud.clearedPercent)}%/{hud.targetPercent}%
                </span>
              ) : (
                <span
                  data-testid="hud-survival-clock"
                  className="tabular-nums shrink-0 text-[11px] font-bold text-[#fde047]"
                >
                  {formatClock(hud.elapsedSeconds)}
                </span>
              )}
            </div>

            {/* Progress / Status Compact Bars */}
            {hud.gameMode === 'campaign' ? (
              <div className="mt-1 space-y-1">
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#1b120d]">
                  <div
                    className="h-full rounded-full bg-[#38bdf8] transition-all duration-150"
                    style={{ width: `${progressRatio}%` }}
                  />
                </div>
                <div className="flex items-center justify-between gap-1.5">
                  <span
                    className={`text-[9px] sm:text-[10px] font-bold ${
                      dangerDestruction ? 'text-[#f87171]' : 'text-[#e7d8c1]'
                    }`}
                  >
                    Daño {hud.destructionPercent}%/{hud.maxDestructionPercent}%
                  </span>
                  <div
                    className="flex items-center gap-0.5"
                    aria-label={`Calificación actual: ${hud.stars} de 3 estrellas`}
                  >
                    {[1, 2, 3].map((n) => (
                      <StarIcon key={n} filled={hud.stars >= n} />
                    ))}
                  </div>
                </div>
                <div className="h-1 w-full overflow-hidden rounded-full bg-[#1b120d]">
                  <div
                    data-testid="hud-destruction-bar"
                    className="h-full rounded-full transition-all duration-150"
                    style={{
                      width: `${destructionRatio}%`,
                      backgroundColor: dangerDestruction ? '#ef4444' : '#f59e0b',
                    }}
                  />
                </div>
                {hud.vehicleId !== 'ufo' &&
                  (hud.stuckPercent > 3 || hud.vehicleHealth < 100) && (
                    <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                      <div>
                        <div className="flex items-center justify-between text-[9px] font-bold">
                          <span
                            className={
                              hud.vehicleHealth <= 35 ? 'text-[#f87171]' : 'text-[#e7d8c1]'
                            }
                          >
                            Integridad
                          </span>
                          <span
                            data-testid="hud-vehicle-health"
                            className={`tabular-nums ${
                              hud.vehicleHealth <= 35
                                ? 'text-[#f87171]'
                                : hud.vehicleHealth <= 65
                                ? 'text-[#fbbf24]'
                                : 'text-[#4ade80]'
                            }`}
                          >
                            {hud.vehicleHealth}%
                          </span>
                        </div>
                        <div className="mt-0.5 h-1 overflow-hidden rounded-full bg-[#1b120d]">
                          <div
                            className="h-full rounded-full transition-all duration-150"
                            style={{
                              width: `${Math.max(0, Math.min(100, hud.vehicleHealth))}%`,
                              backgroundColor:
                                hud.vehicleHealth <= 35
                                  ? '#ef4444'
                                  : hud.vehicleHealth <= 65
                                  ? '#f59e0b'
                                  : '#4ade80',
                            }}
                          />
                        </div>
                      </div>

                      <div>
                        <div className="flex items-center justify-between text-[9px] font-bold">
                          <span
                            className={
                              hud.isBoggedDown || hud.stuckPercent >= 50
                                ? 'text-[#fbbf24]'
                                : 'text-[#e7d8c1]'
                            }
                          >
                            Atasco
                          </span>
                          <span
                            data-testid="hud-stuck-meter"
                            className={`tabular-nums ${
                              hud.stuckPercent >= 70
                                ? 'text-[#f87171]'
                                : hud.stuckPercent >= 35
                                ? 'text-[#fbbf24]'
                                : 'text-[#7dd3fc]'
                            }`}
                          >
                            {hud.stuckPercent}%
                          </span>
                        </div>
                        <div className="mt-0.5 h-1 overflow-hidden rounded-full bg-[#1b120d]">
                          <div
                            className="h-full rounded-full transition-all duration-100"
                            style={{
                              width: `${Math.max(0, Math.min(100, hud.stuckPercent))}%`,
                              backgroundColor:
                                hud.stuckPercent >= 70
                                  ? '#ef4444'
                                  : hud.stuckPercent >= 35
                                  ? '#f59e0b'
                                  : '#38bdf8',
                            }}
                          />
                        </div>
                      </div>
                    </div>
                  )}
              </div>
            ) : (
              <div className="mt-1 space-y-1">
                {/* Side-by-side compact Integrity & Stuck meters */}
                <div className="grid grid-cols-2 gap-1.5">
                  <div>
                    <div className="flex items-center justify-between text-[9px] font-bold">
                      <span className={hud.vehicleHealth <= 35 ? 'text-[#f87171]' : 'text-[#e7d8c1]'}>
                        Integridad
                      </span>
                      <span
                        data-testid="hud-vehicle-health"
                        className={`tabular-nums ${
                          hud.vehicleHealth <= 35
                            ? 'text-[#f87171]'
                            : hud.vehicleHealth <= 65
                            ? 'text-[#fbbf24]'
                            : 'text-[#4ade80]'
                        }`}
                      >
                        {hud.vehicleHealth}%
                      </span>
                    </div>
                    <div className="mt-0.5 h-1.5 overflow-hidden rounded-full bg-[#1b120d]">
                      <div
                        className="h-full rounded-full transition-all duration-150"
                        style={{
                          width: `${Math.max(0, Math.min(100, hud.vehicleHealth))}%`,
                          backgroundColor:
                            hud.vehicleHealth <= 35
                              ? '#ef4444'
                              : hud.vehicleHealth <= 65
                              ? '#f59e0b'
                              : '#4ade80',
                        }}
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-[9px] font-bold">
                      <span
                        className={
                          hud.isBoggedDown || hud.stuckPercent >= 55
                            ? 'text-[#fbbf24]'
                            : 'text-[#e7d8c1]'
                        }
                      >
                        Atasco
                      </span>
                      <span
                        data-testid="hud-stuck-meter"
                        className={`tabular-nums ${
                          hud.stuckPercent >= 70
                            ? 'text-[#f87171]'
                            : hud.stuckPercent >= 35
                            ? 'text-[#fbbf24]'
                            : 'text-[#7dd3fc]'
                        }`}
                      >
                        {hud.stuckPercent}%
                      </span>
                    </div>
                    <div className="mt-0.5 h-1.5 overflow-hidden rounded-full bg-[#1b120d]">
                      <div
                        className="h-full rounded-full transition-all duration-100"
                        style={{
                          width: `${Math.max(0, Math.min(100, hud.stuckPercent))}%`,
                          backgroundColor:
                            hud.stuckPercent >= 70
                              ? '#ef4444'
                              : hud.stuckPercent >= 35
                              ? '#f59e0b'
                              : '#38bdf8',
                        }}
                      />
                    </div>
                  </div>
                </div>

                {/* Mode Progress Line */}
                <div className="flex items-center justify-between gap-1 text-[10px] font-bold">
                  {hud.gameMode === 'rescue' ? (
                    <>
                      <span data-testid="hud-rescues-count" className="text-[#6ee7b7]">
                        Rescates: {hud.rescuesCompleted}
                      </span>
                      <span data-testid="hud-distance-meters" className="tabular-nums text-[#93c5fd]">
                        {hud.distanceMeters} m
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="text-[#bae6fd]">Despejados:</span>
                      <span data-testid="hud-blocks-cleared" className="tabular-nums text-[#7dd3fc]">
                        {hud.totalBlocksCleared} bloques
                      </span>
                    </>
                  )}
                </div>
              </div>
            )}

            {/* Line 3: Coins & Points */}
            <div className="lodge-divider mt-1 flex items-center justify-between gap-2 border-t pt-1 text-xs">
              <div className="flex items-center gap-1" aria-label={`Monedas: ${hud.coins}`}>
                <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0" aria-hidden="true">
                  <circle cx="12" cy="12" r="9.5" fill="#fbbf24" stroke="#78350f" strokeWidth="1.8" />
                  <path
                    d="M12 6.5 V17.5 M7.2 9.2 L16.8 14.8 M16.8 9.2 L7.2 14.8"
                    stroke="#78350f"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                  />
                </svg>
                <span
                  data-testid="hud-coins"
                  className="font-display tabular-nums text-xs sm:text-sm font-bold text-[#fbbf24]"
                >
                  {Math.round(hud.coins)}
                </span>
              </div>

              <div className="flex items-baseline gap-1" aria-label={`Puntos: ${hud.score}`}>
                <span className="text-[9px] font-bold uppercase tracking-wider text-[#d6c2a5]">
                  PTS
                </span>
                <span
                  data-testid="hud-score"
                  className="font-display tabular-nums text-xs sm:text-sm font-bold text-[#fff8eb]"
                >
                  {Math.round(hud.score).toLocaleString()}
                </span>
              </div>
            </div>

            {/* Line 4: Compact Weather, Light & Grip Strip */}
            <div className="lodge-divider mt-0.5 flex items-center justify-between gap-1 border-t pt-0.5 text-[9px] sm:text-[10px]">
              <div className="flex items-center gap-1 min-w-0">
                <LightPhaseIcon phase={hud.lightPhase} />
                <span data-testid="hud-light-phase" className="truncate font-semibold text-[#f5e6cc]">
                  {hud.lightPhaseLabel}
                </span>
                <span aria-hidden="true" className="text-[#a89078]">·</span>
                <WeatherIcon kind={hud.weatherKind} />
                <span
                  data-testid="hud-weather"
                  className={`truncate font-semibold ${
                    hud.weatherKind === 'snowstorm' ? 'text-[#7dd3fc]' : 'text-[#e7d8c1]'
                  }`}
                >
                  {hud.weatherLabel}
                </span>
              </div>
              <div className="flex items-center gap-1 shrink-0 tabular-nums">
                {hud.hiddenTotalCount > 0 && (
                  <span
                    data-testid="hud-hidden-snow"
                    className="font-bold text-[#7dd3fc]"
                    title="Bloques de nieve oculta tras cabañas"
                  >
                    {hud.hiddenClearedCount}/{hud.hiddenTotalCount}
                  </span>
                )}
                <span
                  data-testid="hud-grip"
                  className={`font-bold ${
                    hud.gripPercent <= 55
                      ? 'text-[#f87171]'
                      : hud.gripPercent <= 82
                      ? 'text-[#fbbf24]'
                      : 'text-[#86efac]'
                  }`}
                >
                  {hud.gripPercent}%
                </span>
                <span data-testid="hud-visibility" className="sr-only">
                  Luz {hud.visibilityPercent}%
                </span>
              </div>
            </div>

            {hud.onBlackIce && (
              <div
                data-testid="hud-black-ice-alert"
                className="mt-1 rounded-md border border-[#60a5fa]/65 bg-[#1e3a8a]/75 px-1.5 py-0.5 text-center text-[9px] sm:text-[10px] font-extrabold uppercase tracking-wider text-[#dbeafe]"
              >
                ¡Hielo Negro! Agarre reducido
              </div>
            )}
          </div>

          {radarOpen && <MiniRadar radar={hud.radar} compact={isMobileLayout} />}
          </div>

          {/* Top-Right Column: Utility Buttons + Streak & Alert Banners Underneath */}
          <div className="flex flex-col items-end gap-1.5 shrink-0">
            <div
              className={`pointer-events-auto shrink-0 ${
                isMobileLayout && !isLandscapeCompact
                  ? 'grid grid-cols-4 gap-1'
                  : 'flex items-center gap-1'
              }`}
            >
            <button
              type="button"
              tabIndex={-1}
              data-testid="hud-how-to-play"
              aria-label="Cómo Jugar"
              title="Cómo Jugar"
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenHowToPlay();
              }}
              className="btn-cedar flex h-7 w-7 sm:h-8 sm:w-8 lg:h-9 lg:w-9 cursor-pointer items-center justify-center rounded-lg border font-display text-xs sm:text-sm font-bold text-[#fde68a] transition-transform hover:-translate-y-0.5"
            >
              ?
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label="Tocar Bocina (E)"
              title="Tocar Bocina (E)"
              onClick={(e) => {
                e.currentTarget.blur();
                onHonk();
              }}
              className="btn-cedar flex h-7 w-7 sm:h-8 sm:w-8 lg:h-9 lg:w-9 cursor-pointer items-center justify-center rounded-lg border text-[#fef3c7] transition-transform hover:-translate-y-0.5"
            >
              <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 sm:h-4 sm:w-4" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M4 14h3l6 4V6l-6 4H4z" fill="currentColor" fillOpacity="0.2" />
                <path d="M16.5 9.5a4 4 0 0 1 0 5M19 7a7.5 7.5 0 0 1 0 10" strokeLinecap="round" />
              </svg>
            </button>

            {!isMobileLayout && (
              <button
                type="button"
                tabIndex={-1}
                aria-label="Rotar Cámara Izquierda (Q)"
                title="Rotar Cámara Izquierda (Q)"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onRotateCameraLeft();
                }}
                className="btn-cedar flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border text-[#bae6fd] transition-transform hover:-translate-y-0.5"
              >
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M21 12a9 9 0 0 0-15-6.7L3 8" strokeLinecap="round" />
                  <path d="M3 3v5h5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
            )}

            <button
              type="button"
              tabIndex={-1}
              aria-label="Rotar Cámara (C)"
              title="Rotar Cámara (C)"
              onClick={(e) => {
                e.currentTarget.blur();
                onCycleCamera();
              }}
              className="btn-cedar flex h-7 w-7 sm:h-8 sm:w-8 lg:h-9 lg:w-9 cursor-pointer items-center justify-center rounded-lg border text-[#bae6fd] transition-transform hover:-translate-y-0.5"
            >
              <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 sm:h-4 sm:w-4" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M3 12a9 9 0 0 1 15-6.7L21 8" strokeLinecap="round" />
                <path d="M21 3v5h-5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>

            <button
              type="button"
              tabIndex={-1}
              data-testid="hud-toggle-radar"
              aria-label={radarOpen ? 'Ocultar Radar (Tab)' : 'Mostrar Radar (Tab)'}
              title={radarOpen ? 'Ocultar Radar (Tab)' : 'Mostrar Radar (Tab)'}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleRadar();
              }}
              className={`flex h-7 w-7 sm:h-8 sm:w-8 lg:h-9 lg:w-9 cursor-pointer items-center justify-center rounded-lg border shadow-md transition-transform hover:-translate-y-0.5 ${
                radarOpen
                  ? 'border-[#7dd3fc] bg-[#1d3f54] text-[#bae6fd]'
                  : 'btn-cedar text-[#f5e6cc]'
              }`}
            >
              <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 sm:h-4 sm:w-4" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="8.5" />
                <circle cx="12" cy="12" r="4" strokeOpacity="0.65" />
                <path d="M12 12 L17.5 6.5" strokeLinecap="round" />
                <circle cx="12" cy="12" r="1.4" fill="currentColor" />
              </svg>
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label="Vista Aérea (V)"
              title="Vista Aérea (V)"
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleOverhead();
              }}
              className={`flex h-7 w-7 sm:h-8 sm:w-8 lg:h-9 lg:w-9 cursor-pointer items-center justify-center rounded-lg border shadow-md transition-transform hover:-translate-y-0.5 ${
                hud.cameraPreset === 4
                  ? 'border-[#fbbf24] bg-[#8b5a2b] text-[#fffbeb]'
                  : 'btn-cedar text-[#f5e6cc]'
              }`}
            >
              <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 sm:h-4 sm:w-4" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="4" y="4" width="16" height="16" rx="2.5" />
                <circle cx="12" cy="12" r="2.5" fill="currentColor" />
              </svg>
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label={hud.muted ? 'Activar Audio (M)' : 'Silenciar Audio (M)'}
              title={hud.muted ? 'Activar Audio (M)' : 'Silenciar Audio (M)'}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              className="btn-cedar flex h-7 w-7 sm:h-8 sm:w-8 lg:h-9 lg:w-9 cursor-pointer items-center justify-center rounded-lg border transition-transform hover:-translate-y-0.5"
            >
              {hud.muted ? (
                <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-[#f87171]" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M4 14h3l5 4V6l-5 4H4z" fill="currentColor" fillOpacity="0.2" />
                  <path d="M16 9l5 6M21 9l-5 6" strokeLinecap="round" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-[#86efac]" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M4 14h3l5 4V6l-5 4H4z" fill="currentColor" fillOpacity="0.2" />
                  <path d="M16 9.5a3.5 3.5 0 0 1 0 5M18.5 7a7 7 0 0 1 0 10" strokeLinecap="round" />
                </svg>
              )}
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label="Reiniciar Turno (R)"
              title="Reiniciar Turno (R)"
              onClick={(e) => {
                e.currentTarget.blur();
                onRestart();
              }}
              className="btn-cedar flex h-7 w-7 sm:h-8 sm:w-8 lg:h-9 lg:w-9 cursor-pointer items-center justify-center rounded-lg border text-[#fff8eb] transition-transform hover:-translate-y-0.5"
            >
              <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 sm:h-4 sm:w-4" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M3 12a9 9 0 1 0 3-6.7L3 8" strokeLinecap="round" />
                <path d="M3 3v5h5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label="Pausar Juego (Esc)"
              title="Pausar Juego (Esc)"
              onClick={(e) => {
                e.currentTarget.blur();
                onTogglePause();
              }}
              className="btn-cedar flex h-7 w-7 sm:h-8 sm:w-8 lg:h-9 lg:w-9 cursor-pointer items-center justify-center rounded-lg border text-[#fff8eb] transition-transform hover:-translate-y-0.5"
            >
              <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 sm:h-4 sm:w-4" fill="currentColor">
                <rect x="6.5" y="5.5" width="4" height="13" rx="1" />
                <rect x="13.5" y="5.5" width="4" height="13" rx="1" />
              </svg>
            </button>
            </div>

            {/* Active Rescue, Combo Streak & Event Alert neatly anchored below top-right buttons */}
            {(hud.gameMode === 'rescue' && hud.activeRescue) ||
            hud.comboMultiplier >= 2 ||
            hud.lastEventBanner ? (
              <div className="pointer-events-none flex flex-col items-end gap-1">
                {hud.gameMode === 'rescue' && hud.activeRescue && (
                  <div
                    data-testid="hud-active-rescue"
                    className="w-[162px] sm:w-[230px] rounded-xl border border-[#6ee7b7]/75 bg-[#1b3a2e]/90 px-2.5 py-1 text-[#ecfdf5] shadow-[0_6px_16px_rgba(14,32,24,0.38)]"
                  >
                    <div className="flex items-center justify-between gap-1.5 text-[10px] sm:text-[11px] font-bold">
                      <span className="truncate text-[#a7f3d0]">
                        {hud.activeRescue.label}
                      </span>
                      <span className="tabular-nums shrink-0 text-[#fde047]">
                        {Math.ceil(hud.activeRescue.timeLeft)}s · {hud.activeRescue.distanceMeters}m
                      </span>
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5">
                      <div className="h-1 flex-1 overflow-hidden rounded-full bg-[#11261e]">
                        <div
                          className="h-full rounded-full bg-[#52b788] transition-all duration-150"
                          style={{
                            width: `${Math.min(
                              100,
                              Math.round(
                                (hud.activeRescue.clearedCells /
                                  Math.max(1, hud.activeRescue.totalCells)) *
                                  100,
                              ),
                            )}%`,
                          }}
                        />
                      </div>
                      <span className="tabular-nums text-[9px] sm:text-[10px] font-bold text-[#d8f3dc]">
                        {hud.activeRescue.clearedCells}/{hud.activeRescue.totalCells}
                      </span>
                    </div>
                  </div>
                )}

                {hud.comboMultiplier >= 2 && (
                  <div
                    data-testid="hud-combo"
                    className="lodge-panel flex items-center gap-1.5 sm:gap-2 rounded-lg border px-2 sm:px-2.5 py-0.5"
                  >
                    <span className="font-display tabular-nums text-sm sm:text-base font-bold text-[#fbbf24]">
                      {hud.comboMultiplier}x
                    </span>
                    <span className="text-[9px] sm:text-[10px] font-extrabold uppercase tracking-wider text-[#fef3c7]">
                      RACHA
                    </span>
                    <div className="h-1.5 w-11 sm:w-14 overflow-hidden rounded-full bg-[#1b120d]">
                      <div
                        className="h-full rounded-full bg-[#f59e0b]"
                        style={{ width: `${Math.round(hud.comboTimerRatio * 100)}%` }}
                      />
                    </div>
                  </div>
                )}

                {hud.lastEventBanner && (
                  <div
                    data-testid="hud-event-banner"
                    className="hud-text-stroke font-display max-w-[162px] sm:max-w-[260px] text-right text-[11px] sm:text-sm font-bold leading-snug tracking-wide text-[#fef3c7]"
                  >
                    {hud.lastEventBanner}
                  </div>
                )}
              </div>
            ) : null}
          </div>
        </div>
      </div>

      {/* BOTTOM REGION: Adaptive Mobile Portrait, Mobile Landscape, or Desktop */}
      {isMobileLayout ? (
        isLandscapeCompact ? (
          <div className="flex flex-col items-center gap-1">
            {dockOpen && <div className="pointer-events-auto">{upgradeGrid}</div>}
            <MobileControls
              mode={mobileControlMode}
              isLandscape={true}
              isBoosting={hud.isBoosting}
              boostCharge={hud.boostCharge}
              hasUfoBeam={hud.vehicleId === 'ufo'}
              ufoBeamCharge={hud.ufoBeamCharge}
              onAnalogControl={onAnalogControl}
              onBoostChange={handleBoostChange}
              onUfoBeam={onTriggerUfoBeam}
              centerSlot={
                <div className="flex flex-col items-center gap-1">
                  {modeSwitcher}
                  {upgradeBar}
                </div>
              }
            />
          </div>
        ) : (
          <div className="flex flex-col items-center gap-1.5">
            <div className="pointer-events-auto flex flex-col items-center gap-1">
              {upgradeGrid}
              <div className="flex flex-wrap items-center justify-center gap-1.5">
                {modeSwitcher}
                {upgradeBar}
              </div>
            </div>
            <MobileControls
              mode={mobileControlMode}
              isLandscape={false}
              isBoosting={hud.isBoosting}
              boostCharge={hud.boostCharge}
              hasUfoBeam={hud.vehicleId === 'ufo'}
              ufoBeamCharge={hud.ufoBeamCharge}
              onAnalogControl={onAnalogControl}
              onBoostChange={handleBoostChange}
              onUfoBeam={onTriggerUfoBeam}
            />
          </div>
        )
      ) : (
        <div className="flex flex-col items-center">
          <div className="pointer-events-auto flex flex-col items-center">
            {upgradeBar}
            {upgradeGrid}
          </div>
        </div>
      )}
    </div>
  );
};
