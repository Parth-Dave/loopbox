/* Shared timings for touch and movement. Change a feel here and it changes everywhere. */

/** How long a finger must rest before it counts as a hold. */
export const HOLD_MS = 380;
/** How far a finger may wander and still count as a tap. */
export const MOVE_PX = 8;
/** How far a resting finger may drift and still count as a hold. A real fingertip rolls
    more than a tap allows while it rests (iOS allows 10 pt for a long press). */
export const HOLD_SLOP_PX = 12;
/** After a hold, how far the finger must travel before it drags. Less is drift, and the
    hold still opens what it opens. */
export const HOLD_DRAG_PX = 16;
/** How far up a quick stroke must travel to count as a flick. */
export const FLICK_PX = 26;
/** A flick has to be this quick. */
export const FLICK_MS = 400;
/** How far a mouse must move with the button down before a drag starts. */
export const MOUSE_DRAG_PX = 6;
/** How long the pointer rests on a control before its hint shows (desktop only). */
export const TIP_DELAY_MS = 550;

/** The four times of the motion set (docs/redesign/10, E1). Same values as --t-* in tokens.css. */
export const T = {
  /** A button drops onto its ledge, a step turns on. */
  press: 80,
  /** Menus, the selection ring, a block popping in, messages. */
  quick: 140,
  /** Sheets, deeper pages, Blocks to Mix, a bar folding shut. */
  move: 220,
  /** The whole screen. */
  large: 320,
} as const;

/** The two curves. Settle: starts fast, ends gently. Spring: a small overshoot, for things let go by a finger. */
export const EASE = {
  settle: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
  spring: 'cubic-bezier(0.34, 1.36, 0.5, 1)',
} as const;

/** Settle as a function, for Svelte transitions. */
export function settle(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

/** Spring as a function: overshoots a little, then lands. */
export function spring(t: number): number {
  const c = 1.3;
  return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2);
}

export function reducedMotion(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Duration for a transition: zero-ish when the person asked for less motion. */
export function ms(normal: number): number {
  return reducedMotion() ? Math.min(normal, 60) : normal;
}

/** A short buzz on phones that support it. */
export function buzz(length = 8): void {
  try {
    navigator.vibrate?.(length);
  } catch {
    /* not supported: nothing to do */
  }
}
