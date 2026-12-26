/* My songs (docs/redesign/07, "My songs"; DEC-021): several songs in one browser.

   Database `loopbox`, store `song` (no database upgrade):
     library            which song is open, their order, and a card per song for the list
     s:<id>             one song's settings and its instrument ids
     s:<id>:t:<track>   one instrument, in the small form of stored.ts
     sounds             the saved-sounds library of this device, shared by every song
     song, track:<id>   the single song of builds before My songs: read once, when there is
                        no library yet, as the first song, and never written again

   The cards are only a cache for the list: a missing or wrong card is rebuilt from its song.
   The store is passed in (`KV`), so tests run on memory. */
import { deleteSaved, openSaved, SongSaver, SINGLE_KEYS, type KV, type Opened, type SaverOptions, type SongKeys } from './persist';
import { packMeta, packTrack } from './stored';
import type { SavedSound, Song } from './types';

export const LIBRARY_KEY = 'library';
export const SOUNDS_KEY = 'sounds';

/** What the list shows for a song, without reading it. */
export interface Card {
  title: string;
  bars: number;
  /** Instrument types in order, for the count and the small picture. */
  types: string[];
  /** For the small picture: up to three instruments, and which of their first three bars have a block. */
  rows: { type: string; on: boolean[] }[];
  /** When it last changed, in ms. */
  changed: number;
}

export interface Library {
  current: string;
  order: string[];
  cards: Record<string, Card>;
  /** The build number of the newest app that saved. An older app that reads a higher one asks for a reload. */
  app?: number;
}

export const songKeys = (id: string): SongKeys => ({ meta: 's:' + id, track: (t) => `s:${id}:t:${t}` });

export function newSongId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

export function cardOf(song: Song, changed: number): Card {
  return {
    title: song.title?.trim() ?? '',
    bars: song.length,
    types: song.tracks.map((t) => t.type),
    rows: song.tracks.slice(0, 3).map((t) => ({ type: t.type, on: [0, 1, 2].map((bar) => bar < song.length && t.blocks.some((b) => b.start <= bar && bar < b.start + b.bars)) })),
    changed,
  };
}

const sameCard = (a: Card | undefined, b: Card): boolean =>
  !!a && a.title === b.title && a.bars === b.bars && a.types.join() === b.types.join() && JSON.stringify(a.rows) === JSON.stringify(b.rows);

function readCard(raw: unknown): Card | null {
  const c = raw as Partial<Card> | null;
  if (!c || typeof c !== 'object' || typeof c.title !== 'string' || typeof c.bars !== 'number' || !Array.isArray(c.types) || !Array.isArray(c.rows) || typeof c.changed !== 'number') return null;
  return c as Card;
}

/** A library record as stored, or null when it is missing or makes no sense. Unknown songs and cards are dropped. */
export function readLibrary(raw: unknown): Library | null {
  const r = raw as Partial<Library> | null;
  if (!r || typeof r !== 'object' || !Array.isArray(r.order)) return null;
  const order = [...new Set(r.order.filter((id): id is string => typeof id === 'string' && /^[a-z0-9]{1,40}$/i.test(id)))];
  if (!order.length) return null;
  const cards: Record<string, Card> = {};
  for (const id of order) {
    const c = readCard((r.cards as Record<string, unknown> | undefined)?.[id]);
    if (c) cards[id] = c;
  }
  const current = typeof r.current === 'string' && order.includes(r.current) ? r.current : order[0]!;
  const lib: Library = { current, order, cards };
  if (typeof r.app === 'number' && Number.isFinite(r.app)) lib.app = r.app;
  return lib;
}

/** Saved sounds from storage: names and settings by instrument type. */
export function readSounds(raw: unknown): Record<string, SavedSound[]> {
  const out: Record<string, SavedSound[]> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [type, list] of Object.entries(raw as Record<string, unknown>)) {
    if (!Array.isArray(list)) continue;
    const ok = list.filter((s): s is SavedSound => !!s && typeof s === 'object' && typeof (s as SavedSound).name === 'string' && !!(s as SavedSound).params);
    if (ok.length) out[type] = ok;
  }
  return out;
}

/** The device's sounds with a song's own added (a song saved before the library moved to the device). Same name: the device's wins. */
export function mergeSounds(device: Record<string, SavedSound[]>, song: Record<string, SavedSound[]> | undefined): Record<string, SavedSound[]> {
  const out: Record<string, SavedSound[]> = {};
  for (const type of new Set([...Object.keys(device), ...Object.keys(song ?? {})])) {
    const list = [...(device[type] ?? [])];
    for (const s of song?.[type] ?? []) if (!list.some((d) => d.name === s.name)) list.push(s);
    if (list.length) out[type] = list;
  }
  return out;
}

export interface LibraryOptions {
  now?: () => number;
  /** This app's build number, written as `library.app`. */
  build?: number;
}

