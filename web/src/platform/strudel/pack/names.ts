/* Everything the Loopbox pack adds to Strudel, by name. Plain data, so the code reader and the
   Code view can use it without loading any sound. functions.ts and audio/index.ts make them real. */

/** Changes to a pattern, made of ordinary steps or needing a voice that moves inside a note. */
const functions = [
  /** swell(a, b, bars): the level goes from a to b (0 to 1) over `bars` cycles, then starts over. */
  'swell',
  /** sweeplp(hzA, hzB, bars), sweephp(hzA, hzB, bars): a low-pass or high-pass filter that moves over `bars`. */
  'sweeplp', 'sweephp',
  /** tapestop(amount, a, b, bars): slows and lowers the music like a stopping tape, from progress a to b. */
  'tapestop',
  /** wide(amount): a wavering copy on each side. */
  'wide',
  /** strum(order, amount): the notes of a chord in turn ("up", "down", "updown") inside the step. */
  'strum',
  /** rake(amount): a hand across the strings: the notes of a chord up to 30 ms apart, low to high. */
  'rake',
  /** pump(depth, perBar): the level dips on each beat and comes back. */
  'pump',
  /** inkey("A1:minor"): turns bare `n` numbers into notes of that key and leaves notes alone. */
  'inkey',
];

/** Settings of the pack's own sounds, all from 0 to 1 (hiss: "white", "pink" or "brown"). */
const controls = [
  /** Drums. tune: pitch. tail: length. tone: dark to bright. */
  'tune', 'tail', 'tone',
  /** Kick. punch: how hard it starts. zap: how slowly the pitch falls. thump: how far it falls. */
  'punch', 'zap', 'thump',
  /** Snare. body: loudness of the thump under the noise. bodytune: its pitch. hiss: the noise's colour. */
  'body', 'bodytune', 'hiss',
  /** Clap. sharp: how narrow a slice of noise. */
  'sharp',
  /** Piano and guitar. strike: soft to hard. damp: ringing to muted. pluck: where the string is picked. */
  'strike', 'damp', 'pluck',
];

/** The drums of .bank("loopbox"), by the names s("...") uses. */
export const PACK_DRUMS = ['kick', 'snare', 'clap', 'hat', 'ohat', 'tomlo', 'tommid', 'tomhi', 'rim', 'crash', 'ride', 'shaker'];

/** loopbox_rise rushes up over its note; .begin(.5).end(1) plays the second half of the rush. */
const sounds = ['loopbox_piano', 'loopbox_guitar', 'loopbox_dust', 'loopbox_rise', ...PACK_DRUMS.map((row) => `loopbox_${row}`)];

export const PACK: { functions: string[]; controls: string[]; sounds: string[] } = { functions, controls, sounds };
