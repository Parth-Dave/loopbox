export const NOTE_SHORTCUTS = [
  { id: 'pitch', label: 'Play and place a note', keys: '1–8', hint: 'play and place' },
  { id: 'drums', label: 'Play and place a drum hit', keys: '1–9, 0', hint: 'play and place' },
  { id: 'hold', label: 'Hold a note', keys: 'Hold a number key' },
  { id: 'step', label: 'Move a step', keys: '← →', hint: 'step' },
  { id: 'beat', label: 'Move a beat', keys: 'Shift+← →', hint: 'beat' },
  { id: 'page', label: 'Change note page', keys: '[ ]', hint: 'page' },
  { id: 'clear', label: 'Clear the step', keys: '⌫', hint: 'clear' },
  { id: 'record', label: 'Toggle Record', keys: 'R', hint: 'record' },
  { id: 'close', label: 'Close notes', keys: 'Esc', hint: 'close' },
] as const;

export type NotesAction = (typeof NOTE_SHORTCUTS)[number]['id'];
export const noteHints = (drums: boolean): string => NOTE_SHORTCUTS.flatMap((action) =>
  'hint' in action && action.id !== (drums ? 'pitch' : 'drums') ? [action.keys + ' ' + action.hint] : [],
).join(' · ');

export { keyDigit } from '../kit/grid-keys';
export { rowForDigit } from '../core/note-keys';

class NoteKeys {
  focus = $state.raw<{ owner: object; drums: boolean } | null>(null);
  controls = $state.raw<{ owner: object; run: (action: NotesAction) => void } | null>(null);
}

export const noteKeys = new NoteKeys();
