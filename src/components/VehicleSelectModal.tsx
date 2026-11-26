import React from 'react';
import { VEHICLE_DEFS } from '../game/logic';
import type { VehicleId } from '../game/types';

interface VehicleSelectModalProps {
  open: boolean;
  selectedVehicle: VehicleId;
  onSelectVehicle: (id: VehicleId) => void;
  onPlayWithVehicle: (id: VehicleId) => void;
  onClose: () => void;
}

function TruckIllustration() {
  return (
    <svg viewBox="0 0 180 100" className="h-20 w-full" aria-hidden="true">
      <ellipse cx="90" cy="86" rx="58" ry="7" fill="#1c140f" fillOpacity="0.55" />
      <rect x="28" y="48" width="84" height="18" rx="4" fill="#3a2c24" />
      <rect x="30" y="30" width="44" height="22" rx="3" fill="#92400e" stroke="#78350f" strokeWidth="2" />
      <rect x="52" y="16" width="38" height="36" rx="5" fill="#d9483b" stroke="#991b1b" strokeWidth="2" />
      <rect x="50" y="12" width="42" height="7" rx="3" fill="#f8fafc" />
      <rect x="86" y="26" width="32" height="28" rx="4" fill="#d9483b" stroke="#991b1b" strokeWidth="2" />
      <rect x="74" y="20" width="14" height="14" rx="2" fill="#fde68a" />
      <rect x="64" y="5" width="12" height="7" rx="2" fill="#fbbf24" />
      <path d="M122 40 Q138 48 144 70 L116 70 L116 46 Z" fill="#f59e0b" stroke="#b45309" strokeWidth="2" />
      <circle cx="48" cy="70" r="12" fill="#1e293b" stroke="#0f172a" strokeWidth="2.5" />
      <circle cx="48" cy="70" r="5" fill="#cbd5e1" />
      <circle cx="96" cy="70" r="12" fill="#1e293b" stroke="#0f172a" strokeWidth="2.5" />
      <circle cx="96" cy="70" r="5" fill="#cbd5e1" />
    </svg>
  );
}

function UfoIllustration() {
  return (
    <svg viewBox="0 0 180 100" className="h-20 w-full" aria-hidden="true">
      <ellipse cx="86" cy="87" rx="52" ry="7" fill="#38bdf8" fillOpacity="0.32" />
      <ellipse cx="86" cy="87" rx="32" ry="4" fill="#7dd3fc" fillOpacity="0.55" />
      <ellipse cx="80" cy="40" rx="11" ry="8" fill="#7c3aed" />
      <circle cx="80" cy="26" r="11.5" fill="#4ade80" stroke="#16a34a" strokeWidth="1.5" />
      <ellipse cx="75.5" cy="26" rx="2.6" ry="3.6" fill="#0f172a" />
      <ellipse cx="84.5" cy="26" rx="2.6" ry="3.6" fill="#0f172a" />
      <line x1="74" y1="16" x2="70" y2="7" stroke="#4ade80" strokeWidth="2" strokeLinecap="round" />
      <circle cx="70" cy="6" r="3" fill="#bef264" />
      <line x1="86" y1="16" x2="90" y2="7" stroke="#4ade80" strokeWidth="2" strokeLinecap="round" />
      <circle cx="90" cy="6" r="3" fill="#bef264" />
      <path
        d="M52 42 A28 28 0 0 1 108 42 Z"
        fill="#cffafe"
        fillOpacity="0.34"
        stroke="#7dd3fc"
        strokeWidth="2"
      />
      <ellipse cx="80" cy="48" rx="46" ry="12" fill="#94a3b8" stroke="#475569" strokeWidth="2" />
      <ellipse cx="80" cy="53" rx="30" ry="7" fill="#334155" />
      <circle cx="48" cy="48" r="3.2" fill="#fbbf24" />
      <circle cx="64" cy="52" r="3.2" fill="#38bdf8" />
      <circle cx="80" cy="53" r="3.2" fill="#fbbf24" />
      <circle cx="96" cy="52" r="3.2" fill="#38bdf8" />
      <circle cx="112" cy="48" r="3.2" fill="#fbbf24" />
      <line x1="118" y1="50" x2="132" y2="58" stroke="#475569" strokeWidth="4" strokeLinecap="round" />
      <path d="M132 40 Q148 48 154 70 L128 70 L128 46 Z" fill="#f59e0b" stroke="#b45309" strokeWidth="2" />
    </svg>
  );
}

