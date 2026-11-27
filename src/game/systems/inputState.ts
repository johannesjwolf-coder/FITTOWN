/**
 * Gemeinsamer Eingabezustand für Touch-Steuerung (React schreibt, Phaser liest).
 * Vermeidet React-Renders pro Frame: der Joystick schreibt direkt in dieses Objekt.
 */
export const touchInput = {
  /** Joystick-Vektor, Länge 0…1. */
  x: 0,
  y: 0,
  /** Wird vom Interaktions-Button gesetzt und von Phaser einmalig verbraucht. */
  interactQueued: false,
  /** Ob gerade ein Touch-Gerät aktiv genutzt wird. */
  active: false,

  setStick(x: number, y: number) {
    const len = Math.hypot(x, y);
    const k = len > 1 ? 1 / len : 1;
    this.x = x * k;
    this.y = y * k;
  },
  release() {
    this.x = 0;
    this.y = 0;
  },
  queueInteract() {
    this.interactQueued = true;
  },
  consumeInteract(): boolean {
    const v = this.interactQueued;
    this.interactQueued = false;
    return v;
  },
};

/** Grobe Erkennung, ob Touch-Steuerung standardmässig angezeigt werden soll. */
export function prefersTouch(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia?.('(pointer: coarse)').matches || 'ontouchstart' in window;
}
