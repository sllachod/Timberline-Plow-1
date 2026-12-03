import React from 'react';
import { UPGRADE_DEFS } from '../game/logic';
import type { HudSnapshot } from '../game/types';

interface StatusModalProps {
  hud: HudSnapshot;
  onResume: () => void;
  onRestart: () => void;
  onNextStage: () => void;
  onReturnToTitle: () => void;
}

function formatTime(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function ModalStar({ filled, size = 28 }: { filled: boolean; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      className={filled ? 'drop-shadow-[0_2px_6px_rgba(251,191,36,0.5)]' : ''}
      aria-hidden="true"
    >
      <path
        d="M12 2.2 L15 8.3 L21.7 9.3 L16.8 14 L18 20.7 L12 17.5 L6 20.7 L7.2 14 L2.3 9.3 L9 8.3 Z"
        fill={filled ? '#fbbf24' : '#231812'}
        stroke={filled ? '#fef3c7' : '#785c45'}
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export const StatusModal: React.FC<StatusModalProps> = ({
  hud,
  onResume,
  onRestart,
  onNextStage,
  onReturnToTitle,
}) => {
  if (hud.phase !== 'paused' && hud.phase !== 'gameover') return null;

  const isGameOver = hud.phase === 'gameover';
  const isInfinite = hud.gameMode !== 'campaign';
  const isVictory = isGameOver && hud.outcome === 'victory';
  const isDefeat = isGameOver && hud.outcome === 'defeat';

  const starLabel =
    hud.stars === 3
      ? '¡Conducción Impecable!'
      : hud.stars === 2
      ? '¡Buen Trabajo en el Barrio!'
      : hud.stars === 1
      ? '¡Turno Completado con Daños!'
      : hud.defeatReason === 'stuck' || hud.defeatReason === 'wrecked'
      ? '¡Vehículo Sin Integridad!'
      : '¡Demasiada Destrucción Urbana!';

  const vehicleDefeatTitle =
    hud.defeatReason === 'wrecked'
      ? '¡Vehículo Averiado!'
      : hud.defeatReason === 'stuck'
      ? '¡Vehículo Destruido en la Nieve!'
      : '¡Fin de la Ruta!';

  const vehicleDefeatDesc =
    hud.defeatReason === 'wrecked'
      ? 'Los impactos y el desgaste redujeron la integridad del vehículo a 0%.'
      : hud.defeatReason === 'stuck'
      ? 'El vehículo quedó atascado y perdió toda su vida en la nieve. ¡Usa Turbo para salir!'
      : 'Fin del recorrido.';

  const isVehicleLossDefeat =
    hud.defeatReason === 'stuck' || hud.defeatReason === 'wrecked';

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-[#18100c]/55 p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={
        isVictory
          ? 'Barrio Despejado'
          : isDefeat
          ? 'Turno Fallido'
          : 'Turno en Pausa'
      }
    >
      <div
        className={`lodge-modal w-full max-h-[88vh] overflow-y-auto rounded-2xl border-2 p-4 sm:p-5 text-[#fff8eb] ${
          isGameOver ? 'max-w-md' : 'max-w-sm'
        } ${isDefeat ? 'border-[#ef4444]/85' : 'border-[#e8b86d]/75'}`}
      >
        <div className="text-center">
          <div
            className={`text-[11px] font-extrabold uppercase tracking-widest ${
              isDefeat ? 'text-[#fca5a5]' : 'text-[#fbbf24]'
            }`}
          >
            {isVictory
              ? 'Turno Completado'
              : isDefeat
              ? isInfinite
                ? hud.stageName
                : 'Turno Fallido'
              : 'Turno en Pausa'}
          </div>
          <h2 className="font-display mt-0.5 text-xl sm:text-2xl font-bold text-[#fffbeb]">
            {isVictory
              ? `¡${hud.stageName} Despejado!`
              : isDefeat
              ? isInfinite || isVehicleLossDefeat
                ? vehicleDefeatTitle
                : '¡Límite de Daños Alcanzado!'
              : hud.stageName}
          </h2>
          <p className="mt-0.5 text-xs text-[#e7d8c1]">
            {isVictory
              ? 'Caminos despejados y vecinos felices en todo el barrio.'
              : isDefeat
              ? isInfinite || isVehicleLossDefeat
                ? vehicleDefeatDesc
                : `Superaste el ${hud.maxDestructionPercent}% de destrucción urbana permitida.`
              : hud.stageSubtitle}
          </p>
        </div>

        {/* Evaluation Banner: Campaign Stars OR Infinite Survival Summary */}
        {!isInfinite ? (
          <div className="lodge-divider mt-3 flex flex-col items-center gap-1 border-y py-2">
            <div
              className="flex items-center gap-2.5"
              data-testid="modal-stars"
              aria-label={`Evaluación: ${hud.stars} de 3 estrellas`}
            >
              {[1, 2, 3].map((n) => (
                <ModalStar key={n} filled={hud.stars >= n} size={28} />
              ))}
            </div>
            <span className="text-xs font-bold tracking-wide text-[#fef3c7]">
              {isGameOver ? starLabel : `Calificación actual: ${hud.stars} / 3 estrellas`}
            </span>
          </div>
        ) : (
          <div className="lodge-divider mt-3 flex items-center justify-around border-y py-2 text-center">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#d6c2a5]">
                Integridad
              </div>
              <div className="font-display tabular-nums text-base font-bold text-[#86efac]">
                {hud.vehicleHealth}%
              </div>
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#d6c2a5]">
                Atasco
              </div>
              <div className="font-display tabular-nums text-base font-bold text-[#7dd3fc]">
                {hud.stuckPercent}%
              </div>
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#d6c2a5]">
                {hud.gameMode === 'rescue' ? 'Rescates' : 'Bloques'}
              </div>
              <div className="font-display tabular-nums text-base font-bold text-[#fbbf24]">
                {hud.gameMode === 'rescue' ? hud.rescuesCompleted : hud.totalBlocksCleared}
              </div>
            </div>
          </div>
        )}

        {isGameOver ? (
          <div data-testid="results-breakdown" className="mt-3 space-y-2.5">
            {/* Compact 4-Column End-of-Level Metrics */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
              <div className="py-1">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#d6c2a5]">
                  Tiempo
                </div>
                <div
                  data-testid="result-time"
                  className="font-display tabular-nums text-base font-bold text-[#fef3c7]"
                >
                  {formatTime(hud.elapsedSeconds)}
                </div>
                <div className="text-[10px] text-[#b9a082]">{hud.lightPhaseLabel}</div>
              </div>

              {!isInfinite ? (
                <div className="py-1">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#d6c2a5]">
                    Destruidos
                  </div>
                  <div
                    data-testid="result-destroyed"
                    className={`font-display tabular-nums text-base font-bold ${
                      isDefeat ? 'text-[#f87171]' : 'text-[#fb923c]'
                    }`}
                  >
                    {hud.destroyedCount}/{hud.totalDestructible}
                  </div>
                  <div className="text-[10px] text-[#b9a082]">{hud.destructionPercent}% urbano</div>
                </div>
              ) : hud.gameMode === 'rescue' ? (
                <div className="py-1">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#d6c2a5]">
                    Rescates
                  </div>
                  <div
                    data-testid="result-rescues"
                    className="font-display tabular-nums text-base font-bold text-[#6ee7b7]"
                  >
                    {hud.rescuesCompleted}
                  </div>
                  <div className="text-[10px] text-[#b9a082]">{hud.distanceMeters} m ruta</div>
                </div>
              ) : (
                <div className="py-1">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#d6c2a5]">
                    Nieve
                  </div>
                  <div
                    data-testid="result-blocks"
                    className="font-display tabular-nums text-base font-bold text-[#7dd3fc]"
                  >
                    {hud.totalBlocksCleared}
                  </div>
                  <div className="text-[10px] text-[#b9a082]">bloques</div>
                </div>
              )}

              <div className="py-1">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#d6c2a5]">
                  Monedas
                </div>
                <div
                  data-testid="result-coins"
                  className="font-display tabular-nums text-base font-bold text-[#fbbf24]"
                >
                  {Math.round(hud.stageCoinsEarned)}
                </div>
                <div className="text-[10px] text-[#b9a082]">recolectadas</div>
              </div>

              {!isInfinite ? (
                <div className="py-1">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#d6c2a5]">
                    Nieve
                  </div>
                  <div
                    data-testid="result-snow"
                    className="font-display tabular-nums text-base font-bold text-[#7dd3fc]"
                  >
                    {Math.round(hud.clearedPercent)}%
                  </div>
                  <div className="text-[10px] text-[#bae6fd]">
                    Oculta {hud.hiddenClearedCount}/{hud.hiddenTotalCount}
                  </div>
                </div>
              ) : (
                <div className="py-1">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#d6c2a5]">
                    Causa Fin
                  </div>
                  <div
                    data-testid="result-defeat-cause"
                    className="font-display text-sm font-bold text-[#fca5a5]"
                  >
                    {hud.defeatReason === 'wrecked' ? 'Averiado' : 'Atascado'}
                  </div>
                  <div className="text-[10px] text-[#b9a082]">
                    {hud.defeatReason === 'wrecked' ? '0% integridad' : '100% nieve'}
                  </div>
                </div>
              )}
            </div>

            {/* Compact Upgrade Progress Strip */}
            <div data-testid="result-upgrades" className="lodge-divider border-t pt-2.5">
              <div className="mb-1.5 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-[#d6c2a5]">
                <span>Mejoras ({hud.vehicleName})</span>
                <span>{hud.difficultyLabel}</span>
              </div>
              <div className="grid grid-cols-2 gap-x-3 gap-y-1.5">
                {UPGRADE_DEFS.map((def) => {
                  const level = hud.upgrades[def.key];
                  return (
                    <div key={def.key} className="flex items-center justify-between gap-2">
                      <span className="truncate text-[11px] font-semibold text-[#f5e6cc]">
                        {def.name} · {level}/{def.maxLevel}
                      </span>
                      <div className="flex shrink-0 items-center gap-0.5">
                        {Array.from({ length: def.maxLevel }).map((_, i) => (
                          <span
                            key={i}
                            className="h-1.5 w-2 rounded-sm"
                            style={{
                              backgroundColor: i < level ? def.accentHex : '#4a3629',
                            }}
                          />
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Score Summary Row */}
            <div className="lodge-divider flex items-center justify-between border-t pt-2.5">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#d6c2a5]">
                  Puntos del Turno
                </div>
                <div className="font-display tabular-nums text-lg font-bold text-[#fffbeb]">
                  {Math.round(hud.score).toLocaleString()}
                </div>
              </div>
              <div className="text-right">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#d6c2a5]">
                  Mejor Récord
                </div>
                <div className="font-display tabular-nums text-lg font-bold text-[#fbbf24]">
                  {Math.round(hud.bestScore).toLocaleString()}
                </div>
              </div>
            </div>
          </div>
        ) : (
          /* Compact Paused Stat Strip */
          <div className="mt-3 grid grid-cols-3 gap-2 text-center">
            <div className="py-1">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#d6c2a5]">
                {isInfinite
                  ? hud.gameMode === 'rescue'
                    ? 'Distancia'
                    : 'Bloques'
                  : 'Nieve'}
              </div>
              <div className="font-display tabular-nums text-lg font-bold text-[#7dd3fc]">
                {isInfinite
                  ? hud.gameMode === 'rescue'
                    ? `${hud.distanceMeters}m`
                    : hud.totalBlocksCleared
                  : `${Math.round(hud.clearedPercent)}%`}
              </div>
            </div>

            <div className="py-1">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#d6c2a5]">
                {isInfinite ? 'Integridad' : 'Daño Urbano'}
              </div>
              <div className="font-display tabular-nums text-lg font-bold text-[#fb923c]">
                {isInfinite ? `${hud.vehicleHealth}%` : `${hud.destructionPercent}%`}
              </div>
            </div>

            <div className="py-1">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#d6c2a5]">
                Puntos
              </div>
              <div className="font-display tabular-nums text-lg font-bold text-[#fef3c7]">
                {Math.round(hud.score).toLocaleString()}
              </div>
            </div>
          </div>
        )}

        {/* Action Buttons */}
        <div className="mt-4 flex flex-col gap-2">
          {isVictory ? (
            <button
              type="button"
              data-start="true"
              onClick={(e) => {
                e.currentTarget.blur();
                onNextStage();
              }}
              className="btn-plow-primary font-display w-full cursor-pointer rounded-xl border-2 py-2.5 text-base font-bold transition-transform hover:-translate-y-0.5"
            >
              Siguiente Barrio
            </button>
          ) : isDefeat ? (
            <button
              type="button"
              data-start="true"
              onClick={(e) => {
                e.currentTarget.blur();
                onRestart();
              }}
              className="btn-plow-primary font-display w-full cursor-pointer rounded-xl border-2 py-2.5 text-base font-bold transition-transform hover:-translate-y-0.5"
            >
              Reintentar Turno
            </button>
          ) : (
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onResume();
              }}
              className="btn-plow-primary font-display w-full cursor-pointer rounded-xl border-2 py-2.5 text-base font-bold transition-transform hover:-translate-y-0.5"
            >
              Reanudar Turno
            </button>
          )}

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onRestart();
              }}
              className="btn-cedar cursor-pointer rounded-xl border py-2 text-xs sm:text-sm font-bold transition-transform hover:-translate-y-0.5"
            >
              {isInfinite ? 'Reiniciar Modo' : 'Reiniciar Barrio'}
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onReturnToTitle();
              }}
              className="cursor-pointer rounded-xl border border-[#8a6d53]/60 bg-[#231812]/90 py-2 text-xs sm:text-sm font-bold text-[#e7d8c1] hover:bg-[#34241b]"
            >
              Pantalla de Título
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
