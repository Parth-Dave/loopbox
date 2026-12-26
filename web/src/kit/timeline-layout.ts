/** Shared timeline geometry. A multi-bar block spans the same columns in every view. */
export type TimelineZoom = 'far' | 'normal' | 'close';

/** How much wider or narrower each zoom level draws a bar (C2). */
const SCALE: Record<TimelineZoom, number> = { far: 0.58, normal: 1, close: 1.42 };

export function timelineLayout(phone: boolean, width: number, zoom: TimelineZoom = 'normal') {
  const gap = phone ? 5 : 6;
  // The names column holds the name, the sound and a live meter; on desktop also the row's fader, mute and solo (docs/redesign/10, A6).
  const labelWidth = phone ? 76 : 168;
  const normal = phone ? Math.max(56, Math.min(84, Math.floor((width - labelWidth - gap * 4 - 4) / 4))) : 78;
  // Rows keep their height at every zoom, so a finger can still hit them; only the bars get wider or narrower.
  const barWidth = Math.max(phone ? 34 : 40, Math.round(normal * SCALE[zoom]));
  return { gap, labelWidth, barWidth, rowHeight: phone ? Math.round(normal * 1.04) : 60, headHeight: phone ? 50 : 44 };
}
