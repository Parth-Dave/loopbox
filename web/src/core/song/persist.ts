/* Saving and loading. The song is stored as one record for the song's settings
   plus one record per instrument, so an edit rewrites only the instrument that
   changed, however long the song is. Records are written in the small form of
   core/song/stored.ts and read by the one reader in core/song/read.ts, which
   also reads records written by earlier builds.

   The store is passed in (`KV`): the browser's database in the app
   (platform/storage.ts), memory in tests. The old app's `loopbox.v1` entry is
   never read or touched. */
import { opensAsSaved, readSong, type Notice } from './read';
import { packMeta, packTrack } from './stored';
import type { Song } from './types';

/** The few storage operations the saver needs. Tests use an in-memory version. */
export interface KV {
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown): Promise<void>;
  del(key: string): Promise<void>;
}

/** Where one song's records live. Each song in My songs has its own (core/song/library.ts). */
export interface SongKeys {
  meta: string;
  track(id: string): string;
}

/** The single song of builds before My songs. Read once, as the first song; never written again. */
export const SINGLE_KEYS: SongKeys = { meta: 'song', track: (id) => 'track:' + id };

export function memoryKV(): KV & { data: Map<string, unknown>; writes: string[] } {
  const data = new Map<string, unknown>();
  const writes: string[] = [];
  return {
    data,
    writes,
    async get(key) { return data.get(key); },
    async set(key, value) { writes.push(key); data.set(key, JSON.parse(JSON.stringify(value))); },
    async del(key) { writes.push('-' + key); data.delete(key); },
  };
}

/** Unknown effects, and effects that do not fit where they sit, are dropped; the rest of the song is unchanged. */
export function cleanEffects(song: Song): Song {
  const r = readSong(song);
  return r.ok ? r.song : song;
}

/** True when the value is a song this version opens exactly as saved. (Songs with problems still open, repaired: see readSong.) */
export function validSong(s: unknown): s is Song {
  return opensAsSaved(s);
}

export interface Opened {
  song: Song;
  /** What had to be repaired, in plain words. Empty when the song opened as saved. */
  notices: Notice[];
}

/** Reads a saved song. Null when there is none, or nothing in it could be played. */
export async function openSaved(kv: KV, keys: SongKeys = SINGLE_KEYS): Promise<Opened | null> {
  try {
    const meta = (await kv.get(keys.meta)) as Record<string, unknown> | undefined;
    if (!meta || !Array.isArray(meta.trackIds)) return null;
    const tracks = await Promise.all((meta.trackIds as unknown[]).map((id) => (typeof id === 'string' ? kv.get(keys.track(id)) : undefined)));
    const { trackIds: _ids, ...rest } = meta;
    const r = readSong({ ...rest, tracks });
    // Keep a copy of anything that did not open exactly as saved, so the next save cannot lose it.
    if (!r.ok || r.notices.length) await kv.set('unreadable:' + Date.now(), { meta, tracks });
    return r.ok ? { song: r.song, notices: r.notices } : null;
  } catch {
    return null;
  }
}

export async function loadSong(kv: KV, keys: SongKeys = SINGLE_KEYS): Promise<Song | null> {
  return (await openSaved(kv, keys))?.song ?? null;
}

/** Removes every record of a saved song. */
export async function deleteSaved(kv: KV, keys: SongKeys): Promise<void> {
  const meta = (await kv.get(keys.meta)) as Record<string, unknown> | undefined;
  const ids = meta && Array.isArray(meta.trackIds) ? (meta.trackIds as unknown[]) : [];
  for (const id of ids) if (typeof id === 'string') await kv.del(keys.track(id));
  await kv.del(keys.meta);
}

export interface SaverOptions {
  /** Called after each write: null when it worked, the error when it did not. The song is the one written. */
  onResult?(error: unknown | null, song: Song): void;
  /** Where the song is written. Missing: the single-song keys of earlier builds (tests). */
  keys?: SongKeys;
}

/** Writes only what changed since the last save. */
export class SongSaver {
  private last: Song | null = null;
  private queue: Promise<void> = Promise.resolve();

  constructor(private kv: KV, private opts: SaverOptions = {}) {}

  /** Tell the saver what is already stored, so the first save after loading writes nothing extra. */
  seed(song: Song): void {
    this.last = song;
  }

  save(song: Song): Promise<void> {
    this.queue = this.queue.then(
      () => this.write(song).then(
        () => this.opts.onResult?.(null, song),
        (e: unknown) => this.opts.onResult?.(e ?? new Error('save failed'), song),
      ),
    );
    return this.queue;
  }

  private async write(song: Song): Promise<void> {
    const prev = this.last;
    if (prev === song) return;
    const keys = this.opts.keys ?? SINGLE_KEYS;
    const before = new Map((prev?.tracks ?? []).map((t) => [t.id, t]));
    for (const t of song.tracks) {
      if (before.get(t.id) !== t) await this.kv.set(keys.track(t.id), packTrack(t));
      before.delete(t.id);
    }
    for (const id of before.keys()) await this.kv.del(keys.track(id));
    const metaText = (s: Song): string => JSON.stringify({ ...s, tracks: s.tracks.map((t) => t.id) });
    if (!prev || metaText(prev) !== metaText(song)) await this.kv.set(keys.meta, packMeta(song));
    this.last = song;
  }
}
