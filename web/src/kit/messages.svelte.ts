/* The message bar's content (docs/redesign/10, D1): what just happened, or a problem,
   with an optional action such as Undo. One at a time; a new one replaces the old one.
   A message runs out on its own unless it is a problem that needs a press; a finger or
   pointer resting on it pauses the count. */
import { untrack } from 'svelte';

export type MessageKind = 'done' | 'info' | 'warn' | 'undo';

export interface MessageAction {
  label: string;
  run(): void;
}

export interface Message {
  id: number;
  text: string;
  kind: MessageKind;
  action?: MessageAction;
  /** A second action, shown before the first: "Move instead" beside Undo (docs/redesign/14). */
  also?: MessageAction;
  /** How long it stays, in ms. 0 = until it is pressed or swiped away. */
  stay: number;
}

export interface MessageOptions {
  kind?: MessageKind;
  action?: MessageAction;
  also?: MessageAction;
  /** ms; 0 keeps it until it is dismissed. */
  stay?: number;
}

const STAY = 4500;

class Messages {
  current = $state<Message | null>(null);
  /** True while a finger or pointer rests on the bar: the count stops. */
  paused = $state(false);
  private timer: ReturnType<typeof setTimeout> | undefined;
  private left = 0;
  private since = 0;
  private next = 1;

  /** Returns the message's id, which hide() accepts to remove only that message.
      Show and hide read the bar's own state untracked, so an effect may call them without re-running itself. */
  show(text: string, opts: MessageOptions = {}): number {
    return untrack(() => this.put(text, opts));
  }

  hide(id?: number): void {
    untrack(() => this.drop(id));
  }

  private put(text: string, opts: MessageOptions): number {
    const id = this.next++;
    const kind = opts.kind ?? (opts.action?.label === 'Undo' ? 'undo' : 'done');
    this.current = { id, text, kind, action: opts.action, also: opts.also, stay: opts.stay ?? STAY };
    this.paused = false;
    this.left = this.current.stay;
    this.run();
    return id;
  }

  private drop(id?: number): void {
    if (id !== undefined && this.current?.id !== id) return;
    clearTimeout(this.timer);
    this.current = null;
    this.paused = false;
  }

  pause(): void {
    if (!this.current || this.paused) return;
    this.paused = true;
    clearTimeout(this.timer);
    if (this.left > 0) this.left = Math.max(0, this.left - (performance.now() - this.since));
  }

  resume(): void {
    if (!this.current || !this.paused) return;
    this.paused = false;
    this.run();
  }

  private run(): void {
    clearTimeout(this.timer);
    if (!this.current || this.left <= 0) return;
    this.since = performance.now();
    const id = this.current.id;
    this.timer = setTimeout(() => this.hide(id), this.left);
  }
}

export const messages = new Messages();
