import React, { useEffect, useState } from 'react';
import type { UpgradeKey } from '../game/types';

interface HowToPlayModalProps {
  open: boolean;
  isMobileLayout: boolean;
  onClose: () => void;
}

type PlatformTab = 'desktop' | 'mobile';

function GuideUpgradeIcon({ kind }: { kind: UpgradeKey }) {
  if (kind === 'blade') {
    return (
      <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" aria-hidden="true">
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
      <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" aria-hidden="true">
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
      <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" aria-hidden="true">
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
    <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" aria-hidden="true">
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

const UPGRADE_GUIDE_ITEMS: Array<{
  key: UpgradeKey;
  hotkey: string;
  name: string;
  desc: string;
  accentClass: string;
}> = [
  {
    key: 'blade',
    hotkey: '1',
    name: 'Pala Ancha',
    desc: 'Amplía la pala frontal y añade alas laterales para despejar carriles enteros en menos pasadas.',
    accentClass: 'text-[#fbbf24]',
  },
  {
    key: 'engine',
    hotkey: '2',
    name: 'Motor Turbo',
    desc: 'Aumenta la velocidad máxima, el giro, la aceleración y el empuje del Turbo.',
    accentClass: 'text-[#fca5a5]',
  },
  {
    key: 'heater',
    hotkey: '3',
    name: 'Borde Térmico',
    desc: 'Derrite nieve cercana, atraviesa bancos profundos y reduce la velocidad con que te atascas.',
    accentClass: 'text-[#fdba74]',
  },
  {
    key: 'thermos',
    hotkey: '4',
    name: 'Termo Cacao',
    desc: 'Alarga tu racha (hasta x8) y multiplica las monedas recibidas al limpiar o rescatar.',
    accentClass: 'text-[#7dd3fc]',
  },
];

export const HowToPlayModal: React.FC<HowToPlayModalProps> = ({
  open,
  isMobileLayout,
  onClose,
}) => {
  const [overrideTab, setOverrideTab] = useState<PlatformTab | null>(null);

  useEffect(() => {
    if (!open) {
      setOverrideTab(null);
    }
  }, [open, isMobileLayout]);

  if (!open) return null;

  const tab: PlatformTab = overrideTab ?? (isMobileLayout ? 'mobile' : 'desktop');

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#18100c]/60 p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Cómo Jugar"
      data-testid="how-to-play-modal"
    >
      <div className="lodge-modal w-full max-w-2xl max-h-[88vh] overflow-y-auto rounded-2xl border-2 p-4 sm:p-5 text-[#fff8eb]">
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-[10px] font-extrabold uppercase tracking-widest text-[#fbbf24]">
              Manual del Conductor
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-[#fffbeb]">
              Cómo Jugar
            </h2>
          </div>
          <button
            type="button"
            data-testid="close-how-to-play"
            onClick={onClose}
            aria-label="Cerrar manual de juego"
            className="btn-cedar flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border text-xs font-bold"
          >
            ✕
          </button>
        </div>

        {/* Platform Switcher Tabs */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5" role="tablist" aria-label="Controles según dispositivo">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'desktop'}
              data-testid="guide-tab-desktop"
              onClick={() => setOverrideTab('desktop')}
              className={`cursor-pointer rounded-lg border px-3 py-1 text-xs font-extrabold ${
                tab === 'desktop'
                  ? 'border-[#fde68a] bg-[#e09f3e] text-[#1c140f]'
                  : 'border-[#8a6d53]/60 bg-[#231812]/80 text-[#e7d8c1] hover:border-[#e8b86d]'
              }`}
            >
              PC · Teclado
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'mobile'}
              data-testid="guide-tab-mobile"
              onClick={() => setOverrideTab('mobile')}
              className={`cursor-pointer rounded-lg border px-3 py-1 text-xs font-extrabold ${
                tab === 'mobile'
                  ? 'border-[#7dd3fc] bg-[#38bdf8] text-[#1c140f]'
                  : 'border-[#8a6d53]/60 bg-[#231812]/80 text-[#e7d8c1] hover:border-[#7dd3fc]'
              }`}
            >
              Celular · Táctil
            </button>
          </div>

          <span className="text-[11px] font-semibold text-[#d6c2a5]">
            {isMobileLayout ? 'Detectado: Pantalla móvil' : 'Detectado: Pantalla PC'}
          </span>
        </div>

        {/* Controls Section */}
        <div className="mt-2.5 rounded-xl border border-[#8a6d53]/50 bg-[#231812]/85 p-3">
          {tab === 'desktop' ? (
            <div data-testid="guide-controls-desktop" className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 border-b border-[#fff5e0]/10 pb-1">
                  <span className="font-semibold text-[#e7d8c1]">Conducir</span>
                  <span className="font-display font-bold text-[#fde68a]">W A S D / Flechas</span>
                </div>
                <div className="flex items-center justify-between gap-2 border-b border-[#fff5e0]/10 pb-1">
                  <span className="font-semibold text-[#e7d8c1]">Turbo (rompe atascos)</span>
                  <span className="font-display font-bold text-[#fca5a5]">Espacio / Shift</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#e7d8c1]">Bocina · Rayo OVNI</span>
                  <span className="font-display font-bold text-[#7dd3fc]">E · F</span>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 border-b border-[#fff5e0]/10 pb-1">
                  <span className="font-semibold text-[#e7d8c1]">Cámara y Zoom</span>
                  <span className="font-display font-bold text-[#bae6fd]">Arrastrar · Q / C / V</span>
                </div>
                <div className="flex items-center justify-between gap-2 border-b border-[#fff5e0]/10 pb-1">
                  <span className="font-semibold text-[#e7d8c1]">Mejoras · Radar</span>
                  <span className="font-display font-bold text-[#fbbf24]">H / 1–4 · Tab</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#e7d8c1]">Audio / Reiniciar / Pausa</span>
                  <span className="font-display font-bold text-[#e7d8c1]">M · R · Esc</span>
                </div>
              </div>
            </div>
          ) : (
            <div data-testid="guide-controls-mobile" className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <div className="rounded-lg border border-[#e8b86d]/35 bg-[#2e2017]/80 p-2.5">
                <div className="font-display text-sm font-bold text-[#7dd3fc]">
                  Timón + Pedales
                </div>
                <p className="mt-1 leading-relaxed text-[#e7d8c1]">
                  Gira el <strong className="text-[#fffbeb]">Timón</strong> hasta 180° por lado para maniobrar. Mantén <strong className="text-[#86efac]">GAS</strong> para avanzar, <strong className="text-[#fca5a5]">FRENO</strong> para frenar o dar reversa, <strong className="text-[#fde047]">TURBO</strong> para acelerar y <strong className="text-[#7dd3fc]">RAYO</strong> con el OVNI.
                </p>
              </div>

              <div className="rounded-lg border border-[#e8b86d]/35 bg-[#2e2017]/80 p-2.5">
                <div className="font-display text-sm font-bold text-[#fca5a5]">
                  Joystick + Radar
                </div>
                <p className="mt-1 leading-relaxed text-[#e7d8c1]">
                  Arrastra el <strong className="text-[#fffbeb]">Joystick</strong> para conducir con una mano y pulsa <strong className="text-[#fde047]">TURBO</strong> a la derecha. Usa el icono de <strong className="text-[#7dd3fc]">Radar</strong> arriba para localizar nieve oculta y placas de hielo negro.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Upgrades Section */}
        <div className="mt-3">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="font-display text-sm sm:text-base font-bold text-[#fbbf24]">
              Potenciadores (Taller con Monedas)
            </h3>
            <span className="text-[11px] font-semibold text-[#d6c2a5]">
              Gana monedas limpiando nieve y rescates
            </span>
          </div>

          <div className="mt-1.5 grid grid-cols-1 sm:grid-cols-2 gap-2">
            {UPGRADE_GUIDE_ITEMS.map((item) => (
              <div
                key={item.key}
                className="flex items-start gap-2.5 rounded-xl border border-[#8a6d53]/45 bg-[#231812]/75 p-2.5"
              >
                <div className="mt-0.5 rounded-lg border border-[#8a6d53]/40 bg-[#322219] p-1.5">
                  <GuideUpgradeIcon kind={item.key} />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className={`font-display text-xs sm:text-sm font-bold ${item.accentClass}`}>
                      {item.name}
                    </span>
                    <span className="text-[10px] font-bold text-[#d6c2a5]">[{item.hotkey}]</span>
                  </div>
                  <p className="mt-0.5 text-[11px] leading-snug text-[#e7d8c1]">{item.desc}</p>
                </div>
              </div>
            ))}
          </div>

          <p className="mt-2 text-[11px] leading-snug text-[#bae6fd]">
            <strong className="text-[#fffbeb]">Peligros y Vehículos:</strong> Los bloques oscuros de <strong className="text-[#93c5fd]">Hielo Negro</strong> cuestan varias pasadas, raspan el vehículo y reducen el agarre (el <em>Tractor Oruga</em> es inmune). Si das <strong className="text-[#fde047]">reversa sobre nieve</strong> te atoras y, si sigues atascado, el vehículo <strong className="text-[#fca5a5]">perderá vida hasta destruirse</strong> (la <em>Motonieve</em> patina sobre la nieve y le cuesta salir; el <em>OVNI</em> flota inmune).
          </p>
        </div>

        {/* Destructible Cabins & Star Rating Note */}
        <div className="lodge-divider mt-3 border-t pt-2.5">
          <h3 className="font-display text-sm font-bold text-[#fca5a5]">
            Cabañas con Vida, Daño Urbano y Estrellas
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-[#e7d8c1]">
            Las casas y cabañas tienen resistencia propia: si chocas contra ellas repetidamente, se irán dañando hasta <strong className="text-[#fffbeb]">colapsar y destruirse</strong> igual que faroles, pinos o muñecos. Cada destrucción resta puntos, corta tu racha y baja tus <strong className="text-[#fbbf24]">estrellas (0–3★)</strong>; si superas el <strong className="text-[#fca5a5]">30% de daño urbano</strong> en Campaña pierdes el turno.
          </p>
        </div>

        <div className="mt-3 flex justify-end">
          <button
            type="button"
            data-testid="confirm-how-to-play"
            onClick={onClose}
            className="btn-plow-primary font-display cursor-pointer rounded-xl border-2 px-5 py-2 text-sm font-bold transition-transform hover:-translate-y-0.5"
          >
            Entendido
          </button>
        </div>
      </div>
    </div>
  );
};
