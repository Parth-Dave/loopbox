/* Loudness sliders work in decibels. 0 dB is "as recorded"; the slider runs from
   very quiet to a little louder than that. Used by the Studio's mixer and Learn's mix lesson. */
export const MIX_MIN = -36;
export const MIX_MAX = 6;

/** "Quiet", "+2 dB" and so on, for the small text beside a loudness slider. */
export function levelText(db: number): string {
  if (db <= MIX_MIN) return 'silent';
  const r = Math.round(db);
  return r === 0 ? 'normal' : `${r > 0 ? '+' : ''}${r} dB`;
}
