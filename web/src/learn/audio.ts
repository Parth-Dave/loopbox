import { createSession, type Session } from '../core/session';
import { defaultSong } from '../core/song/actions';
import type { Song } from '../core/song/types';
import { engine } from '../platform/strudel/engine';

export interface LearnPlayback {
  playing: boolean;
  kind: 'reference' | 'attempt' | null;
  /** Which button started it ("page", "clip 0", "answer"), so that button can say Stop. */
  tag: string | null;
  bar: number;
  step: number;
  resolution: number;
  beats: number;
}

/** Learn playback: its own session with no saver, so it never touches the Studio's song (DEC-012). */
export class LearnAudio {
  private session: Session = createSession({ song: defaultSong(), engine });
  playing = false;
  kind: 'reference' | 'attempt' | null = null;
  tag: string | null = null;
  private listeners = new Set<(state: LearnPlayback) => void>();
  private position = { bar: 0, step: -1, resolution: 16 };
  private request = 0;

  constructor() {
    this.session.onStep((pos, _hits, _waiting, resolution) => { this.position = { bar: pos.bar, step: pos.step, resolution }; this.emit(); });
    this.session.onState((playing) => { this.playing = playing; if (!playing) { this.kind = null; this.tag = null; } this.emit(); });
  }

  subscribe(listener: (state: LearnPlayback) => void): () => void {
    this.listeners.add(listener);
    listener(this.snapshot());
    return () => this.listeners.delete(listener);
  }

  private snapshot(): LearnPlayback {
    return { playing: this.playing, kind: this.kind, tag: this.tag, ...this.position, beats: this.session.song.meter?.beats ?? 4 };
  }

  private emit(): void {
    for (const listener of this.listeners) listener(this.snapshot());
  }

  /** Editing a teaching pattern updates the existing player, without restarting its clock. */
  updateAttempt(song: Song): void {
    if (this.kind !== 'attempt') return;
    this.session.replace(song);
  }

  async play(song: Song, kind: 'reference' | 'attempt', once = false, tag: string | null = null): Promise<boolean> {
    this.stop();
    const request = ++this.request;
    this.session.replace(song);
    this.kind = kind;
    this.tag = tag;
    this.session.setLoop(once ? null : { start: 0, bars: song.length });
    const ok = await this.session.play(0, { once });
    if (request !== this.request) return false;
    if (!ok) { this.kind = null; this.tag = null; this.emit(); }
    return ok;
  }

  /** One drum hit or note now, as the Studio plays a tapped square. While nothing plays, the
      session takes the page's song first, so the sound is that song's instrument. */
  async preview(song: Song, trackId: string, what: string | number[], gate?: string): Promise<boolean> {
    if (!this.playing) this.session.replace(song);
    return this.session.preview(trackId, what, gate);
  }

  stop(): void { this.request++; this.session.stop(); this.kind = null; this.tag = null; this.position = { ...this.position, step: -1 }; this.emit(); }

  dispose(): void { this.request++; this.session.close(); this.kind = null; this.listeners.clear(); }
}
