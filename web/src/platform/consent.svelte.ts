/* The visitor's answer about analytics cookies (docs/redesign/21-cookie-consent.md), kept in this
   browser as "loopbox.consent". Until it is "yes", the Google tag does not load. The tag itself is
   loaded and stopped by loopboxTag() in index.html, which also reads the answer before the app starts. */

const KEY = 'loopbox.consent';

type Answer = 'yes' | 'no';

function read(): Answer | null {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'yes' || v === 'no' ? v : null;
  } catch {
    return null;
  }
}

class Consent {
  answer = $state<Answer | null>(read());

  /** The question shows until it is answered. An automated browser never loads the tag, so it is not asked. */
  get ask(): boolean {
    return this.answer === null && !navigator.webdriver;
  }

  set(yes: boolean): void {
    this.answer = yes ? 'yes' : 'no';
    try {
      localStorage.setItem(KEY, this.answer);
    } catch {
      /* a private window: the answer lasts for this visit */
    }
    (window as Window & { loopboxTag?: (on: boolean) => void }).loopboxTag?.(yes);
  }
}

export const consent = new Consent();
