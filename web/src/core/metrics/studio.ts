/** Only these stage and time groups are sent for a first Studio view. */
export const STUDIO_STAGES = {
  opened: 'Opened Studio only',
  notes: 'Reached the note grid only',
  played: 'Played without editing',
  edited: 'Edited without playing',
  'played-edited': 'Played and edited',
} as const;
export type StudioStage = keyof typeof STUDIO_STAGES;

export const STUDIO_TIME_BANDS = ['Under 30s', '30s–2m', '2–5m', '5m+'] as const;

/** Optional answers in Studio's existing feedback panel. */
export const STUDIO_REASONS = {
  exploring: 'I was just looking around',
  starting: 'I wasn’t sure how to start',
  ideas: 'I ran out of ideas for what to try',
  sound: 'I couldn’t get the sound I wanted',
  broken: 'Something didn’t work',
  other: 'Something else',
} as const;
export type StudioReason = keyof typeof STUDIO_REASONS;

/** Today's first Studio view: time on screen so far and how far the visitor got. It ends when the
    visitor leaves Studio or closes the page; while the tab is hidden it waits in the browser. */
export interface StudioView {
  day: string;
  ms: number;
  /** Whether the visit itself was counted (after three seconds, or a first tap or key). */
  counted: boolean;
  notes: boolean;
  played: boolean;
  edited: boolean;
}

/** A view kept in the browser by an earlier page, or null. */
export function readStudioView(raw: string | null): StudioView | null {
  try {
    const v = raw ? JSON.parse(raw) : null;
    if (!v || typeof v !== 'object' || typeof v.day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v.day)) return null;
    if (typeof v.ms !== 'number' || !Number.isFinite(v.ms) || v.ms < 0) return null;
    return { day: v.day, ms: v.ms, counted: v.counted === true, notes: v.notes === true, played: v.played === true, edited: v.edited === true };
  } catch {
    return null;
  }
}

export function studioStage(view: { notes: boolean; played: boolean; edited: boolean }): StudioStage {
  if (view.played) return view.edited ? 'played-edited' : 'played';
  if (view.edited) return 'edited';
  return view.notes ? 'notes' : 'opened';
}

export function studioTimeBand(ms: number): number {
  if (ms < 30_000) return 0;
  if (ms < 120_000) return 1;
  if (ms < 300_000) return 2;
  return 3;
}

/** The time band of the middle view, counting views from shortest to longest, or null with no views. */
export function middleBand(views: readonly { bands: readonly number[] }[]): number | null {
  const counts = STUDIO_TIME_BANDS.map((_, band) => views.reduce((n, row) => n + (row.bands[band] ?? 0), 0));
  const total = counts.reduce((n, count) => n + count, 0);
  if (!total) return null;
  let seen = 0;
  return counts.findIndex((count) => (seen += count) >= total / 2);
}
