import { describe, expect, it } from 'vitest';
import { defaultSong, setTitle } from '../../web/src/core/song/actions';
import { MAX_TITLE } from '../../web/src/core/song/types';

describe('the song name', () => {
  it('keeps every letter and folds runs of spaces into one', () => {
    expect(setTitle(defaultSong(), '  Night   bus ').title).toBe('Night bus');
    expect(setTitle(defaultSong(), 'Bass sessions').title).toBe('Bass sessions');
  });

  it('is cut at the longest name, and an empty name removes it', () => {
    expect(setTitle(defaultSong(), 'x'.repeat(MAX_TITLE + 5)).title).toHaveLength(MAX_TITLE);
    const named = setTitle(defaultSong(), 'Night bus');
    expect('title' in setTitle(named, '   ')).toBe(false);
  });
});
