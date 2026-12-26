/* The song the screen shows: the Studio's session (core/session.ts) mirrored
   into Svelte state, with My songs and saving to this browser around it
   (docs/redesign/07, "My songs" and "Keeping saved songs safe").
   Screens never change the song themselves: they call apply() with one of the
   functions from core/song/actions (usually through state/commands.ts).

   - One song is open. Its saves go to its own records; the list (`library`) follows.
   - A shared song opens as a visitor: it plays but is not saved and is not in My
     songs until it is kept (Keep it, or the first edit).
   - Each save tells the other tabs. A tab that hears that its open song was saved
     elsewhere stops saving until the person picks a version.
   - Saved sounds belong to the device, not the song: the open song carries them in
     `mySounds` while it is open, and they are written to `sounds`. */
import { createSession } from '../core/session';
import { defaultSong } from '../core/song/actions';
import { mergeSounds, SongLibrary, type Card, type Library } from '../core/song/library';
import type { KV, Opened, SongSaver } from '../core/song/persist';
import type { Notice } from '../core/song/read';
import { describeChange } from '../core/song/describe';
import type { SavedSound, Song } from '../core/song/types';
import type { SoundEngine } from '../core/play';
import { countEvent } from '../platform/metrics';
import { appBuild } from '../platform/site';
import { keepStorage, openSongStore, tabChannel } from '../platform/storage';

export interface SongRow {
  id: string;
  card: Card | undefined;
}

type TabNote = { tab: string; kind: 'saved' | 'library'; id?: string };

const NO_SOUNDS: Record<string, SavedSound[]> = {};

class SongStore {
  song = $state.raw<Song>(defaultSong());
  /** False until the saved song (if any) has been read. */
  ready = $state(false);
  /** True when the song came from this device's storage, not a fresh start (the home page offers to keep going). */
  fromSave = $state(false);
  canUndo = $state(false);
  canRedo = $state(false);
  /** Words for the steps Undo would take back, newest first (the undo list, D2). */
  undoNames = $state.raw<string[]>([]);
  /** What the reader had to repair when the open song was read (docs/redesign/07, "The repairing reader"). Shown by shell/Problems.svelte. */
  notices = $state.raw<Notice[]>([]);
  /** Counts up each time a song with repairs is opened, so the message shows once per opening. */
  noticesAt = $state(0);
  /** The last save's error in plain text, or null when the last save worked. */
  saveError = $state<string | null>(null);
  /** Counts up after each save that worked, so the saved mark can show it (D7). */
  saves = $state(0);
  /** My songs, in order. */
  songs = $state.raw<SongRow[]>([]);
  /** The open song's id in My songs. Null before the first save of a fresh start, and for a visitor song. */
  currentId = $state<string | null>(null);
  /** True while a shared song is open and not kept. */
  visiting = $state(false);
  /** Counts up each time another song is put on screen (opened, started, visited), so views can start at its beginning. */
  opened = $state(0);
  /** True when another tab saved the open song: this tab has stopped saving. */
  otherTab = $state(false);
  /** True when a newer copy of the app has saved here: this one should be reloaded. */
  newerApp = $state(false);

  private kv: KV | null = null;
  private lib: SongLibrary | null = null;
  private saver: SongSaver | null = null;
  /** Saves and library changes run one after another. */
  private chain: Promise<unknown> = Promise.resolve();
  /** The device's saved sounds as last written. */
  private sounds: Record<string, SavedSound[]> = NO_SOUNDS;
  /** The song open before a visitor song, to go back to on Close. */
  private before: { id: string | null; song: Song } | null = null;
  /** A song being added to My songs: saves wait for it, so one song is never added twice. */
  private adding: Promise<void> | null = null;
  private channel: BroadcastChannel | null = null;
  private tab = Math.random().toString(36).slice(2);

  /** The open song, its undo and its player. Saves wait 400 ms after the last change, so a drag is one save.
      Sound joins when the Studio loads (useSound): the home page draws the song without Strudel. */
  readonly session = createSession({
    song: this.song,
    undoSteps: 100,
    saveDelayMs: 400,
    save: (song) => this.write(song),
  });

  /** Gives the open song its sound: called once, when the Studio's code has loaded. */
  useSound(engine: SoundEngine): void {
    this.session.useSound(engine);
  }

  constructor() {
    this.session.onChange((song) => {
      this.song = song;
      this.canUndo = this.session.canUndo();
      this.canRedo = this.session.canRedo();
      this.undoNames = this.session.undoNames();
    });
  }

  /** Called after every change, including undo and redo. Returns a function that stops listening. */
  onChange(fn: (song: Song) => void): () => void {
    return this.session.onChange(fn);
  }

