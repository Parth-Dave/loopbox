/* The song file (docs/redesign/07, "Song file"): `<title>.loopbox`, a text file holding
   {"loopbox":1,"song":{…}} with the song as stored. It is read by the one repairing reader, so
   it follows the same rules as browser storage and links. "Open a file" also takes a text file
   holding a link or a code. The device's saved sounds and the other songs are not included. */
import { readSong, type ReadResult } from './read';
import { readShare } from './share';
import { packMeta, packTrack } from './stored';
import type { Song } from './types';

export const FILE_EXTENSION = '.loopbox';

/** The file's text for a song. */
export function songFile(song: Song): string {
  const { trackIds: _ids, mySounds: _sounds, ...meta } = packMeta(song) as Record<string, unknown>;
  return JSON.stringify({ loopbox: 1, song: { ...meta, tracks: song.tracks.map((t) => packTrack(t)) } });
}

/** A file name from the song's title: unsafe characters removed, "loopbox-song" when untitled. */
export function fileName(song: Song, ext: string): string {
  const base = (song.title ?? '')
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\.+/, '')
    .slice(0, 60);
  return (base || 'loopbox-song') + ext;
}

/** Reads a song file, or a link or a code pasted into a text file. Never throws. */
export function readSongFile(text: string): ReadResult {
  if (typeof text !== 'string' || !text.trim()) return { ok: false, reason: 'empty' };
  const trimmed = text.trim();
  if (!trimmed.startsWith('{')) return readShare(trimmed);
  if (trimmed.length > 20_000_000) return { ok: false, reason: 'too-big' };
  let raw: unknown;
  try {
    raw = JSON.parse(trimmed);
  } catch {
    return { ok: false, reason: 'cut-off' };
  }
  const box = raw as { loopbox?: unknown; song?: unknown } | null;
  if (!box || typeof box !== 'object' || box.loopbox === undefined || !box.song) return { ok: false, reason: 'not-a-song' };
  if (typeof box.loopbox !== 'number' || box.loopbox > 1) return { ok: false, reason: 'newer' };
  return readSong(box.song);
}
