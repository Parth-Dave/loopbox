/* Hover hints. Desktop only: phones have no hover, so nothing ever depends on a hint.
   They wait a moment, never take a click, and are not panels.
   Use as a Svelte action:  <button use:tip={'New idea (R)'}> */
import { input } from './input.svelte';
import { TIP_DELAY_MS } from './motion';

class Tips {
  current = $state<{ text: string; x: number; y: number; above: boolean } | null>(null);
}
export const tips = new Tips();

export function tip(node: HTMLElement, text: string | undefined) {
  let label = text;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const hide = (): void => {
    clearTimeout(timer);
    tips.current = null;
  };
  const show = (e: PointerEvent): void => {
    if (!label || input.layout !== 'desktop' || e.pointerType !== 'mouse') return;
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (!node.isConnected || !label) return;
      const r = node.getBoundingClientRect();
      const above = r.bottom + 40 > window.innerHeight;
      tips.current = { text: label, x: r.left + r.width / 2, y: above ? r.top - 6 : r.bottom + 6, above };
    }, TIP_DELAY_MS);
  };

  node.addEventListener('pointerenter', show);
  node.addEventListener('pointerleave', hide);
  node.addEventListener('pointerdown', hide);
  return {
    update(next: string | undefined) {
      label = next;
    },
    destroy() {
      hide();
      node.removeEventListener('pointerenter', show);
      node.removeEventListener('pointerleave', hide);
      node.removeEventListener('pointerdown', hide);
    },
  };
}
