/* "Learn this" in What's this? (docs/redesign/20, section 7): the Studio controls a lesson
   teaches, by the help title they carry, and the lesson's id. Shown only while Learn is open. */
import { learnOpen } from '../platform/site';

const LESSONS: Record<string, string> = {
  Drums: 'drum-kit',
  Tempo: 'beat-tempo',
  'Bar counter': 'bars-loops',
  Loop: 'bars-loops',
  Key: 'scales',
  Chords: 'chords',
  Bass: 'bass-root',
  Lead: 'short-tune',
  'Time signature': 'time-signatures',
  Swing: 'swing',
  Style: 'grooves',
  'Copy to next bar': 'repeat-change',
  Mutate: 'repeat-change',
  'Use my chords': 'chord-rhythm',
  Echo: 'hear-effect',
  Muffle: 'hear-effect',
  Drive: 'hear-effect',
  Crush: 'hear-effect',
  Loud: 'accents',
  Soft: 'accents',
  Roll: 'fills',
  Rise: 'build-drop',
  Sweep: 'build-drop',
  Swell: 'build-drop',
  Stop: 'build-drop',
  'Blocks or Mix': 'balance-mix',
};

/** The lesson link for a control, by its help title ("Drums volume" counts as Drums). */
export function learnLink(el: HTMLElement): { href: string; label: string } | undefined {
  if (!learnOpen) return undefined;
  const title = el.dataset.helpTitle ?? '';
  const id = LESSONS[title] ?? LESSONS[title.split(' ')[0] ?? ''];
  return id ? { href: `/learn?lesson=${id}`, label: 'Learn this' } : undefined;
}