export const VehicleSelectModal: React.FC<VehicleSelectModalProps> = ({
  open,
  selectedVehicle,
  onSelectVehicle,
  onPlayWithVehicle,
  onClose,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#18100c]/58 p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Seleccionar Vehículo"
    >
      <div className="lodge-modal w-full max-w-xl max-h-[88vh] overflow-y-auto rounded-2xl border-2 p-4 sm:p-5 text-[#fff8eb]">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-[10px] font-extrabold uppercase tracking-widest text-[#fbbf24]">
              Garaje Polar
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-[#fffbeb]">
              Seleccionar Vehículo
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar selección de vehículo"
            className="btn-cedar flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border text-xs font-bold"
          >
            ✕
          </button>
        </div>

        <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
          {VEHICLE_DEFS.map((v) => {
            const isSelected = selectedVehicle === v.id;
            const isUfo = v.id === 'ufo';
            return (
              <button
                key={v.id}
                type="button"
                data-testid={`vehicle-card-${v.id}`}
                onClick={() => onSelectVehicle(v.id)}
                className={`flex cursor-pointer flex-col items-start justify-between rounded-xl border p-3.5 text-left transition-colors ${
                  isSelected
                    ? isUfo
                      ? 'border-[#7dd3fc] bg-[#1d3f54]/78 shadow-[0_6px_18px_rgba(56,189,248,0.18)]'
                      : 'border-[#fbbf24] bg-[#4b3526] shadow-[0_6px_18px_rgba(251,191,36,0.18)]'
                    : 'border-[#8a6d53]/45 bg-[#231812]/72 hover:border-[#e8b86d]/70'
                }`}
              >
                <div className="flex w-full items-center justify-between gap-2 text-[10px] font-extrabold uppercase tracking-wider">
                  <span className={isUfo ? 'text-[#7dd3fc]' : 'text-[#fde68a]'}>
                    {v.handlingBadge}
                  </span>
                  {isSelected && <span className="text-[#86efac]">✓ Equipado</span>}
                </div>

                <div className="my-2 w-full">
                  {isUfo ? <UfoIllustration /> : <TruckIllustration />}
                </div>

                <h3 className="font-display text-base sm:text-lg font-bold text-[#fffbeb]">
                  {v.name}
                </h3>
                <p className="mt-0.5 text-xs text-[#e7d8c1]">{v.tagline}</p>

                <ul className="mt-2 space-y-0.5 text-[11px] font-medium text-[#d6c2a5]">
                  {v.traits.map((trait) => (
                    <li key={trait} className="flex items-center gap-1.5">
                      <span className={isUfo ? 'text-[#7dd3fc]' : 'text-[#fbbf24]'}>·</span>
                      <span>{trait}</span>
                    </li>
                  ))}
                </ul>
              </button>
            );
          })}
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="btn-cedar cursor-pointer rounded-xl border px-4 py-2 text-xs sm:text-sm font-bold"
          >
            Listo
          </button>
          <button
            type="button"
            data-testid="play-selected-vehicle"
            onClick={() => onPlayWithVehicle(selectedVehicle)}
            className="btn-plow-primary font-display cursor-pointer rounded-xl border-2 px-5 py-2 text-sm sm:text-base font-bold transition-transform hover:-translate-y-0.5"
          >
            Jugar Ahora
          </button>
        </div>
      </div>
    </div>
  );
};
