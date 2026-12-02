import React from 'react';

interface TitleOverlayProps {
  bestScore: number;
  vehicleName: string;
  isMobileLayout?: boolean;
  onStart: () => void;
  onStartEndless: () => void;
  onStartRescue: () => void;
  onOpenLevelSelect: () => void;
  onOpenVehicleSelect: () => void;
  onOpenHowToPlay: () => void;
}

export const TitleOverlay: React.FC<TitleOverlayProps> = ({
  bestScore,
  vehicleName,
  isMobileLayout = false,
  onStart,
  onStartEndless,
  onStartRescue,
  onOpenLevelSelect,
  onOpenVehicleSelect,
  onOpenHowToPlay,
}) => {
  return (
    <div
      className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3 sm:p-6 [@media(max-height:520px)]:p-2.5"
      aria-label="Pantalla de Título"
    >
      {/* Top-Left Compact Alpine Wood Sign Lockup leaving center & right diorama open */}
      <div className="flex flex-col items-start gap-2 sm:gap-2.5 max-w-[340px] sm:max-w-[460px]">
        {/* Snow-Capped Cedar Plaque Emblem */}
        <div className="pointer-events-none select-none">
          <svg
            viewBox="0 0 400 120"
            className="w-[210px] sm:w-[300px] lg:w-[330px] [@media(max-height:520px)]:w-[175px] h-auto drop-shadow-[0_6px_16px_rgba(32,20,12,0.34)]"
            role="img"
            aria-label="Timberline Quitanieves"
          >
            {/* Cedar Timber Sign Board */}
            <rect
              x="10"
              y="18"
              width="380"
              height="94"
              rx="14"
              fill="#2e2017"
              fillOpacity="0.92"
              stroke="#e8b86d"
              strokeWidth="2.5"
            />
            {/* Snow Drift Cap along Top Edge */}
            <path
              d="M16 24 Q55 10 98 20 Q145 12 195 21 Q250 11 312 20 Q355 14 384 24 L384 31 Q342 27 298 33 Q246 25 190 32 Q128 24 72 33 Q38 27 16 32 Z"
              fill="#f8fafc"
            />
            {/* Alpine Pine Silhouette Emblem */}
            <path d="M36 92 L58 46 L76 74 L92 52 L114 92 Z" fill="#2d6a4f" />
            <path d="M58 46 L65 60 L58 57 L51 60 Z" fill="#f8fafc" />
            <path d="M92 52 L98 63 L92 61 L86 63 Z" fill="#f8fafc" />
            <path d="M32 93 Q73 86 118 94 L112 101 Q72 95 30 100 Z" fill="#f59e0b" />
            <text
              x="130"
              y="62"
              fill="#fff8eb"
              fontFamily="Fredoka, system-ui, sans-serif"
              fontWeight="700"
              fontSize="33"
              letterSpacing="0.5"
            >
              TIMBERLINE
            </text>
            <text
              x="132"
              y="94"
              fill="#fbbf24"
              fontFamily="Fredoka, system-ui, sans-serif"
              fontWeight="700"
              fontSize="23"
              letterSpacing="2"
            >
              QUITANIEVES
            </text>
          </svg>
        </div>

        {/* Compact Primary Action Cluster */}
        <div className="pointer-events-auto flex flex-wrap items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            data-start="true"
            onClick={(e) => {
              e.currentTarget.blur();
              onStart();
            }}
            className="btn-plow-primary font-display cursor-pointer whitespace-nowrap shrink-0 rounded-lg border-2 px-4 sm:px-5 py-1.5 sm:py-2 text-sm sm:text-base font-bold tracking-wide transition-transform duration-150 hover:-translate-y-0.5 active:translate-y-0.5"
          >
            Iniciar Turno
          </button>

          <button
            type="button"
            data-testid="open-level-select"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenLevelSelect();
            }}
            className="btn-cedar font-display cursor-pointer whitespace-nowrap shrink-0 rounded-lg border px-3 sm:px-3.5 py-1.5 sm:py-2 text-xs sm:text-sm font-bold tracking-wide transition-transform duration-150 hover:-translate-y-0.5 active:translate-y-0.5"
          >
            Elegir Nivel
          </button>

          <button
            type="button"
            data-testid="open-vehicle-select"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenVehicleSelect();
            }}
            className="btn-frost font-display cursor-pointer whitespace-nowrap shrink-0 rounded-lg border px-3 sm:px-3.5 py-1.5 sm:py-2 text-xs sm:text-sm font-bold tracking-wide transition-transform duration-150 hover:-translate-y-0.5 active:translate-y-0.5"
          >
            {vehicleName}
          </button>

          {bestScore > 0 && (
            <span className="hud-text-stroke font-display tabular-nums text-xs sm:text-sm font-bold text-[#fde68a] px-1">
              Récord {Math.round(bestScore).toLocaleString()}
            </span>
          )}
        </div>

        {/* Compact Infinite Modes Row */}
        <div className="pointer-events-auto flex flex-wrap items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            data-testid="start-endless"
            onClick={(e) => {
              e.currentTarget.blur();
              onStartEndless();
            }}
            className="btn-frost font-display cursor-pointer whitespace-nowrap shrink-0 rounded-lg border px-3 sm:px-3.5 py-1.5 text-xs sm:text-sm font-bold transition-transform duration-150 hover:-translate-y-0.5 active:translate-y-0.5"
          >
            Tormenta Infinita
          </button>

          <button
            type="button"
            data-testid="start-rescue"
            onClick={(e) => {
              e.currentTarget.blur();
              onStartRescue();
            }}
            className="btn-pine font-display cursor-pointer whitespace-nowrap shrink-0 rounded-lg border px-3 sm:px-3.5 py-1.5 text-xs sm:text-sm font-bold transition-transform duration-150 hover:-translate-y-0.5 active:translate-y-0.5"
          >
            Rescate Infinito
          </button>

          <button
            type="button"
            data-testid="open-how-to-play"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenHowToPlay();
            }}
            className="btn-cedar font-display cursor-pointer whitespace-nowrap shrink-0 rounded-lg border px-3 sm:px-3.5 py-1.5 text-xs sm:text-sm font-bold transition-transform duration-150 hover:-translate-y-0.5 active:translate-y-0.5"
          >
            Cómo Jugar
          </button>
        </div>
      </div>

      {/* Single Flat Borderless Control Hint Line */}
      <div className="flex justify-center">
        <p className="hud-text-stroke text-center text-[11px] sm:text-xs font-semibold tracking-wide text-[#fff8eb]">
          {isMobileLayout
            ? 'Joystick o Timón · Arrastra para rotar cámara · Mejoras abajo'
            : 'WASD / Flechas Conducir · Espacio Turbo · Arrastrar / Q / C / V Cámara · 1-4 Mejoras · Esc Pausa'}
        </p>
      </div>
    </div>
  );
};
