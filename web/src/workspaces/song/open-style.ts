import { panels, type PanelSpec } from '../../kit/panels.svelte';
import { input } from '../../kit/input.svelte';
import type { Meter } from '../../core/song/meter';

export function openStylePicker(options: { mode?: 'new' | 'change'; meter?: Meter; home?: boolean; nest?: boolean; anchor?: HTMLElement } = {}): void {
  const { mode = 'new', meter, home, nest, anchor } = options;
  void import('./StylePicker.svelte').then(({ default: StylePicker }) => {
    const spec: PanelSpec = {
      id: 'styles', title: mode === 'new' ? 'Start a song' : 'Style', component: StylePicker, size: 'wide', startAtTop: true,
      props: { mode, meter, home }, ...(input.layout === 'phone' ? { anchor } : {}),
    };
    if (nest && input.layout === 'phone') panels.push(spec);
    else panels.open(spec);
  });
}
