import React, { useState } from 'react';
import type { DifficultyTier, StageBiome, StageSummaryItem } from '../game/types';

interface LevelSelectModalProps {
  open: boolean;
  stages: StageSummaryItem[];
  onPlayStage: (stageId: number) => void;
  onClose: () => void;
}

type CategoryFilter = 'todas' | DifficultyTier;

const DIFFICULTY_TEXT: Record<DifficultyTier, { label: string; color: string }> = {
  facil: { label: 'Fácil', color: 'text-[#86efac]' },
  medio: { label: 'Medio', color: 'text-[#fde68a]' },
  dificil: { label: 'Difícil', color: 'text-[#fca5a5]' },
};

const BIOME_TEXT: Record<StageBiome, { label: string; color: string }> = {
  alpine: { label: 'Alpino', color: 'text-[#bae6fd]' },
  highway: { label: 'Autopista', color: 'text-[#93c5fd]' },
  christmas: { label: 'Navidad', color: 'text-[#f87171]' },
  lunar: { label: 'Lunar', color: 'text-[#c4b5fd]' },
};

function SmallStar({ filled }: { filled: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0" aria-hidden="true">
      <path
        d="M12 2.4 L14.9 8.3 L21.4 9.2 L16.7 13.8 L17.8 20.3 L12 17.2 L6.2 20.3 L7.3 13.8 L2.6 9.2 L9.1 8.3 Z"
        fill={filled ? '#fbbf24' : '#231812'}
        stroke={filled ? '#fef3c7' : '#785c45'}
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export const LevelSelectModal: React.FC<LevelSelectModalProps> = ({
  open,
  stages,
  onPlayStage,
  onClose,
}) => {
  const [filter, setFilter] = useState<CategoryFilter>('todas');
  const [selectedId, setSelectedId] = useState<number>(stages[0]?.id ?? 0);

  if (!open) return null;

  const filteredStages =
    filter === 'todas' ? stages : stages.filter((s) => s.difficulty === filter);

  const activeStage =
    filteredStages.find((s) => s.id === selectedId) ??
    filteredStages[0] ??
    stages[0];

  const tierInfo = activeStage ? DIFFICULTY_TEXT[activeStage.difficulty] : DIFFICULTY_TEXT.facil;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#18100c]/58 p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Seleccionar Nivel"
    >
      <div className="lodge-modal w-full max-w-xl max-h-[88vh] overflow-y-auto rounded-2xl border-2 p-4 sm:p-5 text-[#fff8eb]">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-[10px] font-extrabold uppercase tracking-widest text-[#fbbf24]">
              Mapa de Barrios
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-[#fffbeb]">
              Seleccionar Nivel
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar selección de niveles"
            className="btn-cedar flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border text-xs font-bold"
          >
            ✕
          </button>
        </div>

        {/* Difficulty Category Tabs */}
        <div
          className="mt-3 flex flex-wrap items-center gap-1.5"
          role="tablist"
          aria-label="Categorías de dificultad"
        >
          {(
            [
              { id: 'todas', label: 'Todos' },
              { id: 'facil', label: 'Fácil' },
              { id: 'medio', label: 'Medio' },
              { id: 'dificil', label: 'Difícil' },
            ] as Array<{ id: CategoryFilter; label: string }>
          ).map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`filter-${tab.id}`}
                onClick={() => {
                  setFilter(tab.id);
                  const nextList =
                    tab.id === 'todas'
                      ? stages
                      : stages.filter((s) => s.difficulty === tab.id);
                  if (nextList.length > 0 && !nextList.some((s) => s.id === selectedId)) {
                    setSelectedId(nextList[0].id);
                  }
                }}
                className={`cursor-pointer rounded-lg border px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-wider transition-colors ${
                  active
                    ? 'border-[#fde68a] bg-[#e09f3e] text-[#1c140f]'
                    : 'border-[#8a6d53]/60 bg-[#231812]/80 text-[#e7d8c1] hover:border-[#e8b86d]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Stage List Cards */}
        <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-2">
          {filteredStages.map((stage) => {
            const isSelected = activeStage?.id === stage.id;
            const dInfo = DIFFICULTY_TEXT[stage.difficulty];
            const bInfo = BIOME_TEXT[stage.biome] ?? BIOME_TEXT.alpine;
            return (
              <button
                key={stage.id}
                type="button"
                data-testid={`level-card-${stage.id}`}
                onClick={() => setSelectedId(stage.id)}
                className={`flex cursor-pointer flex-col items-start justify-between rounded-xl border p-2.5 text-left transition-colors ${
                  isSelected
                    ? 'border-[#fbbf24] bg-[#4b3526] shadow-[0_4px_14px_rgba(251,191,36,0.16)]'
                    : 'border-[#8a6d53]/45 bg-[#231812]/70 hover:border-[#e8b86d]/70'
                }`}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span className={`text-[10px] font-extrabold uppercase tracking-wider ${dInfo.color}`}>
                    {dInfo.label} · <span className={bInfo.color}>{bInfo.label}</span>
                  </span>
                  <div className="flex items-center gap-0.5" aria-label={`${stage.bestStars} estrellas`}>
                    {[1, 2, 3].map((n) => (
                      <SmallStar key={n} filled={stage.bestStars >= n} />
                    ))}
                  </div>
                </div>
                <div className="mt-1.5 font-display text-sm sm:text-base font-bold text-[#fffbeb]">
                  {stage.name}
                </div>
                <div className="mt-0.5 flex w-full items-baseline justify-between text-[11px] text-[#d6c2a5]">
                  <span>Récord</span>
                  <span className="font-display tabular-nums font-bold text-[#fbbf24]">
                    {stage.bestScore.toLocaleString()} pts
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Selected Stage Details + Play Action */}
        {activeStage && (
          <div className="lodge-divider mt-3 border-t pt-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-baseline gap-2">
                  <h3 className="font-display text-lg font-bold text-[#fffbeb]">
                    {activeStage.name}
                  </h3>
                  <span className={`text-[11px] font-bold ${tierInfo.color}`}>
                    · {tierInfo.label}
                  </span>
                  <span className={`text-[11px] font-bold ${(BIOME_TEXT[activeStage.biome] ?? BIOME_TEXT.alpine).color}`}>
                    · Bioma {(BIOME_TEXT[activeStage.biome] ?? BIOME_TEXT.alpine).label}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-[#e7d8c1]">{activeStage.subtitle}</p>
              </div>
              <div className="text-right">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#d6c2a5]">
                  Score Máximo
                </div>
                <div
                  data-testid="selected-level-score"
                  className="font-display tabular-nums text-xl font-bold text-[#fbbf24]"
                >
                  {activeStage.bestScore.toLocaleString()}
                </div>
              </div>
            </div>

            <div className="lodge-divider mt-2.5 grid grid-cols-3 gap-2 border-y py-2 text-center">
              <div>
                <div className="text-[10px] font-bold uppercase text-[#d6c2a5]">Meta Nieve</div>
                <div className="font-display tabular-nums text-sm font-bold text-[#7dd3fc]">
                  {activeStage.targetPercent}%
                </div>
              </div>
              <div>
                <div className="text-[10px] font-bold uppercase text-[#d6c2a5]">Nieve Oculta</div>
                <div className="font-display tabular-nums text-sm font-bold text-[#bae6fd]">
                  {activeStage.hiddenSnowCount} bloques
                </div>
              </div>
              <div>
                <div className="text-[10px] font-bold uppercase text-[#d6c2a5]">Anochecer</div>
                <div className="font-display tabular-nums text-sm font-bold text-[#fdba74]">
                  {activeStage.daylightDuration}s
                </div>
              </div>
            </div>

            <div className="mt-3 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="btn-cedar cursor-pointer rounded-xl border px-4 py-2 text-xs sm:text-sm font-bold"
              >
                Volver
              </button>
              <button
                type="button"
                data-testid="play-selected-level"
                onClick={() => onPlayStage(activeStage.id)}
                className="btn-plow-primary font-display cursor-pointer rounded-xl border-2 px-5 py-2 text-sm sm:text-base font-bold transition-transform hover:-translate-y-0.5"
              >
                Jugar Nivel
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
