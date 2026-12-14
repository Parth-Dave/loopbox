/* Words and marks the Learn screen and lessons share: page names, a lesson's circle, its status line. */
import { ALL, topicOf } from './course';
import { placeOn, routeOf } from './course/outline';
import type { Lesson, LessonInfo, RouteId } from './course/types';
import { PAGES, stateOf, type LessonState, type Progress } from './progress';

export const pageNames = (l: LessonInfo): string[] => ['Listen', 'Learn', 'Try', l.project ? 'Save' : 'Check'];

export interface MarkView {
  kind: 'none' | 'next' | 'prog' | 'done';
  label: string;
  pct: number;
  help: boolean;
  project: boolean;
}

/** How a lesson's circle looks: empty, the one up next, a ring filling page by page, or complete.
    Its number is its place on the route; a lesson off the route has none. */
export function markView(p: Progress, l: LessonInfo, next: LessonInfo | null, route: RouteId): MarkView {
  const s = stateOf(p, l.id);
  const started = s.pages > 0 || s.at > 0;
  const kind = s.done ? 'done' : started ? 'prog' : next?.id === l.id ? 'next' : 'none';
  const place = placeOn(route, l.id);
  return { kind, label: place ? String(place) : '', pct: Math.round((s.pages / PAGES) * 100), help: s.done && s.helped > 0, project: !!l.project };
}

export function helpWords(helped: number): string {
  return helped === 1 ? 'answer shown once' : `answers shown ${helped} times`;
}

/** The small line under a lesson's name. */
export function statusLine(s: LessonState, l: LessonInfo): string {
  if (s.done) return s.helped > 0 ? `Complete · ${helpWords(s.helped)}` : 'Complete';
  if (s.pages > 0 || s.at > 0) return `Page ${Math.min(PAGES, s.at + 1)} of ${PAGES}`;
  return l.about;
}

/** "Rhythm · Make beats · 4", or just the area for a lesson off the route. */
export function whereLine(l: LessonInfo, route: RouteId): string {
  const place = placeOn(route, l.id);
  return [topicOf(l.topic).title, place ? routeOf(route).title : '', place || ''].filter(Boolean).join(' · ');
}

/** The lesson after this one: the next on the route, or the next in its area. */
export function after(l: LessonInfo, route: RouteId): Lesson | undefined {
  const ids = routeOf(route).ids;
  const at = ids.indexOf(l.id);
  if (at >= 0) return at + 1 < ids.length ? ALL.find((x) => x.id === ids[at + 1]) : undefined;
  const area = ALL.filter((x) => x.topic === l.topic);
  return area[area.findIndex((x) => x.id === l.id) + 1];
}
