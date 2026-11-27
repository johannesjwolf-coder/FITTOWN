import { useEffect, useRef } from 'react';
import { touchInput } from '../game/systems/inputState';
import { useUiStore } from '../stores/uiStore';
import { audio } from '../services/audioService';
import { Icon } from './Icon';

const RADIUS = 52;

/**
 * Virtueller Joystick (links) und Interaktions-Button (rechts).
 * Schreibt direkt in `touchInput`, damit pro Frame kein React-Render nötig ist.
 */
export function TouchControls() {
  const baseRef = useRef<HTMLDivElement>(null);
  const knobRef = useRef<HTMLDivElement>(null);
  const pointerId = useRef<number | null>(null);
  const center = useRef({ x: 0, y: 0 });
  const prompt = useUiStore((s) => s.prompt);

  useEffect(() => {
    touchInput.active = true;
    return () => {
      touchInput.release();
      touchInput.active = false;
    };
  }, []);

  const moveKnob = (dx: number, dy: number) => {
    if (knobRef.current) knobRef.current.style.transform = `translate(${dx}px, ${dy}px)`;
  };

  const update = (clientX: number, clientY: number) => {
    let dx = clientX - center.current.x;
    let dy = clientY - center.current.y;
    const len = Math.hypot(dx, dy);
    if (len > RADIUS) {
      dx = (dx / len) * RADIUS;
      dy = (dy / len) * RADIUS;
    }
    moveKnob(dx, dy);
    const nx = dx / RADIUS;
    const ny = dy / RADIUS;
    // kleine Totzone
    if (Math.hypot(nx, ny) < 0.18) touchInput.setStick(0, 0);
    else touchInput.setStick(nx, ny);
  };

  const end = () => {
    pointerId.current = null;
    touchInput.release();
    moveKnob(0, 0);
    baseRef.current?.classList.remove('joystick-active');
  };

  return (
    <div className="touch-controls">
      <div
        className="joystick-zone"
        onPointerDown={(e) => {
          if (pointerId.current !== null) return;
          const base = baseRef.current;
          if (!base) return;
          pointerId.current = e.pointerId;
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          const r = base.getBoundingClientRect();
          center.current = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
          base.classList.add('joystick-active');
          update(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (e.pointerId === pointerId.current) update(e.clientX, e.clientY);
        }}
        onPointerUp={(e) => e.pointerId === pointerId.current && end()}
        onPointerCancel={(e) => e.pointerId === pointerId.current && end()}
        onLostPointerCapture={(e) => e.pointerId === pointerId.current && end()}
      >
        <div className="joystick-base" ref={baseRef}>
          <div className="joystick-knob" ref={knobRef} />
        </div>
      </div>
      <button
        type="button"
        className={`interact-btn ${prompt ? 'interact-ready' : ''}`}
        aria-label={prompt ? `${prompt.verb} ${prompt.label}` : 'Interagieren'}
        onPointerDown={(e) => {
          e.preventDefault();
          touchInput.queueInteract();
        }}
      >
        <span className="interact-key">E</span>
        <span className="interact-label">{prompt ? prompt.verb : 'Aktion'}</span>
      </button>
      <button
        type="button"
        className="touch-emote-btn"
        aria-label="Emotes"
        onClick={() => {
          audio.play('click');
          useUiStore.getState().setEmoteWheel(true);
        }}
      >
        <Icon id="emote" size={26} />
      </button>
    </div>
  );
}
