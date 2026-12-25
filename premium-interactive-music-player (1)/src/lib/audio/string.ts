import type { Bands } from "./engine";

/**
 * A plucked string as a handful of standing waves. Every mode is a damped
 * oscillator; a pluck displaces it, and the song's bands keep feeding it.
 */
const MODES = [1, 2, 3, 5, 8, 13];
const SPEED = [7, 10, 13.5, 18, 25, 33];
const DECAY = [1.7, 2, 2.4, 3, 3.8, 4.8];
export const GHOSTS = 5;

const feed = (mode: number, [bass, mid, high]: Bands) =>
  [bass * 0.3, bass * 0.62, bass * 0.38 + mid * 0.2, mid * 0.42, mid * 0.2 + high * 0.22, high * 0.24][mode];

export class VibratingString {
  private q = new Float32Array(MODES.length);
  private p = new Float32Array(MODES.length);
  private trail = Array.from({ length: GHOSTS }, () => new Float32Array(MODES.length));
  energy = 0;

  step(dt: number, bands: Bands | null) {
    let energy = 0;
    for (let i = 0; i < MODES.length; i++) {
      const c = Math.cos(SPEED[i] * dt);
      const s = Math.sin(SPEED[i] * dt);
      let q = this.q[i] * c + this.p[i] * s;
      let p = this.p[i] * c - this.q[i] * s;
      let size = Math.hypot(q, p);
      const target = bands ? feed(i, bands) : 0;
      if (target > size) {
        if (size < 0.002) {
          q = 0.002 * Math.cos(i * 2.1);
          p = 0.002 * Math.sin(i * 2.1);
          size = 0.002;
        }
        const k = 1 + (target / size - 1) * (1 - Math.exp(-dt * 12));
        q *= k;
        p *= k;
      } else {
        const k = Math.exp(-dt * DECAY[i]);
        q *= k;
        p *= k;
      }
      this.q[i] = q;
      this.p[i] = p;
      energy += Math.hypot(q, p);
    }
    this.energy = energy;
    const oldest = this.trail.pop()!;
    oldest.set(this.q);
    this.trail.unshift(oldest);
  }

  /** Pull the string at `x` (0..1); a real pluck excites mode m by sin(mπx)/m. */
  pluck(x: number, force: number) {
    for (let i = 0; i < MODES.length; i++) {
      const m = MODES[i];
      this.q[i] = Math.max(-1, Math.min(1, this.q[i] + (force * Math.sin(m * Math.PI * x)) / m ** 0.9));
    }
  }

  /** Displacement (about -1..1) at `x`, `ghost` frames ago. */
  at(x: number, ghost: number): number {
    const q = this.trail[ghost];
    let y = 0;
    for (let i = 0; i < MODES.length; i++) y += q[i] * Math.sin(MODES[i] * Math.PI * x);
    return y;
  }
}