/** The songs of this browser. One instance per page. Every change reads the stored library
    first and changes that, so a tab never writes back a stale list over another tab's. */
export class SongLibrary {
  lib: Library | null = null;
  private now: () => number;
  private build: number;

  constructor(private kv: KV, opts: LibraryOptions = {}) {
    this.now = opts.now ?? Date.now;
    this.build = opts.build ?? 0;
  }

  /** True when a newer app has saved here: this one should be reloaded. */
  get newerApp(): boolean {
    return (this.lib?.app ?? 0) > this.build;
  }

  /** Reads the library. With none, the single song of earlier builds becomes the first song. Null when this browser has no songs yet. */
  async open(): Promise<Library | null> {
    await this.refresh();
    if (this.lib) return this.lib;
    const single = await openSaved(this.kv, SINGLE_KEYS);
    if (!single) return null;
    await this.add(single.song);
    return this.lib;
  }

  /** Reads the stored library again (another tab may have changed it). */
  async refresh(): Promise<Library | null> {
    const stored = readLibrary(await this.kv.get(LIBRARY_KEY));
    if (stored) this.lib = stored;
    return this.lib;
  }

  /** Reads one song. Null when it is gone or nothing in it can be played. */
  async read(id: string): Promise<Opened | null> {
    return openSaved(this.kv, songKeys(id));
  }

  /** A saver that writes this song's records. */
  saver(id: string, opts: Omit<SaverOptions, 'keys'> = {}): SongSaver {
    return new SongSaver(this.kv, { ...opts, keys: songKeys(id) });
  }

  /** Stores a new song, puts it first in the list (or at `at`) and makes it the open one. Returns its id. */
  async add(song: Song, at = 0): Promise<string> {
    const id = newSongId();
    const keys = songKeys(id);
    for (const t of song.tracks) await this.kv.set(keys.track(t.id), packTrack(t));
    await this.kv.set(keys.meta, packMeta(song));
    await this.edit((lib) => {
      const order = (lib?.order ?? []).filter((x) => x !== id);
      order.splice(Math.min(Math.max(0, at), order.length), 0, id);
      return { ...(lib ?? {}), current: id, order, cards: { ...lib?.cards, [id]: cardOf(song, this.now()) } };
    });
    return id;
  }

  /** Which song is open. */
  async setCurrent(id: string): Promise<void> {
    await this.edit((lib) => (lib && lib.current !== id && lib.order.includes(id) ? { ...lib, current: id } : null));
  }

  /** After a save: the song's card follows it. Written only when what the list shows changed, or a minute has passed. */
  async touch(id: string, song: Song): Promise<void> {
    const card = cardOf(song, this.now());
    const old = this.lib?.cards[id];
    if (sameCard(old, card) && old && card.changed - old.changed < 60_000 && (this.lib?.app ?? 0) >= this.build) return;
    await this.edit((lib) => (lib?.order.includes(id) ? { ...lib, cards: { ...lib.cards, [id]: card } } : null));
  }

  /** Removes a song for good. The last song cannot be removed. Returns the song that is open afterwards, or null when nothing was removed. */
  async remove(id: string): Promise<string | null> {
    let removed = false;
    await this.edit((lib) => {
      if (!lib || lib.order.length <= 1 || !lib.order.includes(id)) return null;
      removed = true;
      const order = lib.order.filter((x) => x !== id);
      const cards = { ...lib.cards };
      delete cards[id];
      return { ...lib, current: lib.current === id ? order[0]! : lib.current, order, cards };
    });
    if (!removed) return null;
    await deleteSaved(this.kv, songKeys(id));
    return this.lib!.current;
  }

  /** Rebuilds cards that are missing, from the songs themselves. */
  async repairCards(): Promise<void> {
    const missing = (this.lib?.order ?? []).filter((id) => !this.lib?.cards[id]);
    const found: Record<string, Card> = {};
    for (const id of missing) {
      const opened = await this.read(id);
      if (opened) found[id] = cardOf(opened.song, this.now());
    }
    if (!Object.keys(found).length) return;
    await this.edit((lib) => (lib ? { ...lib, cards: { ...found, ...lib.cards } } : null));
  }

  async sounds(): Promise<Record<string, SavedSound[]>> {
    return readSounds(await this.kv.get(SOUNDS_KEY));
  }

  async setSounds(sounds: Record<string, SavedSound[]>): Promise<void> {
    await this.kv.set(SOUNDS_KEY, sounds);
  }

  /** Reads the stored library, changes it, writes it. `fn` returns null to change nothing. */
  private async edit(fn: (lib: Library | null) => Library | null): Promise<void> {
    const stored = readLibrary(await this.kv.get(LIBRARY_KEY)) ?? this.lib;
    const next = fn(stored);
    if (!next) {
      if (stored) this.lib = stored;
      return;
    }
    this.lib = { ...next, app: Math.max(next.app ?? 0, this.build) };
    await this.kv.set(LIBRARY_KEY, this.lib);
  }
}
