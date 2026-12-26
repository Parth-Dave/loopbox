/* The session (docs/redesign/08, "Session"): one open song with undo and saving. Sound is not tested here (no audio in unit tests). */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSession } from '../../web/src/core/session';
import { addBar, defaultSong, setTempo, toggleBlock } from '../../web/src/core/song/actions';
import type { Song } from '../../web/src/core/song/types';

describe('a session', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('changes, undoes and redoes, and tells listeners each time', () => {
    const s = createSession({ song: defaultSong() });
    const seen: number[] = [];
    s.onChange((song) => seen.push(song.length));
    expect(s.apply(addBar)).toBe(true);
    expect(s.apply((x) => x)).toBe(false);
    expect(s.song.length).toBe(2);
    expect(s.undo()).toBe(true);
    expect(s.canRedo()).toBe(true);
    expect(s.redo()).toBe(true);
    expect(seen).toEqual([2, 1, 2]);
  });

  it('makes one undo step of a run of changes with the same merge key', () => {
    const s = createSession({ song: defaultSong() });
    for (const bpm of [100, 101, 102]) s.apply((x) => setTempo(x, bpm), { merge: 'tempo' });
    s.undo();
    expect(s.song.bpm).toBe(120);
  });

  it('saves once after the changes stop, and flush writes a waiting change at once', () => {
    const saved: Song[] = [];
    const s = createSession({ song: defaultSong(), save: (x) => saved.push(x), saveDelayMs: 400 });
    s.apply(addBar);
    s.apply(addBar);
    vi.advanceTimersByTime(399);
    expect(saved).toHaveLength(0);
    vi.advanceTimersByTime(1);
    expect(saved.map((x) => x.length)).toEqual([3]);
    s.apply((x) => toggleBlock(x, x.tracks[0]!.id, 0));
    s.flush();
    expect(saved).toHaveLength(2);
    vi.advanceTimersByTime(1000);
    expect(saved).toHaveLength(2);
  });

  it('saves steady editing every five pauses, without waiting for it to stop', () => {
    const saved: Song[] = [];
    const s = createSession({ song: defaultSong(), save: (x) => saved.push(x), saveDelayMs: 400 });
    // A change every 300 ms never leaves a 400 ms pause. The song starts with one bar.
    for (let i = 0; i < 8; i++) {
      s.apply(addBar);
      vi.advanceTimersByTime(300);
    }
    // Written at 2 s with the seven bars added by then; the eighth waits for its own pause.
    expect(saved.map((x) => x.length)).toEqual([8]);
    vi.advanceTimersByTime(400);
    expect(saved.map((x) => x.length)).toEqual([8, 9]);
  });

  it('puts another song in place without an undo step or a save', () => {
    const saved: Song[] = [];
    const s = createSession({ song: defaultSong(), save: (x) => saved.push(x) });
    s.apply(addBar);
    s.replace(addBar(addBar(defaultSong())), { clearHistory: true });
    vi.advanceTimersByTime(1000);
    expect(s.song.length).toBe(3);
    expect(s.canUndo()).toBe(false);
    expect(saved).toHaveLength(0);
  });

  it('has no sound without the audio library, and says so instead of failing', async () => {
    const s = createSession({ song: defaultSong() });
    expect(await s.play()).toBe(false);
    expect(s.playing).toBe(false);
    expect(s.position()).toBeNull();
    expect(() => { s.stop(); s.preview('x', 'kick'); s.close(); }).not.toThrow();
  });
});
