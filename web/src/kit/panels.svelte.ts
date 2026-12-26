/* The one manager for every floating panel (popover, menu, sheet).
   Rules it guarantees (docs/redesign/03-ui-kit.md):
   - only one panel is open; opening another closes the first
   - a press outside, Esc, or Done closes it
   - going deeper swaps the content and shows a back arrow; panels never stack
   - the control that opened it stays lit, and gets the focus back
   A new floating element needs only its content and a call to panels.open(). */
import type { Component } from 'svelte';

export interface PanelSpec {
  /** Stable name, used to toggle and by tests. */
  id: string;
  title: string;
  component: Component<any>;
  props?: Record<string, unknown>;
  /** The control it grows from. */
  anchor?: HTMLElement | null;
  /** menu: a short list. panel: controls. tall: needs most of a phone screen. wide: two columns on desktop. */
  size?: 'menu' | 'panel' | 'tall' | 'wide';
  /** The content draws its own heading and Done button, so the panel adds none. */
  bare?: boolean;
  /** Phone: opens at half height with the song still in view; drag it up, or press its grip, for the full height (B1). */
  half?: boolean;
  /** Phone: a half sheet that sits lower still, so a mark on the song stays in view to drag (docs/redesign/14). */
  low?: boolean;
  /** The title shows large at the top of the content; one level deep, the back button names the level before ("‹ More"). */
  big?: boolean;
  /** Start a new sheet at the beginning of its content. */
  startAtTop?: boolean;
  onClose?(): void;
}

export type CloseReason = 'outside' | 'esc' | 'done';

class Panels {
  /** The open panel and anything pushed on top of it. Empty when nothing is open. */
  stack = $state.raw<PanelSpec[]>([]);
  private closedBy: { anchor: HTMLElement; at: number } | null = null;

  get current(): PanelSpec | null {
    return this.stack[this.stack.length - 1] ?? null;
  }
  get root(): PanelSpec | null {
    return this.stack[0] ?? null;
  }
  get depth(): number {
    return this.stack.length;
  }
  isOpen(id: string): boolean {
    return this.stack.some((p) => p.id === id);
  }

  /** Open a panel. Whatever was open closes first. */
  open(spec: PanelSpec): void {
    if (this.stack.length) this.release('done', false);
    spec.anchor?.setAttribute('data-panel-open', 'true');
    this.stack = [spec];
  }

  /** For a control that opens and closes the same panel. */
  toggle(spec: PanelSpec): void {
    if (this.isOpen(spec.id)) {
      this.close();
      return;
    }
    // The press that closed the panel (as an "outside" press) also clicks its own opener: do not reopen.
    const c = this.closedBy;
    if (c && spec.anchor && c.anchor === spec.anchor && performance.now() - c.at < 500) {
      this.closedBy = null;
      return;
    }
    this.open(spec);
  }

  /** Go one level deeper inside the open panel. */
  push(spec: PanelSpec): void {
    if (!this.stack.length) {
      this.open(spec);
      return;
    }
    this.stack = [...this.stack, spec];
  }

  /** Swap the innermost level for another (a choice made in a picker opens what was picked). */
  replace(spec: PanelSpec): void {
    if (!this.stack.length) {
      this.open(spec);
      return;
    }
    const top = this.stack[this.stack.length - 1]!;
    top.onClose?.();
    const next = this.stack.length === 1 ? { ...spec, anchor: spec.anchor ?? top.anchor } : spec;
    this.stack = [...this.stack.slice(0, -1), next];
  }

  /** Counts up each time a half-height sheet should go back to half height, so the song shows
      above it (after an effect is copied: docs/redesign/effects-board.html, frame 3). */
  lowered = $state(0);
  lower(): void {
    this.lowered += 1;
  }

  /** Counts up each time a half-height sheet should drop lower still, while something on the
      song is dragged (docs/redesign/effect-drag-board.html, frames 2 to 4). It stays there
      until it is pulled up or another panel opens. */
  peeked = $state(0);
  peek(): void {
    this.peeked += 1;
  }

  back(): void {
    if (this.stack.length > 1) {
      this.stack[this.stack.length - 1]?.onClose?.();
      this.stack = this.stack.slice(0, -1);
    } else this.close();
  }

  close(reason: CloseReason = 'done', pressedAnchor = false): void {
    if (!this.stack.length) return;
    this.release(reason, pressedAnchor);
  }

  private release(reason: CloseReason, pressedAnchor: boolean): void {
    const anchor = this.root?.anchor ?? null;
    for (const p of this.stack) p.onClose?.();
    anchor?.removeAttribute('data-panel-open');
    this.stack = [];
    this.closedBy = pressedAnchor && anchor ? { anchor, at: performance.now() } : null;
    // Hand the keyboard back to the opener, unless the person pressed somewhere else on purpose.
    if (reason !== 'outside' && anchor?.isConnected) anchor.focus({ preventScroll: true });
  }
}

export const panels = new Panels();
