import React, { useEffect, useRef, useState } from 'react';
import { computeJoystickAxes, computeSteeringWheelInput } from '../game/logic';

export type MobileControlMode = 'joystick' | 'wheel';

interface MobileControlsProps {
  mode: MobileControlMode;
  isLandscape: boolean;
  isBoosting: boolean;
  boostCharge: number;
  hasUfoBeam?: boolean;
  ufoBeamCharge?: number;
  centerSlot?: React.ReactNode;
  onAnalogControl: (throttle: number, steerInput: number) => void;
  onBoostChange: (isDown: boolean) => void;
  onUfoBeam?: () => void;
}

export const MobileControls: React.FC<MobileControlsProps> = ({
  mode,
  isLandscape,
  isBoosting,
  boostCharge,
  hasUfoBeam = false,
  ufoBeamCharge = 1,
  centerSlot,
  onAnalogControl,
  onBoostChange,
  onUfoBeam,
}) => {
  // Keep latest callbacks in refs so HUD re-renders never reset active touches
  const onAnalogRef = useRef(onAnalogControl);
  onAnalogRef.current = onAnalogControl;
  const onBoostRef = useRef(onBoostChange);
  onBoostRef.current = onBoostChange;

  // Joystick state
  const padRef = useRef<HTMLDivElement | null>(null);
  const joyPointerId = useRef<number | null>(null);
  const [knobOffset, setKnobOffset] = useState({ x: 0, y: 0 });
  const [joyActive, setJoyActive] = useState(false);

  // Steering Wheel + Pedals state
  const wheelPointerId = useRef<number | null>(null);
  const wheelStartX = useRef(0);
  const [wheelDegrees, setWheelDegrees] = useState(0);
  const [wheelActive, setWheelActive] = useState(false);
  const wheelSteerRef = useRef(0);

  const gasPointerId = useRef<number | null>(null);
  const brakePointerId = useRef<number | null>(null);
  const boostPointerId = useRef<number | null>(null);
  const [gasHeld, setGasHeld] = useState(false);
  const [brakeHeld, setBrakeHeld] = useState(false);
  const gasHeldRef = useRef(false);
  const brakeHeldRef = useRef(false);

  const padSizePx = isLandscape ? 98 : 112;
  const maxJoyRadius = isLandscape ? 30 : 35;
  const maxWheelDrag = isLandscape ? 46 : 54;
  const maxJoyRadiusRef = useRef(maxJoyRadius);
  maxJoyRadiusRef.current = maxJoyRadius;
  const maxWheelDragRef = useRef(maxWheelDrag);
  maxWheelDragRef.current = maxWheelDrag;

  const emitWheelAndPedals = () => {
    const throttle = (gasHeldRef.current ? 1 : 0) - (brakeHeldRef.current ? 1 : 0);
    onAnalogRef.current(throttle, wheelSteerRef.current);
  };

  // Reset analog state ONLY when switching control modes or unmounting
  useEffect(() => {
    joyPointerId.current = null;
    wheelPointerId.current = null;
    gasPointerId.current = null;
    brakePointerId.current = null;
    boostPointerId.current = null;
    wheelSteerRef.current = 0;
    gasHeldRef.current = false;
    brakeHeldRef.current = false;
    setKnobOffset({ x: 0, y: 0 });
    setJoyActive(false);
    setWheelDegrees(0);
    setWheelActive(false);
    setGasHeld(false);
    setBrakeHeld(false);
    onAnalogRef.current(0, 0);
    onBoostRef.current(false);
  }, [mode]);

  useEffect(() => {
    return () => {
      onAnalogRef.current(0, 0);
      onBoostRef.current(false);
    };
  }, []);

  // Global window pointer tracking guarantees multi-touch holds never drop even if pointer leaves control bounds
  useEffect(() => {
    const updateJoy = (clientX: number, clientY: number) => {
      const el = padRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const res = computeJoystickAxes(clientX - cx, clientY - cy, maxJoyRadiusRef.current);
      setKnobOffset({ x: res.clampedX, y: res.clampedY });
      onAnalogRef.current(res.throttle, res.steerInput);
    };

    const onWindowPointerMove = (e: PointerEvent) => {
      if (joyPointerId.current === e.pointerId) {
        updateJoy(e.clientX, e.clientY);
      } else if (wheelPointerId.current === e.pointerId) {
        const res = computeSteeringWheelInput(
          e.clientX - wheelStartX.current,
          maxWheelDragRef.current,
        );
        wheelSteerRef.current = res.steerInput;
        setWheelDegrees(res.wheelDegrees);
        emitWheelAndPedals();
      }
    };

    const onWindowPointerEnd = (e: PointerEvent) => {
      if (joyPointerId.current === e.pointerId) {
        joyPointerId.current = null;
        setJoyActive(false);
        setKnobOffset({ x: 0, y: 0 });
        onAnalogRef.current(0, 0);
      }
      if (wheelPointerId.current === e.pointerId) {
        wheelPointerId.current = null;
        wheelSteerRef.current = 0;
        setWheelActive(false);
        setWheelDegrees(0);
        emitWheelAndPedals();
      }
      if (gasPointerId.current === e.pointerId) {
        gasPointerId.current = null;
        gasHeldRef.current = false;
        setGasHeld(false);
        emitWheelAndPedals();
      }
      if (brakePointerId.current === e.pointerId) {
        brakePointerId.current = null;
        brakeHeldRef.current = false;
        setBrakeHeld(false);
        emitWheelAndPedals();
      }
      if (boostPointerId.current === e.pointerId) {
        boostPointerId.current = null;
        onBoostRef.current(false);
      }
    };

    window.addEventListener('pointermove', onWindowPointerMove, { passive: true });
    window.addEventListener('pointerup', onWindowPointerEnd);
    window.addEventListener('pointercancel', onWindowPointerEnd);
    return () => {
      window.removeEventListener('pointermove', onWindowPointerMove);
      window.removeEventListener('pointerup', onWindowPointerEnd);
      window.removeEventListener('pointercancel', onWindowPointerEnd);
    };
  }, []);

  // Joystick handlers
  const updateJoystickFromEvent = (clientX: number, clientY: number) => {
    const el = padRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const res = computeJoystickAxes(clientX - cx, clientY - cy, maxJoyRadius);
    setKnobOffset({ x: res.clampedX, y: res.clampedY });
    onAnalogRef.current(res.throttle, res.steerInput);
  };

  const handleJoyPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerId.current !== null) return;
    e.preventDefault();
    e.stopPropagation();
    joyPointerId.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture unavailable
    }
    setJoyActive(true);
    updateJoystickFromEvent(e.clientX, e.clientY);
  };

  const handleJoyPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerId.current !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    updateJoystickFromEvent(e.clientX, e.clientY);
  };

  const handleJoyPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerId.current !== e.pointerId) return;
    e.stopPropagation();
    joyPointerId.current = null;
    setJoyActive(false);
    setKnobOffset({ x: 0, y: 0 });
    onAnalogRef.current(0, 0);
  };

  // Steering Wheel handlers
  const handleWheelPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (wheelPointerId.current !== null) return;
    e.preventDefault();
    e.stopPropagation();
    wheelPointerId.current = e.pointerId;
    wheelStartX.current = e.clientX;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    setWheelActive(true);
  };

  const handleWheelPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (wheelPointerId.current !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    const res = computeSteeringWheelInput(e.clientX - wheelStartX.current, maxWheelDrag);
    wheelSteerRef.current = res.steerInput;
    setWheelDegrees(res.wheelDegrees);
    emitWheelAndPedals();
  };

  const handleWheelPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (wheelPointerId.current !== e.pointerId) return;
    e.stopPropagation();
    wheelPointerId.current = null;
    wheelSteerRef.current = 0;
    setWheelActive(false);
    setWheelDegrees(0);
    emitWheelAndPedals();
  };

  // Pedal handlers
  const handleGasDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    gasPointerId.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    gasHeldRef.current = true;
    setGasHeld(true);
    emitWheelAndPedals();
  };

  const handleGasUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (gasPointerId.current !== e.pointerId && gasPointerId.current !== null) return;
    e.stopPropagation();
    gasPointerId.current = null;
    gasHeldRef.current = false;
    setGasHeld(false);
    emitWheelAndPedals();
  };

  const handleBrakeDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    brakePointerId.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    brakeHeldRef.current = true;
    setBrakeHeld(true);
    emitWheelAndPedals();
  };

  const handleBrakeUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (brakePointerId.current !== e.pointerId && brakePointerId.current !== null) return;
    e.stopPropagation();
    brakePointerId.current = null;
    brakeHeldRef.current = false;
    setBrakeHeld(false);
    emitWheelAndPedals();
  };

  const handleBoostDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    boostPointerId.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    onBoostRef.current(true);
  };

  const handleBoostUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (boostPointerId.current !== e.pointerId && boostPointerId.current !== null) return;
    e.stopPropagation();
    boostPointerId.current = null;
    onBoostRef.current(false);
  };

  const preventMenu = (e: React.SyntheticEvent) => e.preventDefault();

  return (
    <div
      onContextMenu={preventMenu}
      className="pointer-events-none flex w-full items-end justify-between gap-2 px-0.5 pb-0.5"
    >
      {/* LEFT CONTROL: Compact Cedar-Rimmed Analog Joystick OR Snowplow Wood Steering Wheel */}
      <div className="pointer-events-auto shrink-0">
        {mode === 'joystick' ? (
          <div
            ref={padRef}
            data-testid="mobile-joystick"
            role="application"
            aria-label="Joystick analógico de conducción"
            onPointerDown={handleJoyPointerDown}
            onPointerMove={handleJoyPointerMove}
            onPointerUp={handleJoyPointerEnd}
            onPointerCancel={handleJoyPointerEnd}
            style={{ width: padSizePx, height: padSizePx }}
            className={`relative flex touch-none select-none items-center justify-center rounded-full border-2 shadow-[0_6px_18px_rgba(24,16,12,0.42)] transition-colors ${
              joyActive
                ? 'border-[#fbbf24] bg-[#2a1d15]/78'
                : 'border-[#d99b43]/70 bg-[#2c1f18]/68'
            }`}
          >
            <span className="pointer-events-none absolute top-1.5 text-[8px] font-bold text-[#e7d8c1]/85">
              ▲
            </span>
            <span className="pointer-events-none absolute bottom-1.5 text-[8px] font-bold text-[#e7d8c1]/85">
              ▼
            </span>
            <span className="pointer-events-none absolute left-1.5 text-[8px] font-bold text-[#e7d8c1]/85">
              ◀
            </span>
            <span className="pointer-events-none absolute right-1.5 text-[8px] font-bold text-[#e7d8c1]/85">
              ▶
            </span>
            <div className="pointer-events-none h-10 w-10 rounded-full border border-dashed border-[#e8b86d]/40" />

            {/* Snowplow Gear-Shifter Knob */}
            <div
              data-testid="mobile-joystick-knob"
              style={{
                transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)`,
              }}
              className={`pointer-events-none absolute flex h-11 w-11 items-center justify-center rounded-full border-2 shadow-lg transition-shadow ${
                joyActive
                  ? 'border-[#fffbeb] bg-[#e09f3e] shadow-[0_0_14px_rgba(251,191,36,0.55)]'
                  : 'border-[#fde68a]/85 bg-[#c83e31]'
              }`}
            >
              <div className="h-3.5 w-3.5 rounded-full border border-[#fffbeb]/65 bg-[#fffbeb]/25" />
            </div>
          </div>
        ) : (
          <div
            data-testid="mobile-steering-wheel"
            role="slider"
            aria-label="Timón de dirección"
            aria-valuemin={-100}
            aria-valuemax={100}
            aria-valuenow={Math.round(-wheelSteerRef.current * 100)}
            onPointerDown={handleWheelPointerDown}
            onPointerMove={handleWheelPointerMove}
            onPointerUp={handleWheelPointerEnd}
            onPointerCancel={handleWheelPointerEnd}
            style={{ width: padSizePx, height: padSizePx }}
            className={`relative flex touch-none select-none items-center justify-center rounded-full border-2 shadow-[0_6px_18px_rgba(24,16,12,0.42)] ${
              wheelActive
                ? 'border-[#93c5fd] bg-[#1e2c36]/78'
                : 'border-[#d99b43]/70 bg-[#2c1f18]/68'
            }`}
          >
            <svg
              viewBox="0 0 120 120"
              style={{ transform: `rotate(${wheelDegrees}deg)` }}
              className="pointer-events-none h-[88%] w-[88%] transition-transform duration-75 ease-out"
              aria-hidden="true"
            >
              {/* Timber & Iron Snowplow Steering Wheel */}
              <circle
                cx="60"
                cy="60"
                r="48"
                fill="none"
                stroke="#3a2314"
                strokeWidth="15"
              />
              <circle
                cx="60"
                cy="60"
                r="48"
                fill="none"
                stroke="#8b5a2b"
                strokeWidth="9.5"
              />
              {/* Top 12-o'clock Brass Center Band */}
              <path
                d="M52 12 A48 48 0 0 1 68 12"
                fill="none"
                stroke="#fbbf24"
                strokeWidth="10.5"
                strokeLinecap="round"
              />
              {/* Brushed Steel Spokes */}
              <line x1="19" y1="60" x2="101" y2="60" stroke="#cbd5e1" strokeWidth="8.5" strokeLinecap="round" />
              <line x1="60" y1="60" x2="60" y2="103" stroke="#cbd5e1" strokeWidth="9" strokeLinecap="round" />
              {/* Center Brass Cab Hub */}
              <circle cx="60" cy="60" r="15" fill="#2c1f18" stroke="#e8b86d" strokeWidth="2.5" />
              <circle cx="60" cy="60" r="5.5" fill="#c83e31" />
            </svg>
            <span className="pointer-events-none absolute -bottom-1 rounded border border-[#e8b86d]/55 bg-[#2c1f18]/92 px-1.5 text-[8px] font-bold uppercase tracking-wider text-[#fef3c7]">
              TIMÓN
            </span>
          </div>
        )}
      </div>

      {/* OPTIONAL CENTER SLOT (used in Landscape to anchor mode switcher & upgrade dock compactly) */}
      {centerSlot && (
        <div className="pointer-events-auto flex flex-col items-center justify-end min-w-0">
          {centerSlot}
        </div>
      )}

      {/* RIGHT CONTROL: Optional UFO Beam + Turbo (Joystick mode) OR Brake + Gas Pedals + Turbo (Wheel mode) */}
      <div className="pointer-events-auto shrink-0 flex flex-col items-end gap-1.5">
        {hasUfoBeam && onUfoBeam && (
          <button
            type="button"
            tabIndex={-1}
            data-testid="mobile-ufo-beam-btn"
            aria-label="Rayo Abductor OVNI"
            disabled={ufoBeamCharge < 0.99}
            onPointerDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onUfoBeam();
            }}
            className={`font-display flex touch-none select-none items-center gap-1.5 rounded-full border-2 px-3 py-1 text-[10px] font-bold tracking-wider shadow-md transition-transform ${
              ufoBeamCharge >= 0.99
                ? 'cursor-pointer border-[#bae6fd] bg-[#0284c7]/95 text-[#fffbeb] active:scale-95'
                : 'cursor-not-allowed border-[#64748b]/50 bg-[#1e293b]/80 text-[#94a3b8]'
            }`}
          >
            <span>RAYO</span>
            <span className="tabular-nums text-[9px] text-[#e0f2fe]">
              {Math.round(ufoBeamCharge * 100)}%
            </span>
          </button>
        )}
        {mode === 'joystick' ? (
          <button
            type="button"
            tabIndex={-1}
            data-testid="mobile-boost-btn"
            aria-label="Turbo"
            onPointerDown={handleBoostDown}
            onPointerUp={handleBoostUp}
            onPointerCancel={handleBoostUp}
            className={`font-display flex touch-none select-none flex-col items-center justify-center rounded-full border-2 shadow-[0_6px_16px_rgba(24,16,12,0.42)] transition-transform ${
              isLandscape ? 'h-[74px] w-[74px]' : 'h-[86px] w-[86px]'
            } ${
              isBoosting
                ? 'scale-95 border-[#fffbeb] bg-[#ef4444] text-[#fffbeb]'
                : 'border-[#fde68a]/90 bg-[#c83e31]/90 text-[#fffbeb]'
            }`}
          >
            <span className="text-xs font-bold tracking-wider">TURBO</span>
            <div className="mt-1 h-1.5 w-11 overflow-hidden rounded-full bg-[#2c1f18]/80">
              <div
                className="h-full rounded-full bg-[#fde047]"
                style={{ width: `${Math.round(boostCharge * 100)}%` }}
              />
            </div>
          </button>
        ) : (
          <div className="flex flex-col items-end gap-1">
            <button
              type="button"
              tabIndex={-1}
              data-testid="mobile-boost-btn"
              aria-label="Turbo"
              onPointerDown={handleBoostDown}
              onPointerUp={handleBoostUp}
              onPointerCancel={handleBoostUp}
              className={`font-display flex touch-none select-none items-center gap-1.5 rounded-lg border-2 px-2.5 py-1 text-[11px] font-bold tracking-wide shadow-md ${
                isBoosting
                  ? 'scale-95 border-[#fffbeb] bg-[#ef4444] text-[#fffbeb]'
                  : 'border-[#fde68a]/90 bg-[#c83e31]/92 text-[#fffbeb]'
              }`}
            >
              <span>TURBO</span>
              <span className="tabular-nums text-[10px] text-[#fde68a]">
                {Math.round(boostCharge * 100)}%
              </span>
            </button>

            <div className="flex items-end gap-1.5">
              {/* Brake / Reverse Pedal */}
              <button
                type="button"
                tabIndex={-1}
                data-testid="mobile-pedal-brake"
                aria-label="Freno y Reversa"
                onPointerDown={handleBrakeDown}
                onPointerUp={handleBrakeUp}
                onPointerCancel={handleBrakeUp}
                className={`flex touch-none select-none flex-col items-center justify-between rounded-xl border-2 px-1.5 py-1.5 shadow-[0_5px_14px_rgba(20,14,10,0.42)] transition-transform ${
                  isLandscape ? 'h-14 w-12' : 'h-16 w-14'
                } ${
                  brakeHeld
                    ? 'translate-y-1 border-[#fca5a5] bg-[#991b1b] text-[#fffbeb]'
                    : 'border-[#a89078]/80 bg-[#2c1f18]/82 text-[#fef3c7]'
                }`}
              >
                <div className="flex w-full flex-col gap-1 px-1">
                  <span className="h-0.5 w-full rounded bg-[#a89078]/70" />
                  <span className="h-0.5 w-full rounded bg-[#a89078]/70" />
                  <span className="h-0.5 w-full rounded bg-[#a89078]/70" />
                </div>
                <span className="text-[9px] font-extrabold tracking-wider">FRENO</span>
              </button>

              {/* Gas / Accelerate Pedal */}
              <button
                type="button"
                tabIndex={-1}
                data-testid="mobile-pedal-gas"
                aria-label="Acelerar"
                onPointerDown={handleGasDown}
                onPointerUp={handleGasUp}
                onPointerCancel={handleGasUp}
                className={`flex touch-none select-none flex-col items-center justify-between rounded-xl border-2 px-1.5 py-1.5 shadow-[0_5px_14px_rgba(20,14,10,0.42)] transition-transform ${
                  isLandscape ? 'h-16 w-14' : 'h-20 w-14'
                } ${
                  gasHeld
                    ? 'translate-y-1 border-[#fde68a] bg-[#15803d] text-[#fffbeb]'
                    : 'border-[#52b788]/85 bg-[#1b3a2e]/84 text-[#d8f3dc]'
                }`}
              >
                <div className="flex w-full flex-col gap-1 px-1">
                  <span className="h-0.5 w-full rounded bg-[#74c69d]/65" />
                  <span className="h-0.5 w-full rounded bg-[#74c69d]/65" />
                  <span className="h-0.5 w-full rounded bg-[#74c69d]/65" />
                </div>
                <span className="text-[9px] font-extrabold tracking-wider">GAS</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