  /** Open My songs and the song that was open last. Safe to call once, at start-up. */
  async load(kv: KV = openSongStore()): Promise<void> {
    if (this.kv) return;
    this.kv = kv;
    const lib = (this.lib = new SongLibrary(kv, { build: appBuild }));
    let opened: Opened | null = null;
    try {
      this.sounds = await lib.sounds();
      const list = await lib.open();
      if (list) {
        this.currentId = list.current;
        opened = await lib.read(list.current);
        void lib.repairCards().then(() => this.syncList(), () => {});
      }
    } catch {
      /* storage refused: the song is kept for this visit only, and the first save reports it */
    }
    this.syncList();
    if (opened && this.currentId) {
      this.fromSave = true;
      this.show(this.currentId, opened, { clearHistory: false });
    } else {
      this.session.replace(this.withSounds(this.song));
      const id = this.currentId;
      if (id) this.saver = lib.saver(id, { onResult: (e, s) => this.saved(e, s, id) });
    }
    this.ready = true;
    this.channel = tabChannel();
    this.channel?.addEventListener('message', (e: MessageEvent<TabNote>) => this.heard(e.data));
    if (typeof window !== 'undefined') {
      window.addEventListener('pagehide', () => this.flush());
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') this.flush();
      });
    }
  }

  /* ---------- My songs ---------- */

  /** Open a song from My songs. The song being left is saved first. False when it could not be read. */
  async openSong(id: string): Promise<boolean> {
    if (!this.lib || (id === this.currentId && !this.visiting)) return true;
    await this.settle();
    const opened = await this.lib.read(id).catch(() => null);
    if (!opened) return false;
    this.visiting = false;
    this.before = null;
    await this.queue(() => this.lib!.setCurrent(id));
    this.show(id, opened);
    this.syncList();
    return true;
  }

  /** A new song in My songs, opened. */
  async newSong(song: Song): Promise<void> {
    // Not settle(): the new song goes on screen at once (addAndOpen), and waiting for slow storage
    // first would let the next press land on the old song.
    this.flush();
    this.visiting = false;
    this.before = null;
    await this.addAndOpen(this.withSounds(song));
  }

  /** A copy of a song, named "<title> copy", put after it and opened. */
  async duplicate(id: string): Promise<string | null> {
    if (!this.lib) return null;
    await this.settle();
    const source = id === this.currentId && !this.visiting ? this.song : (await this.lib.read(id).catch(() => null))?.song;
    if (!source) return null;
    const title = `${source.title?.trim() || 'Untitled song'} copy`.slice(0, 60);
    const at = (this.lib.lib?.order.indexOf(id) ?? -1) + 1;
    this.visiting = false;
    this.before = null;
    await this.addAndOpen({ ...source, title }, at);
    return title;
  }

  /** Renames a song that is not open (the open one is renamed through its title, so Undo covers it). */
  async rename(id: string, title: string): Promise<void> {
    if (!this.lib || id === this.currentId) return;
    const opened = await this.lib.read(id).catch(() => null);
    if (!opened) return;
    const song = { ...opened.song, title: title.trim().slice(0, 60) || undefined };
    const saver = this.lib.saver(id);
    saver.seed(opened.song);
    await this.queue(async () => {
      await saver.save(song);
      await this.lib!.touch(id, song);
    });
    this.syncList();
    this.tell('library');
  }

  /** Deletes a song for good. Returns what Undo needs, or null when it was not deleted (the last song stays). */
  async remove(id: string): Promise<{ song: Song; at: number; wasOpen: boolean } | null> {
    const lib = this.lib;
    if (!lib?.lib || lib.lib.order.length <= 1) return null;
    await this.settle();
    const wasOpen = id === this.currentId && !this.visiting;
    const song = wasOpen ? this.song : (await lib.read(id).catch(() => null))?.song;
    if (!song) return null;
    const at = lib.lib.order.indexOf(id);
    const next = await this.queue(() => lib.remove(id));
    if (!next) return null;
    if (wasOpen) {
      this.saver = null;
      const opened = await lib.read(next).catch(() => null);
      if (opened) this.show(next, opened);
      else this.currentId = next;
    }
    this.syncList();
    this.tell('library');
    return { song, at, wasOpen };
  }

  /** Undo for remove(): the song comes back where it was. */
  async restore(gone: { song: Song; at: number; wasOpen: boolean }): Promise<void> {
    if (!this.lib) return;
    if (gone.wasOpen) {
      await this.settle();
      await this.addAndOpen(gone.song, gone.at);
      return;
    }
    const open = this.currentId;
    await this.queue(async () => {
      await this.lib!.add(gone.song, gone.at);
      if (open) await this.lib!.setCurrent(open);
    });
    this.syncList();
    this.tell('library');
  }

  /* ---------- a shared song ---------- */

  /** Opens a shared song as a visitor: it plays, nothing is saved, My songs is not changed. */
  async visit(song: Song, notices: Notice[] = []): Promise<void> {
    if (!this.visiting) {
      await this.settle();
      this.before = { id: this.currentId, song: this.song };
    }
    this.visiting = true;
    this.otherTab = false;
    this.notices = notices;
    if (notices.length) this.noticesAt += 1;
    this.swap(this.withSounds(song));
  }

  /** Keeps the visitor song: a new song in My songs, open for editing. */
  keep(): void {
    if (!this.visiting) return;
    this.visiting = false;
    this.before = null;
    void this.addAndOpen(this.song, 0, { replace: false });
  }

  /** Closes the visitor song: the song open before it comes back as it was. */
  async close(): Promise<void> {
    if (!this.visiting) return;
    const before = this.before;
    this.visiting = false;
    this.before = null;
    const opened = before?.id && this.lib ? await this.lib.read(before.id).catch(() => null) : null;
    if (before?.id && opened) this.show(before.id, opened);
    else this.swap(before?.song ?? this.withSounds(defaultSong()));
  }

  /* ---------- two tabs ---------- */

  /** "Load that version": the other tab's save of this song opens here. */
  async loadTheirs(): Promise<void> {
    if (!this.lib || !this.currentId) return;
    const opened = await this.lib.read(this.currentId).catch(() => null);
    this.otherTab = false;
    if (opened) this.show(this.currentId, opened);
  }

  /** "Keep mine": this tab saves again, writing its whole song over the other tab's. */
  keepMine(): void {
    const id = this.currentId;
    if (!this.lib || !id) return;
    this.otherTab = false;
    this.saver = this.lib.saver(id, { onResult: (e, s) => this.saved(e, s, id) });
    void this.write(this.session.song);
  }

  /* ---------- changes ---------- */

  /** Write the song again now, after a save failed. */
  retrySave(): void {
    void this.write(this.song);
  }

  /** Change the song. `merge` groups a run of small changes (one drag, one slider move) into one undo step.
      The first change to a visitor song keeps it. */
  apply(fn: (song: Song) => Song, opts: { merge?: string } = {}): boolean {
    const before = this.session.song;
    if (!this.session.apply(fn, opts)) return false;
    this.nameStep(describeChange(before, this.session.song));
    countEvent('edit', { p: 'studio' });
    if (this.visiting) {
      this.visiting = false;
      this.before = null;
      void this.addAndOpen(before, 0, { replace: false });
      this.onKept?.();
    }
    return true;
  }

  /** Called when an edit kept a visitor song, so a toast can say so (state/commands.ts). */
  onKept: (() => void) | null = null;

  /** Words for the newest undo step. */
  nameStep(words: string): void {
    this.session.nameStep(words);
    this.undoNames = this.session.undoNames();
  }

  redoName(): string {
    return this.session.redoName();
  }

  undo(): boolean {
    return this.session.undo();
  }

  redo(): boolean {
    return this.session.redo();
  }

  /** Write any waiting change now (the page is being closed or hidden). */
  flush(): void {
    this.session.flush();
  }

  /** A song with this device's saved sounds, for a fresh start or a starter (Learn, a new song). */
  withDeviceSounds(song: Song): Song {
    return this.withSounds(song);
  }

  /* ---------- inside ---------- */

  /** Puts a read song on screen as the open song, with a saver of its own and no undo from the song before. */
  private show(id: string, opened: Opened, opts: { clearHistory?: boolean } = {}): void {
    const own = opened.song.mySounds;
    const song = this.withSounds(opened.song);
    this.currentId = id;
    this.otherTab = false;
    this.notices = opened.notices;
    if (opened.notices.length) this.noticesAt += 1;
    this.saver = this.lib!.saver(id, { onResult: (e, s) => this.saved(e, s, id) });
    this.swap(song, opts.clearHistory ?? true);
    // A repaired song is written once now (its original is already kept under unreadable:<time>),
    // so the next load opens clean; so is one that still carried its own saved sounds.
    if (opened.notices.length || Object.keys(own ?? {}).length) void this.write(song);
    else this.saver.seed(this.stored(song));
  }

  /** Puts another song on screen. */
  private swap(song: Song, clearHistory = true): void {
    this.opened += 1;
    this.session.replace(song, { clearHistory });
  }

  /** Adds a song to My songs and makes it the open one. `replace: false` keeps the session's song and undo (the visitor song being kept). */
  private addAndOpen(song: Song, at = 0, opts: { replace?: boolean } = {}): Promise<void> {
    if (opts.replace !== false) {
      // On screen at once, so what is done next lands in this song; its first save waits for the add (write()).
      this.currentId = null;
      this.saver = null;
      this.swap(song);
    }
    const run = this.adding = this.addNow(song, at).finally(() => {
      if (this.adding === run) this.adding = null;
    });
    return run;
  }

  /** Stores a song that is already on screen as a new song in My songs, and saves any change made since. */
  private async addNow(song: Song, at: number): Promise<void> {
    const lib = this.lib;
    if (!lib) return;
    const id = await this.queue(() => lib.add(this.stored(song), at)).catch(() => null);
    if (!id) {
      this.saveError = 'add failed';
      return;
    }
    this.currentId = id;
    this.otherTab = false;
    this.notices = [];
    this.saveError = null;
    this.saves += 1;
    this.saver = lib.saver(id, { onResult: (e, s) => this.saved(e, s, id) });
    this.saver.seed(this.stored(song));
    if (this.session.song !== song) void this.write(this.session.song);
    this.syncList();
    this.tell('library');
    keepStorage();
  }

  /** Saves the song (called by the session after a pause, and on flush). Visitor songs and a tab that lost to another are not saved. */
  private write(song: Song): Promise<unknown> {
    if (this.visiting || this.otherTab || !this.lib) return Promise.resolve();
    if (song.mySounds !== this.sounds && Object.keys(song.mySounds).length + Object.keys(this.sounds).length) {
      this.sounds = song.mySounds;
      const sounds = song.mySounds;
      void this.queue(() => this.lib!.setSounds(sounds)).catch(() => {});
    }
    if (this.adding) return this.adding.then(() => (this.saver ? this.write(this.session.song) : undefined));
    if (!this.saver) {
      // A fresh start: the song joins My songs with its first save.
      return this.addAndOpen(song, 0, { replace: false });
    }
    const saver = this.saver;
    return this.queue(() => saver.save(this.stored(song)));
  }

  /** After each save of song `id`; it may land after another song was opened, so it names its own song. */
  private saved(error: unknown, song: Song, id: string): void {
    if (id !== this.currentId) {
      if (!error) void this.queue(() => this.lib!.touch(id, song)).then(() => this.syncList(), () => {});
      return;
    }
    this.saveError = error ? String(error) : null;
    if (error) return;
    this.saves += 1;
    keepStorage();
    void this.queue(() => this.lib!.touch(id, song)).then(() => {
      this.syncList();
      this.newerApp = this.lib?.newerApp ?? false;
    }, () => {});
    this.tell('saved', id);
  }

  /** What another tab said. */
  private heard(note: TabNote | undefined): void {
    if (!note || note.tab === this.tab || !this.lib) return;
    if (note.kind === 'saved' && note.id === this.currentId && !this.visiting) this.otherTab = true;
    void this.lib.refresh().then(() => this.syncList(), () => {});
  }

  private tell(kind: TabNote['kind'], id?: string): void {
    try {
      this.channel?.postMessage({ tab: this.tab, kind, id } satisfies TabNote);
    } catch {
      /* the other tabs find out on their next read */
    }
  }

  private syncList(): void {
    const lib: Library | null = this.lib?.lib ?? null;
    this.songs = lib ? lib.order.map((id) => ({ id, card: lib.cards[id] })) : [];
    this.newerApp = this.lib?.newerApp ?? false;
  }

  /** The song as it is stored: saved sounds belong to the device, not the song. */
  private stored(song: Song): Song {
    return Object.keys(song.mySounds).length ? { ...song, mySounds: {} } : song;
  }

  /** The song with this device's saved sounds (and any it carried itself). */
  private withSounds(song: Song): Song {
    const own = song.mySounds ?? {};
    if (!Object.keys(own).length) return Object.keys(this.sounds).length ? { ...song, mySounds: this.sounds } : song;
    const merged = mergeSounds(this.sounds, own);
    this.sounds = merged;
    const lib = this.lib;
    if (lib) void this.queue(() => lib.setSounds(merged)).catch(() => {});
    return { ...song, mySounds: merged };
  }

  /** Waits for the open song's waiting change to be written. */
  private async settle(): Promise<void> {
    this.flush();
    await this.chain.catch(() => {});
  }

  private queue<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.chain.then(fn, fn);
    this.chain = run.catch(() => {});
    return run;
  }
}

export const songStore = new SongStore();
