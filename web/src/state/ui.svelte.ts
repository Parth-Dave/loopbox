/* Screen state that is not part of the song: Timeline or Code, Blocks or Mix, what is picked and
   what the side panel shows, the "what is this?" mode, day or night paper, and how far the
   first-run hints have got. Only the hints and the paper are remembered between visits. */

import type { FxTarget } from '../core/song/effects';
const KEY = 'loopbox.ui';
/** Number of first-run hints. coach === COACH_STEPS means they are all done. */
export const COACH_STEPS = 3;

/** The song rows show blocks, or one fader per instrument (docs/redesign/10, A2). */
export type View = 'blocks' | 'mix';

/** The parts of an instrument's panel (A1). */
export type Part = 'sound' | 'volume' | 'effects';

/** What the desktop side panel shows (A5): the song, one instrument, or the picked block. */
export type Focus = { kind: 'song' } | { kind: 'track'; trackId: string; part: Part } | { kind: 'block' } | { kind: 'many' };
export type Zoom = 'far' | 'normal' | 'close';
/** Desktop: an effect, or "Add an effect", shown in the side panel in place of the notes (docs/redesign/13, rule 7).
    `step` is the step in view, `bar` the bar of the block in view. */
export type SideFx =
  | { kind: 'effect'; id: string; step: number; bar: number }
  | { kind: 'pick'; target: FxTarget; step: number; bar: number };
/** Where copies of an effect would land, outlined on the song while the pointer is on a Copy to chip. Bars from the song's start. */
export interface FxPreview {
  trackIds: string[];
  from: number;
  to: number;
}
/** An effect's run of bars while one of its ends is dragged, or the bars "Take off some bars…" would
    leave out (docs/redesign/14). Bars from the song's start; `to` is not included. */
export interface FxBars {
  id: string;
  from: number;
  to: number;
}
export const ZOOMS: readonly Zoom[] = ['far', 'normal', 'close'];

export interface Selection {
  trackId: string;
  bar: number;
}

/** Day or night paper. "auto" follows the device. */
export type Theme = 'auto' | 'light' | 'dark';

interface Saved {
  coach?: unknown;
  theme?: unknown;
  teach?: unknown;
  zoom?: unknown;
}

function read(): Saved {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return saved && typeof saved === 'object' ? (saved as Saved) : {};
  } catch {
    return {};
  }
}

function readCoach(): number {
  const { coach } = read();
  // Learning is opt-in: the app opens ready to make music. "Show the starter hints"
  // in More brings the short contextual coach back when wanted.
  return typeof coach === 'number' ? Math.max(0, Math.min(COACH_STEPS, coach)) : COACH_STEPS;
}

function readTheme(): Theme {
  const { theme } = read();
  return theme === 'light' || theme === 'dark' ? theme : 'auto';
}

function deviceIsDark(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches;
}

/** Paper colours for the browser's own bars (same values as --paper in kit/tokens.css). */
const PAPER = { light: '#EEECE6', dark: '#1D2135' };

class UI {
  /** Blocks or Mix. */
  view = $state<View>('blocks');
  /** Timeline or Code: the song written as Strudel (strudel-groovebox-board, section 3). On a phone the code
      takes the place of the rows; on desktop it is what the side panel starts from, in place of the song. */
  code = $state(false);
  /** Desktop, in the Code view: something opened from the code or the timeline shows in the side panel, over the code. */
  overCode = $state(false);
  /** The slot (instrument and bar) the action buttons and the notes editor work on. */
  selected = $state<Selection | null>(null);
  /** Which editor the block inspector shows: the step grid or its Strudel code. */
  notesMode = $state<'steps' | 'code'>('steps');
  /** An instrument whose panel is showing (pressed by its name). Null: the side panel follows the pick. */
  track = $state<{ trackId: string; part: Part } | null>(null);
  /** Phone: the height of the dock (Undo, Play, More), so messages and sheets sit above it. */
  dockH = $state(0);
  /** Desktop: the mixer drawer along the bottom is open (A7). */
  mixer = $state(false);
  /** How wide the bars are drawn (C2). */
  zoom = $state<Zoom>(ZOOMS.includes(read().zoom as Zoom) ? (read().zoom as Zoom) : 'normal');
  /** Several blocks picked together (C6), by a bar inside each. Empty: just the one picked block, if any. */
  many = $state.raw<Selection[]>([]);
  /** Phone: "Select" is on, so a tap adds a block to the pick instead of muting it. */
  picking = $state(false);
  /** Desktop: an effect open in the side panel, in place of the notes. */
  sideFx = $state<SideFx | null>(null);
  /** Desktop: where a copy would land, while the pointer is on a Copy to chip. */
  fxPreview = $state.raw<FxPreview | null>(null);
  /** The effect whose panel is open: its mark on the song is outlined, with a tab and ends to drag (14, E5). */
  openFx = $state<string | null>(null);
  /** The open effect's bars while an end is being dragged, so the Bars row and the where line follow. */
  fxLive = $state.raw<(FxBars & { end: 'from' | 'to' }) | null>(null);
  /** The bars "Take off some bars…" would leave out, drawn hatched on the song. */
  fxGap = $state.raw<FxBars | null>(null);
  /** An instrument a drag just copied the open effect to, so its Copy to chip shows a tick. */
  fxCopied = $state.raw<{ id: string; trackId: string; n: number } | null>(null);
  /** Slots that just changed back with Undo or Redo, so they pulse once (D2). `n` counts up each time. */
  pulse = $state.raw<{ n: number; spots: { trackId: string; bar: number }[] }>({ n: 0, spots: [] });
  /** "What is this?" mode: pressing a control explains it instead of using it. */
  explain = $state(false);
  /** The explanation on screen, and where the control it belongs to is. */
  explained = $state<{ title: string; text: string; x: number; y: number } | null>(null);
  /** Which first-run hint is showing: 0 play, 1 change a block, 2 grow the song. */
  coach = $state(readCoach());
  /** Phone: the gesture pictures under a short song (D6). Hidden with "Hide these"; back with the starter hints. */
  teach = $state(read().teach !== false);
  /** The paper the person chose, or "auto" to follow the device. */
  theme = $state<Theme>(readTheme());
  /** What the device itself asks for. */
  private deviceDark = $state(deviceIsDark());

