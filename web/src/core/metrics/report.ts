/* What GET /api/metrics returns: the numbers on the metrics page (TASK-012). Worked out by
   worker/numbers.ts from the stored notes; drawn by web/src/metrics/. A browser counts as one person. */

import type { StudioReason, StudioStage } from './studio';

export interface StudioUsage {
  views: { stage: StudioStage; bands: number[] }[];
  reasons: { reason: StudioReason; count: number }[];
}

export interface Ratio {
  /** How many came back. */
  n: number;
  /** Out of how many who first came. */
  of: number;
}

export interface Report {
  /** The site these numbers are for: live or staging. */
  site: string;
  /** The sites this page can show. */
  sites: string[];
  days: number;
  /** Today in UTC, YYYY-MM-DD. */
  today: string;
  people: {
    today: number;
    /** The same weekday a week ago. */
    lastWeekSameDay: number;
    /** The last 7 days, counting each browser once. */
    week: number;
    /** The 7 days before those. */
    weekBefore: number;
    /** The last 30 days. */
    month: number;
    /** The chosen range. */
    range: number;
  };
  /** Of today's people, how many had been here on an earlier day. */
  backToday: number;
  /** One entry per day of the range, oldest first. */
  daily: { day: string; fresh: number; back: number }[];
  /** Of the people who first came in a range of the same length that ended 1, 7 or 30 days ago, how many came back within that many days. */
  returns: { d1: Ratio | null; d7: Ratio | null; d30: Ratio | null };
  /** Up to five weeks, oldest first: how many first came that week, and how many of them came in each later week (index 0 is that week). */
  cohorts: { week: string; size: number; weeks: number[] }[];
  /** Days people came in the range (one per person per day). */
  visits: number;
  /** Days on which people did each thing (one per person per day). */
  did: Record<'home' | 'studio' | 'learn' | 'play' | 'edit' | 'song' | 'level', number>;
  /** Minutes in Studio, added up over the range. */
  minutes: number;
  /** First visible Studio view per browser-day and optional feedback answers. */
  studioUsage?: StudioUsage;
  countries: [string, number][];
  devices: [string, number][];
  refs: [string, number][];
  /** Notes thrown away, by reason. */
  kept: [string, number][];
  errorCount: number;
  errors: { day: string; page: string | null; message: string }[];
}

export const RANGES = [7, 30, 90] as const;
