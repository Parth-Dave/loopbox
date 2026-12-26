/* Which layout to use. "desktop" needs a wide screen AND a mouse; everything
   else, including tablets, gets the phone layout (docs/redesign/03-ui-kit.md). */

const DESKTOP_QUERY = '(min-width: 900px) and (hover: hover) and (pointer: fine)';

/** A phone on its side: too little height for the stacked phone layout (same query as the shells' CSS). */
const SIDEWAYS_QUERY = '(max-height: 520px) and (orientation: landscape)';

/** A tablet: the phone layout with room for the notes editor under the song (H5). */
const TABLET_QUERY = '(min-width: 700px) and (min-height: 700px)';

class Input {
  layout = $state<'phone' | 'desktop'>('phone');
  /** True when the screen is short and wide. */
  sideways = $state(false);
  /** Phone layout on a big screen: the notes editor docks under the song instead of a sheet. */
  tablet = $state(false);

  /** Start following the screen. Returns a function that stops. */
  watch(): () => void {
    if (typeof matchMedia !== 'function') return () => {};
    const mq = matchMedia(DESKTOP_QUERY);
    const side = matchMedia(SIDEWAYS_QUERY);
    const tab = matchMedia(TABLET_QUERY);
    const update = (): void => {
      this.layout = mq.matches ? 'desktop' : 'phone';
      this.sideways = side.matches;
      this.tablet = !mq.matches && tab.matches;
    };
    update();
    for (const q of [mq, side, tab]) q.addEventListener('change', update);
    return () => {
      for (const q of [mq, side, tab]) q.removeEventListener('change', update);
    };
  }
}

export const input = new Input();
