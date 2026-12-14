/* Where the app is: the home page at "/", the Studio at "/studio", Learn at "/learn", and the
   builders' pages by hash. Moving between them changes the address without loading the page again (H6),
   so the paper, the messages and the sound stay as they are. */

class Route {
  path = $state(typeof location === 'undefined' ? '/' : location.pathname);
  hash = $state(typeof location === 'undefined' ? '' : location.hash);

  /** Go to a path inside the app. */
  go(path: string): void {
    const [pathname = '/', search = ''] = path.split('?');
    if (pathname === this.path && !this.hash && !search) return;
    history.pushState(null, '', path);
    this.path = pathname;
    this.hash = '';
    window.scrollTo(0, 0);
  }

  /** Start following Back, Forward and hash changes. Returns a function that stops. */
  watch(onChange?: () => void): () => void {
    const update = (): void => {
      this.path = location.pathname;
      this.hash = location.hash;
      onChange?.();
    };
    window.addEventListener('popstate', update);
    window.addEventListener('hashchange', update);
    return () => {
      window.removeEventListener('popstate', update);
      window.removeEventListener('hashchange', update);
    };
  }
}

export const route = new Route();

/** For an in-app link: a plain press moves inside the app; a press with a modifier key opens it the usual way. */
export function inApp(node: HTMLAnchorElement): { destroy(): void } {
  const press = (e: MouseEvent): void => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const url = new URL(node.href, location.href);
    if (url.origin !== location.origin) return;
    e.preventDefault();
    route.go(url.pathname + url.search);
  };
  node.addEventListener('click', press);
  return { destroy: () => node.removeEventListener('click', press) };
}