  /** True when the night paper is showing. */
  get night(): boolean {
    return this.theme === 'auto' ? this.deviceDark : this.theme === 'dark';
  }

  /** Switch between day and night. Choosing what the device already uses goes back to following it. */
  toggleNight(): void {
    const want = !this.night;
    this.theme = want === this.deviceDark ? 'auto' : want ? 'dark' : 'light';
    this.save();
    this.paint();
  }

  /** Put the chosen paper on the page, and keep following the device. Returns a function that stops. */
  watchTheme(): () => void {
    this.paint();
    if (typeof matchMedia !== 'function') return () => {};
    const mq = matchMedia('(prefers-color-scheme: dark)');
    const update = (): void => {
      this.deviceDark = mq.matches;
      this.paint();
    };
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }

  private paint(): void {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    if (this.theme === 'auto') root.removeAttribute('data-theme');
    else root.setAttribute('data-theme', this.theme);
    const paper = this.night ? PAPER.dark : PAPER.light;
    for (const meta of document.querySelectorAll('meta[name="theme-color"]')) meta.setAttribute('content', paper);
  }

  /** What the side panel shows: an instrument pressed by name, else the picked block, else the song. */
  get focus(): Focus {
    if (this.track) return { kind: 'track', ...this.track };
    if (this.many.length) return { kind: 'many' };
    return this.selected ? { kind: 'block' } : { kind: 'song' };
  }

  /** The side panel shows the code itself: nothing is open over it. */
  get codeShown(): boolean {
    return this.code && !this.overCode && !this.sideFx && !this.many.length;
  }

  setCode(on: boolean): void {
    this.code = on;
    this.backToCode();
  }
  /** Desktop: close what is open over the code. What was picked stays picked, and its code stays marked. */
  backToCode(): void {
    this.overCode = false;
    this.sideFx = null;
    this.clearPicks();
  }

  select(trackId: string, bar: number): void {
    this.track = null;
    if (this.many.length && !this.picking) this.many = [];
    const s = this.selected;
    if (s && s.trackId === trackId && s.bar === bar) return;
    this.sideFx = null;
    this.selected = { trackId, bar };
    this.notesMode = 'steps';
  }

  clearSelection(): void {
    this.sideFx = null;
    this.selected = null;
    this.notesMode = 'steps';
  }

  /** Add a block to the pick, or take it out. The block picked before joins first. */
  togglePick(trackId: string, bar: number, start = bar): void {
    this.track = null;
    let list = this.many;
    // Shift+click: the block picked before joins first. With Select on, only what is tapped counts.
    if (!list.length && this.selected && !this.picking) list = [this.selected];
    const has = list.findIndex((s) => s.trackId === trackId && s.bar === start);
    list = has >= 0 ? list.filter((_, i) => i !== has) : [...list, { trackId, bar: start }];
    this.many = list;
    this.selected = { trackId, bar };
    if (list.length <= 1 && !this.picking) {
      this.many = [];
      if (list[0]) this.selected = list[0];
    }
  }

  /** Grow the pick to another block (Shift and an arrow key). */
  addPick(trackId: string, bar: number): void {
    const list = this.many.length ? this.many : this.selected ? [this.selected] : [];
    if (!list.some((s) => s.trackId === trackId && s.bar === bar)) this.many = [...list, { trackId, bar }];
    this.selected = { trackId, bar };
  }

  clearPicks(): void {
    this.many = [];
    this.picking = false;
  }

  setZoom(z: Zoom): void {
    this.zoom = z;
    this.save();
  }
  zoomBy(d: 1 | -1): void {
    const i = ZOOMS.indexOf(this.zoom) + d;
    if (i >= 0 && i < ZOOMS.length) this.setZoom(ZOOMS[i]!);
  }

  /** Show an instrument's panel at one of its parts. */
  showTrack(trackId: string, part: Part = 'sound'): void {
    this.sideFx = null;
    this.overCode = true;
    this.track = { trackId, part };
  }

  /** Show the song: nothing picked, no instrument. */
  showSong(): void {
    this.sideFx = null;
    this.track = null;
    this.selected = null;
    this.many = [];
  }

  setExplain(on: boolean): void {
    this.explain = on;
    this.explained = null;
  }

  /** The person just did what hint `step` asks for. */
  coachDid(step: number): void {
    if (this.coach !== step) return;
    this.setCoach(step + 1);
  }

  skipCoach(): void {
    this.setCoach(COACH_STEPS);
  }

  restartCoach(): void {
    this.teach = true;
    this.setCoach(0);
  }

  hideTeach(): void {
    this.teach = false;
    this.save();
  }

  private setCoach(n: number): void {
    this.coach = n;
    this.save();
  }

  private save(): void {
    try {
      localStorage.setItem(KEY, JSON.stringify({ coach: this.coach, theme: this.theme, teach: this.teach, zoom: this.zoom }));
    } catch {
      /* storage refused: the choice lasts for this visit only */
    }
  }
}

export const ui = new UI();
