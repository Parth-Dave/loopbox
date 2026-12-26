/* Curated one-bar Strudel patterns offered in the block code panel.
   Plain data only: core never imports the code reader or the sound engine.
   Every pattern here is checked by tests/unit/strudel-starters.test.ts. */

export interface StrudelStarter {
  id: string;
  name: string;
  hint: string;
  kind: 'drums' | 'notes' | 'both';
  code: string;
}

export const STRUDEL_STARTERS: StrudelStarter[] = [
  {
    id: 'strudel-four-floor',
    name: 'Four on the floor',
    hint: 'A kick on every beat with offbeat hats stacked in a second lane of the same line.',
    kind: 'drums',
    code: 's("bd*4, ~ hh*4")',
  },
  {
    id: 'strudel-euclid',
    name: 'Euclid 3-8',
    hint: 'Three evenly spread kicks across eight steps make a classic syncopated pulse.',
    kind: 'drums',
    code: 's("bd(3,8)")',
  },
  {
    id: 'strudel-alternate',
    name: 'Alternating backbeat',
    hint: 'Angle brackets switch snare and clap every bar while the kick and hats hold steady.',
    kind: 'drums',
    code: 's("bd <sd cp> hh*4")',
  },
  {
    id: 'strudel-struct',
    name: 'Struct kick',
    hint: 'One kick reshaped by an x-and-rest grid gives a broken, skipping beat.',
    kind: 'drums',
    code: 's("bd").struct("x ~ ~ x ~ x ~ x")',
  },
  {
    id: 'strudel-mask',
    name: 'Masked groove',
    hint: 'A mask grid switches the full groove on and off step by step.',
    kind: 'drums',
    code: 's("bd*4, hh*8, cp ~ ~ ~").mask("x ~ x x ~ x x ~")',
  },
  {
    id: 'strudel-every-rev',
    name: 'Every 4th reversed',
    hint: 'The loop plays forwards for three bars, then flips backwards on the fourth.',
    kind: 'drums',
    code: 's("bd ~ sd hh ~ sd hh cp").every(4, rev)',
  },
  {
    id: 'strudel-jux',
    name: 'Jux stereo bounce',
    hint: 'The groove plays on the left and its reverse echoes on the right for a wide stereo bounce.',
    kind: 'drums',
    code: 's("bd ~ sd ~ hh ~ cp ~").jux(rev)',
  },
  {
    id: 'strudel-tapestop',
    name: 'Tape stop',
    hint: 'Over two bars the music slows and drops in pitch like a tape machine powering down.',
    kind: 'drums',
    code: 's("bd sd hh cp").tapestop(0.6, 0, 1, 2)',
  },
  {
    id: 'strudel-wide',
    name: 'Wide stereo groove',
    hint: 'Adds a wavering copy on each side so the beat moves around your head.',
    kind: 'drums',
    code: 's("bd ~ hh sd ~ hh bd cp").wide(0.65)',
  },
  {
    id: 'strudel-speed',
    name: 'Pitched drum hit',
    hint: 'Slowing a drum hit with speed lowers its pitch for a deeper, heavier thump.',
    kind: 'drums',
    code: 's("bd ~ sd ~ bd bd sd ~").speed(0.75)',
  },
  {
    id: 'strudel-echo-clap',
    name: 'Echo clap',
    hint: 'A single clap repeats as a dotted echo over the steady kick and hats.',
    kind: 'drums',
    code: 's("bd*4, ~ hh*4, cp ~ ~ ~").delay(0.4).delaytime(0.25).delayfeedback(0.5)',
  },
  {
    id: 'strudel-phaser-hats',
    name: 'Phaser hats',
    hint: 'A sweeping phaser makes a straight run of eighth-note hats swirl.',
    kind: 'drums',
    code: 's("hh*8").phaserrate(2).phaserdepth(0.6)',
  },
  {
    id: 'strudel-scale-melody',
    name: 'Minor scale riff',
    hint: 'Numbers climb a scale and the scale setting turns them into notes in A minor.',
    kind: 'notes',
    code: 'n("0 2 4 7 4 2 0 2").scale("A1:minor")',
  },
  {
    id: 'strudel-chords',
    name: 'Chord stabs',
    hint: 'Commas inside brackets stack notes into chords, here a short minor progression.',
    kind: 'notes',
    code: 'note("[c3,e3,g3] ~ [c3,e3,g3] ~ [a2,c3,e3] ~ [f2,a2,c3] ~").room(0.35)',
  },
  {
    id: 'strudel-chop',
    name: 'Tremolo chop loop',
    hint: 'Tremolo chops held chords into fast rhythmic pulses.',
    kind: 'notes',
    code: 'note("[c4,e4,g4] [c4,e4,g4] [a3,c4,e4] [a3,c4,e4]").clip(0.5).tremolo(8).tremolodepth(0.8)',
  },
  {
    id: 'strudel-sweeplp',
    name: 'Filter sweep pad',
    hint: 'A low-pass filter slowly opens over a two-chord pad played across two bars.',
    kind: 'notes',
    code: 'note("[c3,e3,g3] [a2,c3,e3]").slow(2).sweeplp(300, 2400, 4)',
  },
  {
    id: 'strudel-swell',
    name: 'Swell pad',
    hint: 'The pad fades up from quiet to full over four bars, then starts again.',
    kind: 'notes',
    code: 'note("[c3,e3,g3] [a2,c3,e3]").slow(2).swell(0.4, 1, 4)',
  },
  {
    id: 'strudel-strum',
    name: 'Strummed chords',
    hint: 'Strum rolls each chord note by note from low to high like a hand across strings.',
    kind: 'notes',
    code: 'note("[c4,e4,g4] ~ [a3,c4,e4] ~ [f3,a3,c4] ~ [g3,b3,d4] ~").strum("up", 0.6)',
  },
  {
    id: 'strudel-pump',
    name: 'Pumping bass',
    hint: 'Pump dips the volume four times a bar for a pulsing, side-chained feel.',
    kind: 'notes',
    code: 'note("c2 ~ c2 c2 ~ c2 ~ c2").pump(0.7, 4)',
  },
  {
    id: 'strudel-inkey',
    name: 'In-key numbers',
    hint: 'Bare numbers are read as scale steps in the key you give inkey.',
    kind: 'notes',
    code: 'n("0 2 4 5 7 4 2 0").inkey("A1:minor")',
  },
  {
    id: 'strudel-rake',
    name: 'Raked chord',
    hint: 'Rake brushes the notes of each chord a few milliseconds apart, low to high.',
    kind: 'notes',
    code: 'note("[c3,e3,g3] ~ [a2,c3,e3] ~").rake(0.8)',
  },
];
