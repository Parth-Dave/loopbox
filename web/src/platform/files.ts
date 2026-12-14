/* Files and the clipboard: saving a song file or a WAV to the device, reading a file the person
   picked, copying a link. Each says whether it worked, so the screen can say so. */

/** Saves a file to the device through the browser's own download. */
export function saveFile(name: string, data: Blob): boolean {
  try {
    const url = URL.createObjectURL(data);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
    return true;
  } catch {
    return false;
  }
}

/** Asks the person to pick a file and reads it as text. Null when the file could not be read; never settles when they cancel. */
export function pickTextFile(accept: string): Promise<{ name: string; text: string } | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.hidden = true;
    // In the page while the chooser is open: a detached input can be collected before Firefox or Safari reports the pick.
    document.body.append(input);
    input.addEventListener('change', () => {
      const file = input.files?.[0];
      input.remove();
      if (!file) return resolve(null);
      file.text().then((text) => resolve({ name: file.name, text }), () => resolve(null));
    });
    // Firefox can report a cancel and then the pick: a cancel only tidies up, and a later pick still opens.
    input.addEventListener('cancel', () => input.remove());
    input.click();
  });
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export async function pasteText(): Promise<string | null> {
  try {
    return await navigator.clipboard.readText();
  } catch {
    return null;
  }
}

/** True where the device has its own share sheet (most phones). */
export function canShare(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.share === 'function';
}

/** Opens the device's share sheet. False when it was closed without sharing or is not offered. */
export async function shareSheet(data: { title?: string; text?: string; url?: string }): Promise<boolean> {
  try {
    await navigator.share(data);
    return true;
  } catch {
    return false;
  }
}
