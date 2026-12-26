/* Patterns & Strudel lessons (TASK-022): mini-notation, brackets and holds, Euclidean rhythms,
   pattern transformations, and chance/alternation across cycles — hands-on through real Block.code
   on lesson songs played by the lesson's own Strudel session. Existing 41 lessons untouched. */
import { blockAt, setBlockCode, trackById } from '../../core/song/actions';
import type { Song } from '../../core/song/types';
import { applyPatternMove } from '../../core/strudel';
import { info } from './outline';
import { beat, goal, song, T } from './songs';
import { eventsInCycle, isDrumName, setTrackPattern, soundCount, trackPattern } from '../pattern-tools';
import type { Lesson, Question, Rng } from './types';

const KIT4 = ['hat', 'snare', 'kick', 'clap'];

/** A lesson song with one block covering `bars` bars so multi-cycle patterns evolve bar to bar. */
function baseSong(bars = 1, bpm = 100): Song {
  return song({ bpm, key: 9, scale: 'minor', grid: 16, bars }, [
    { id: 'drums', rows: KIT4, block: beat(16 * bars, { kick: [0], hat: [0] }, KIT4) },
  ]);
}

function withCode(base: Song, trackId: string, code: string): Song {
  const t = trackById(base, trackId);
  const b = t ? (blockAt(t, 0) ?? t.blocks[0]) : undefined;
  return b ? setBlockCode(base, trackId, b.id, code) : base;
}

/** Choice question helper with shuffled options; always satisfies validAsk for every seed. */
function choiceQ(opts: {
  kind: string;
  prompt: string;
  right: string;
  wrongs: string[];
  hint: string;
  answer: string;
  why: string;
  clipSong?: Song;
}): (d: number, rng: Rng) => Question {
  return (_d, rng) => {
    const options = [opts.right, ...opts.wrongs.slice(0, 3)];
    // One shared rotation offset is a pure bijection: never duplicates options.
    const shift = Math.floor(rng() * options.length);
    const rotated = options.map((_, i) => options[(i + shift) % options.length]!);
    const dedup: string[] = [];
    for (const o of rotated) if (!dedup.includes(o)) dedup.push(o);
    return {
      kind: opts.kind,
      prompt: opts.prompt,
      clips: [{ label: 'Hear a beat', song: opts.clipSong ?? baseSong(1, 100) }],
      ask: { kind: 'choice', options: dedup, correct: dedup.indexOf(opts.right) },
      hint: opts.hint,
      answer: opts.answer,
      why: opts.why,
    };
  };
}

/* ---------- 1. Rhythm in words (mini-notation basics) ---------- */

const wStart = withCode(baseSong(1), T.drums, 's("bd ~ ~ ~")');
const wTarget = 's("bd*4, ~ sd ~ sd, hh*8")';

const strudelWords: Lesson = {
  ...info('strudel-words'),
  listen: {
    title: 'A drum loop written as words',
    text: [
      'Strudel can write a drum loop as letters inside quotes: **s("bd ~ sd ~")**. `bd` is kick, `sd` is snare and `hh` is hi-hat.',
      'In [[mini-notation]], a space moves to the next slot and `~` is a [[rest]]. One pass through the quotes is one [[cycle]].',
    ],
    song: withCode(baseSong(1), T.drums, 's("bd ~ sd ~, hh hh hh hh")'),
    parts: [{ part: 'strudel', track: T.drums, tokens: ['bd', 'sd', 'hh', '~'] }],
  },
  learn: {
    title: 'Stars repeat, commas layer',
    text: [
      'A star with a number repeats a sound inside its space: `hh*8` is eight even hi-hats. Writing `hh*8` beats typing `hh` eight times.',
      'A comma `,` starts a new lane that plays **at the same time**. `bd*4, hh*8` puts four kicks and eight hats together.',
    ],
    song: withCode(baseSong(1), T.drums, 's("bd ~ sd ~")'),
    examples: [
      { label: 'Plain', song: withCode(baseSong(1), T.drums, 's("bd ~ sd ~")') },
      { label: 'Stars & layers', song: withCode(baseSong(1), T.drums, 's("bd*2, ~ hh*4, ~ ~ cp*2")') },
    ],
    parts: [{ part: 'strudel', track: T.drums, tokens: ['bd', 'sd', 'hh', 'cp', '~', '*4', '*8'] }],
  },
  try: {
    title: 'Write your own groove line',
    text: ['Edit the quotes (or tap tokens to append to them). Valid code plays right away; a mistake keeps the last good beat playing.'],
    song: wStart,
    parts: [{ part: 'strudel', track: T.drums, tokens: ['bd', 'sd', 'hh', '~', '*4', '*8'] }],
    goals: [
      goal('At least 4 kick (bd) hits in cycle 1', (s) => soundCount(trackPattern(s, T.drums), 'bd', 'kick', 1) >= 4, (s) => setTrackPattern(s, T.drums, 's("bd*4")')),
      goal('Snare (sd) on beats 2 and 4 (positions 1/4 and 3/4)', (s) => {
        const ev = eventsInCycle(trackPattern(s, T.drums), 0).filter((e) => isDrumName(e.s, 'sd', 'snare'));
        return ev.some((e) => Math.abs(e.begin - 0.25) < 0.02) && ev.some((e) => Math.abs(e.begin - 0.75) < 0.02);
      }, () => withCode(baseSong(1), T.drums, 's("bd*4, ~ sd ~ sd")')),
      goal('At least 8 hi-hats (hh) in cycle 1 — stars count too', (s) => soundCount(trackPattern(s, T.drums), 'hh', 'hh', 1) >= 8, () => withCode(baseSong(1), T.drums, wTarget)),
    ],
  },
  check: [
    choiceQ({
      kind: 'Mini-notation',
      prompt: 'What does “~” mean inside “s("bd ~ sd ~")”?',
      right: 'A rest (silence that still takes a slot)',
      wrongs: ['A roll or fill', 'Double speed', 'Repeat the last note forever'],
      hint: 'Think of the gaps in a step grid.',
      answer: 'A rest',
      why: 'Every letter or ~ takes one slot in the pattern; ~ leaves that slot silent.',
    }),
    choiceQ({
      kind: 'Repeats',
      prompt: 'Which pattern plays four hi-hats evenly in one cycle?',
      right: 's("hh*4")',
      wrongs: ['s("hh + 4")', 's("~ ~ hh hh")', 's("hh@4")'],
      hint: 'The star repeats a token a set number of times.',
      answer: 's("hh*4")',
      why: '*4 repeats hh four times evenly across the cycle.',
    }),
    choiceQ({
      kind: 'Layers',
      prompt: 'What does the comma do in “s("bd*4, hh*8")”?',
      right: 'Plays the two lanes at the same time',
      wrongs: ['Plays hats after kicks', 'Stops the loop', 'Swaps kick and hat sounds'],
      hint: 'Picture two rows of a drum grid.',
      answer: 'Layers',
      why: 'A comma separates parallel lanes inside one mini-notation string.',
    }),
  ],
  practice: {
    label: 'Mini-notation choices',
    makers: [
      choiceQ({
        kind: 'Mini-notation',
        prompt: 'Which code gives four kicks and a rest-heavy groove with hats on every eighth?',
        right: 's("bd*4, hh*8")',
        wrongs: ['s("bd, hh")', 's("bd*4 ~ hh")', 's("<bd hh>")'],
        hint: 'Comma stacks lanes; stars repeat.',
        answer: 's("bd*4, hh*8")',
        why: 'The comma runs four kicks and eight hats side by side.',
      }),
    ],
  },
  learned: ['Mini-notation: ~ rest, *n repeat, comma layer', 'Patterns play live straight from quotes'],
  studio: 'Block menu → Strudel code (or Notes header → Code) uses this exact mini-notation inside s("...") and note("...").',
  readMore: [
    'Strudel mini-notation is compact on purpose: once you see a rhythm as words, changing one letter changes the whole groove.',
    'On the Studio side, a block written as code keeps its step pattern so Back to steps can return to the grid.',
  ],
};

/* ---------- 2. Brackets and holds ---------- */

const gStart = withCode(baseSong(1), T.drums, 's("bd sd, hh hh hh hh")');
const gTarget1 = 's("bd ~ sd ~, [hh hh] [hh hh] [hh hh] [hh hh]")';
const gTarget2 = 's("bd@2 ~ sd ~, [hh hh] [hh hh] [hh hh] [hh hh]")';

const strudelGroups: Lesson = {
  ...info('strudel-groups'),
  listen: {
    title: 'Fitting more inside one step',
    text: [
      'Square brackets tighten what is inside them: `[hh hh]` squeezes two hi-hats into the space of one letter (`[[subgroup]]`).',
      'Listen to straight hats first, then brackets that double them.',
    ],
    song: withCode(baseSong(1), T.drums, 's("bd ~ sd ~, hh hh hh hh")'),
    parts: [{ part: 'strudel', track: T.drums, tokens: ['[hh hh]', '~'] }],
  },
  learn: {
    title: 'Brackets for groups, @ for holds',
    text: [
      'Compare four plain hats with four bracketed groups: the second plays eight hats in the same four slots.',
      'Add `@2` after a sound (`bd@2`) to hold it longer — to stretch across two slots instead of one.',
    ],
    song: gStart,
    examples: [
      { label: 'Straight', song: withCode(baseSong(1), T.drums, 's("bd ~ sd ~, hh hh hh hh")') },
      { label: 'Brackets & hold', song: withCode(baseSong(1), T.drums, 's("bd@2 ~ sd ~, [hh hh] [hh hh] [hh hh] [hh hh]")') },
    ],
    parts: [{ part: 'strudel', track: T.drums, tokens: ['[hh hh]', '[sd hh]', '@2', '~'] }],
  },
  try: {
    title: 'Pack hats and hold a kick',
    text: ['Use brackets for busier hats and `@2` for a longer kick. Show me builds them one goal at a time.'],
    song: gStart,
    parts: [{ part: 'strudel', track: T.drums, tokens: ['[hh hh]', '@2', 'sd', '~'] }],
    goals: [
      goal('At least 8 hi-hat hits in cycle 1', (s) => soundCount(trackPattern(s, T.drums), 'hh', 'hh', 1) >= 8, () => withCode(baseSong(1), T.drums, gTarget1)),
      goal('At least one note held for a full slot or more (@2)', (s) => {
        const ev = eventsInCycle(trackPattern(s, T.drums), 0);
        return ev.some((e) => e.end - e.begin >= 0.11);
      }, () => withCode(baseSong(1), T.drums, gTarget2)),
    ],
  },
  check: [
    choiceQ({
      kind: 'Groups',
      prompt: 'What does “[hh hh]” do inside four steps?',
      right: 'Two hats in the space of one step',
      wrongs: ['One hat held for four steps', 'Silence between hats', 'Plays hats only on bar 2'],
      hint: 'Brackets group letters into one slot of their parent.',
      answer: 'Tighten',
      why: 'Brackets fit their whole group into one slot of the enclosing pattern.',
    }),
    choiceQ({
      kind: 'Holds',
      prompt: 'Which symbol stretches a note longer in mini-notation?',
      right: '@ (as in bd@2)',
      wrongs: ['? (as in bd?2)', ', (as in bd,2)', '; (as in bd;2)'],
      hint: 'It is followed by a weight or length number.',
      answer: '@ (hold)',
      why: '@ elongates a note by the weight that follows it.',
    }),
  ],
  practice: {
    label: 'Brackets & holds',
    makers: [
      choiceQ({
        kind: 'Groups',
        prompt: 'How many hi-hat hits sound in one cycle of “s("[hh hh] [hh hh]")”?',
        right: '4',
        wrongs: ['2', '8', '16'],
        hint: 'Two bracket groups, two hats in each.',
        answer: '4 hats',
        why: 'Each [hh hh] makes two onsets; two groups make four.',
      }),
    ],
  },
  learned: ['[a b] subgroups fit more events into one slot', '@n holds a note across n slots'],
  studio: 'Mini-notation brackets and @ weights also work in Studio block Strudel code (validated by the sandbox).',
  readMore: [
    'Grouping is how Strudel builds rolls and flams without needing a finer grid: the brackets do the subdivision locally.',
    'Combine brackets with repeats like [hh hh]*4 for rolling fills inside one bar.',
  ],
};

/* ---------- 3. Evenly spread (Euclidean & struct) ---------- */

const eStart = withCode(baseSong(1), T.drums, 's("bd*4")');
const eT1 = 's("bd(3,8)")';
const eT2 = 's("bd(3,8), hh(7,16)")';

const strudelEuclid: Lesson = {
  ...info('strudel-euclid'),
  listen: {
    title: 'Three kicks, evenly spread',
    text: [
      'Four kicks on every beat are square. Three kicks spread evenly over eight steps make a bouncing [[euclidean rhythm]]: `bd(3,8)`.',
      'Hear a straight four-floor turn into a Euclidean pulse.',
    ],
    song: eStart,
    examples: [
      { label: 'Square 4', song: withCode(baseSong(1), T.drums, 's("bd*4")') },
      { label: 'Euclid 3 in 8', song: withCode(baseSong(1), T.drums, eT1) },
    ],
    parts: [{ part: 'strudel', track: T.drums, tokens: ['bd(3,8)', 'bd(5,8)', 'hh(7,16)'] }],
  },
  learn: {
    title: 'The two numbers in (hits, steps)',
    text: [
      'In `bd(3,8)`, the **3** is how many hits you want and the **8** is how many steps to spread them over.',
      'You can also reshape a pattern from outside with `.struct("x ~ x ~")` — `x` marks a slot where a note lands. Try the Euclid 3:8 or Shape move chips below.',
    ],
    song: withCode(baseSong(1), T.drums, 's("bd(5,16), hh*16")'),
    parts: [{ part: 'strudel', track: T.drums, tokens: ['bd(3,8)', 'bd(5,8)'], moves: ['euclid38', 'struct'] }],
  },
  try: {
    title: 'Build a polyrhythm with layers',
    text: ['Start from plain kicks, make a Euclidean kick line, then add a busy hat layer with a comma.'],
    song: eStart,
    parts: [{ part: 'strudel', track: T.drums, tokens: ['bd(3,8)', 'hh(7,16)', ', '], moves: ['euclid38', 'euclid58'] }],
    goals: [
      goal('3 kick (bd) hits spread with Euclidean brackets or euclid()', (s) => {
        const c = trackPattern(s, T.drums);
        const uses = /s\("[^"]*\(\d+\s*,\s*\d+\)/.test(c) || c.includes('.euclid(');
        return uses && soundCount(c, 'bd', 'kick', 1) === 3;
      }, () => withCode(baseSong(1), T.drums, eT1)),
      goal('Keep the 3 kicks and add at least 6 hi-hats (hh) in the same cycle', (s) => {
        const c = trackPattern(s, T.drums);
        return soundCount(c, 'bd', 'kick', 1) === 3 && soundCount(c, 'hh', 'hh', 1) >= 6;
      }, () => withCode(baseSong(1), T.drums, eT2)),
    ],
  },
  check: [
    choiceQ({
      kind: 'Euclid',
      prompt: 'In “s("bd(3,8)")”, what do 3 and 8 mean?',
      right: '3 hits spread over 8 steps',
      wrongs: ['3 bars of 8 beats', '8 hits in 3 steps', 'Play on beat 3 and beat 8'],
      hint: 'Hits first, then total slots.',
      answer: '3 over 8',
      why: 'Euclidean notation is always (number of hits, number of steps).',
    }),
    choiceQ({
      kind: 'Euclid sound',
      prompt: 'Why do Euclidean rhythms groove well with one repeating pattern?',
      right: 'Hits land unevenly yet feel balanced, not just on beats 1 and 3',
      wrongs: ['They only play once per song', 'They turn off the metronome', 'They double the song speed'],
      hint: 'Listen to where the off-centre kicks sit.',
      answer: 'Balanced asymmetry',
      why: 'Spreading k hits as evenly as possible over n slots creates syncopation without randomness.',
    }),
  ],
  practice: {
    label: 'Euclidean rhythms',
    makers: [
      choiceQ({
        kind: 'Euclid count',
        prompt: 'How many kicks play in one cycle of “s("bd(5,8)")”?',
        right: '5',
        wrongs: ['8', '3', '40'],
        hint: 'First number = hits.',
        answer: '5 kicks',
        why: 'The first number in (5,8) is the number of hits per cycle.',
      }),
    ],
  },
  learned: ['(hits, steps) euclidean rhythms', 'Layering rhythms with commas and struct()'],
  studio: 'In Studio block code try s("bd(3,8), hh*8") or Pattern moves → Euclid 3:8 and Shape (struct).',
  readMore: [
    'Euclidean patterns appear in music worldwide — son clave is (3,8) or (5,16) depending on how you count it.',
    'If your kick moves inside code, its step grid stays saved until you go Back to steps.',
  ],
};

/* ---------- 4. Fast, reverse, stereo (transformations) ---------- */

const shStart = withCode(baseSong(1), T.drums, 's("bd ~ sd ~, hh*4")');

const strudelShapes: Lesson = {
  ...info('strudel-shapes'),
  listen: {
    title: 'A pattern is something you transform',
    text: [
      'In Strudel a pattern is not a fixed grid of squares — it is a recipe over time. A [[transform]] takes a pattern and returns a new one.',
      'Listen to a loop double in speed without changing its pitch (`fast(2)`).',
    ],
    song: shStart,
    examples: [
      { label: 'Original', song: shStart },
      { label: 'fast(2)', song: withCode(baseSong(1), T.drums, '(s("bd ~ sd ~, hh*4")).fast(2)') },
    ],
    parts: [{ part: 'strudel', track: T.drums, moves: ['fast2', 'slow2', 'rev'] }],
  },
  learn: {
    title: 'Chaining moves with dots',
    text: [
      'You can chain transformations with dots: `(s("bd ~ sd ~")).rev()` flips the pattern, then `.fast(2)` speeds it up — order changes the result.',
      'Tap the moves below to wrap your pattern and watch the three-cycle preview change shape.',
    ],
    song: shStart,
    parts: [{ part: 'strudel', track: T.drums, moves: ['rev', 'fast2', 'slow2', 'ply2', 'palindrome'] }],
  },
  try: {
    title: 'Stack three transformations',
    text: ['Tap the move chips (Double, Reverse, Stereo flip) or type the dot-methods yourself. Each goal ticks when its move is in your code.'],
    song: shStart,
    parts: [{ part: 'strudel', track: T.drums, moves: ['fast2', 'rev', 'jux'] }],
    goals: [
      goal('Code contains a .fast(2) speed-up', (s) => trackPattern(s, T.drums).includes('.fast('), (s) => setTrackPattern(s, T.drums, applyPatternMove(trackPattern(s, T.drums), 'fast2'))),
      goal('Code also chains .rev() reverse', (s) => trackPattern(s, T.drums).includes('.rev()'), (s) => setTrackPattern(s, T.drums, applyPatternMove(trackPattern(s, T.drums), 'rev'))),
      goal('Code adds jux(rev) stereo flip', (s) => trackPattern(s, T.drums).includes('jux(rev)'), (s) => setTrackPattern(s, T.drums, applyPatternMove(trackPattern(s, T.drums), 'jux'))),
    ],
  },
  check: [
    choiceQ({
      kind: 'Transforms',
      prompt: 'What does “.rev()” do to a drum pattern?',
      right: 'Reverses event order inside the cycle',
      wrongs: ['Mutes every other hit', 'Changes tempo of the whole song', 'Swaps kick to bass'],
      hint: 'rev is short for reverse.',
      answer: 'Reverses',
      why: 'rev mirrors positions inside the cycle while keeping the sounds.',
    }),
    choiceQ({
      kind: 'Stereo',
      prompt: 'What does “.jux(rev)” do?',
      right: 'Plays normal on one side and reversed on the other',
      wrongs: ['Plays kick only on Mondays', 'Replaces drums with chords', 'Doubles volume'],
      hint: 'jux is short for juxtapose — side by side.',
      answer: 'Stereo contrast',
      why: 'jux splits the pattern across the stereo field with a transformation on one side.',
    }),
  ],
  practice: {
    label: 'Pattern moves',
    makers: [
      choiceQ({
        kind: 'Speed',
        prompt: 'Which method plays a pattern at twice the speed?',
        right: '.fast(2)',
        wrongs: ['.slow(2)', '.rev()', '.gain(2)'],
        hint: 'gain changes loudness, not time.',
        answer: '.fast(2)',
        why: 'fast() compresses time; slow() stretches it.',
      }),
    ],
  },
  learned: ['Transformations: fast, slow, ply, rev, palindrome', 'Chain moves with dots; jux(rev) spreads stereo'],
  studio: 'Studio Pattern moves apply these exact dot-methods to a block (wrapping the previous pattern so moves compose).',
  readMore: [
    'Because transformations return patterns, you can chain as many as you like: s("bd sd").fast(2).rev() is a brand-new groove.',
    'Transformations change events without touching the block’s saved steps, so Back to steps is always safe.',
  ],
};

/* ---------- 5. Chance and change across cycles ---------- */

const chTarget1 = 's("bd ~ <sd cp> ~")';

const strudelChance: Lesson = {
  ...info('strudel-chance'),
  listen: {
    title: 'A loop that does not repeat identically',
    text: [
      'Inside `<a b>` mini-notation alternates what plays on each [[cycle]]: bar 1 gets `a`, bar 2 gets `b`, bar 3 gets `a` again. That is [[alternation]].',
      'This lesson uses a two-bar block so the pattern’s cycles advance with the bars. Watch the preview rows: C1 has one sound on beat 2, C2 has another.',
    ],
    song: withCode(baseSong(2), T.drums, chTarget1),
    parts: [{ part: 'strudel', track: T.drums, tokens: ['<sd cp>', '<hh oh>'] }],
  },
  learn: {
    title: 'Chance makes a loop breathe',
    text: [
      'Alternation repeats predictably every two bars. For surprises use [[chance]]: `.degradeBy(0.25)` drops about a quarter of the events each time.',
      'Look at the three preview rows: after adding degradeBy, the three cycles will not have the exact same dots.',
    ],
    song: withCode(baseSong(2), T.drums, '(s("bd*4, hh*8")).degradeBy(0.25)'),
    parts: [{ part: 'strudel', track: T.drums, moves: ['degrade'], tokens: ['<sd cp>'] }],
  },
  try: {
    title: 'Alternation plus chance',
    text: ['First make two sounds take turns with `<...>` on this two-bar block, then add chance on top.'],
    song: withCode(baseSong(2), T.drums, 's("bd ~ sd ~")'),
    parts: [{ part: 'strudel', track: T.drums, tokens: ['<sd cp>', '<hh oh>'], moves: ['degrade'] }],
    goals: [
      goal('Use <angle brackets> for alternation (like <sd cp>)', (s) => trackPattern(s, T.drums).includes('<') && trackPattern(s, T.drums).includes('>'), () => withCode(baseSong(2), T.drums, chTarget1)),
      goal('Add chance with degradeBy(...) or ? inside the quotes', (s) => { const c = trackPattern(s, T.drums); return c.includes('degradeBy(') || c.includes('?'); }, (s) => {
        const c = trackPattern(s, T.drums);
        if (c.includes('degradeBy(')) return s;
        return setTrackPattern(s, T.drums, `(${c})\n  .degradeBy(0.2)`);
      }),
    ],
  },
  check: [
    choiceQ({
      kind: 'Cycles',
      prompt: 'In a two-bar loop with “s("<bd sd> ~")”, what plays on bar 1 and bar 2?',
      right: 'Bar 1: bd, Bar 2: sd',
      wrongs: ['Bar 1: bd and sd, Bar 2: silence', 'Bar 1: silence, Bar 2: bd', 'Both bars identical'],
      hint: 'Angle brackets pick one option per cycle.',
      answer: 'bd then sd',
      why: '<bd sd> advances one choice per cycle.',
    }),
    choiceQ({
      kind: 'Chance',
      prompt: 'What does “.degradeBy(0.25)” do?',
      right: 'Gives each event roughly a 25% chance of dropping out',
      wrongs: ['Slows the song by 25%', 'Lowers volume by 25% dB', 'Deletes every fourth bar permanently'],
      hint: 'degrade means dropping events, not making them quieter here.',
      answer: 'Drops 25%',
      why: 'degradeBy throws away a fraction of events per query, making organic variation.',
    }),
  ],
  practice: {
    label: 'Cycles & chance',
    makers: [
      choiceQ({
        kind: 'Alternation',
        prompt: 'Which mini-notation alternates snare and clap every bar while kick stays on every beat?',
        right: 's("bd*4, <sd cp>")',
        wrongs: ['s("bd*4, [sd cp]")', 's("bd*4, sd@cp")', 's("bd*4 ~ sd")'],
        hint: 'Angle brackets alternate per cycle; square brackets tighten within one cycle.',
        answer: 's("bd*4, <sd cp>")',
        why: '<sd cp> switches between sd and cp each cycle.',
      }),
    ],
  },
  learned: ['<a b> alternates across cycles', 'degradeBy adds chance so loops breathe'],
  studio: 'Try <sd cp> inside a 2-bar block in Studio Code view, or apply Pattern moves → Chance 75%.',
  readMore: [
    'Most Strudel music lives across cycles rather than inside one fixed bar: alternation and chance are why two bars never sound machine-stiff.',
    'Loopbox plays a multi-bar block’s cycles in order from the block’s first bar.',
  ],
};

/* ---------- 6. Project: Your pattern loop ---------- */

const pStart = withCode(baseSong(2, 112), T.drums, 's("bd*4")');
const pMid = withCode(baseSong(2, 112), T.drums, 's("bd ~ sd ~, hh*8")');

const strudelGroove: Lesson = {
  ...info('strudel-groove'),
  listen: {
    title: 'A two-bar pattern loop with character',
    text: [
      'Here is a two-bar groove written in one Strudel line: kick and hats as steady layers, and `<sd cp>` changing between snare and clap each bar.',
      'Press Play, watch the preview and hear it turn around every second bar.',
    ],
    song: withCode(baseSong(2, 112), T.drums, 's("bd ~ <sd cp> ~, hh*8")'),
    parts: [{ part: 'strudel', track: T.drums, tokens: ['bd', 'sd', 'hh', '~'], moves: ['rev', 'fast2'] }],
  },
  learn: {
    title: 'Recipe for your project',
    text: [
      'A strong pattern loop needs three things: **a pulse** (kick), **an answer** (snare or clap) and **movement** (hats, layers or a transform).',
      'On the Try page, build your own groove and finish it with one transformation move — then Save it to My songs and open it in Studio.',
    ],
    song: withCode(baseSong(2, 112), T.drums, 's("bd*2, ~ sd ~ ~, hh*8")'),
    examples: [
      { label: 'Simple', song: pMid },
      { label: 'With moves', song: withCode(baseSong(2, 112), T.drums, '(s("bd ~ sd ~, hh*8")).jux(rev)') },
    ],
    parts: [{ part: 'strudel', track: T.drums, tokens: ['bd', 'sd', 'hh', '~', '*4', '*8', '<sd cp>'], moves: ['rev', 'jux', 'ply2', 'euclid38'] }],
  },
  try: {
    title: 'Write and shape your loop',
    text: ['Make a two-bar loop with kick, snare and hats, then add a dot-transformation like .rev() or .fast(2). Show me helps if you get stuck.'],
    song: pStart,
    parts: [{ part: 'strudel', track: T.drums, tokens: ['bd', 'sd', 'hh', '~', '*4', '*8', '<sd cp>'], moves: ['rev', 'fast2', 'jux', 'ply2'] }],
    goals: [
      goal('Kick (bd) and snare (sd or cp) both sound in the loop', (s) => {
        const c = trackPattern(s, T.drums);
        return soundCount(c, 'bd', 'kick', 2) > 0 && soundCount(c, 'sd', 'snare', 2) > 0;
      }, () => withCode(baseSong(2, 112), T.drums, 's("bd ~ sd ~, hh*8")')),
      goal('At least 6 hi-hat (hh) hits across the first two cycles', (s) => soundCount(trackPattern(s, T.drums), 'hh', 'hh', 2) >= 6, () => withCode(baseSong(2, 112), T.drums, 's("bd ~ sd ~, hh*8")')),
      goal('Add a dot-transformation to your loop (e.g. .rev(), .fast(2) or .jux(rev))', (s) => /\)\s*\./.test(trackPattern(s, T.drums)), (s) => setTrackPattern(s, T.drums, applyPatternMove(trackPattern(s, T.drums), 'rev'))),
    ],
  },
  check: [],
  learned: ['Write a multi-bar groove as one Strudel pattern', 'Finish with a transformation and save to My songs'],
  studio: 'In Studio open any block’s Code view and paste your pattern — Back to steps converts it to a grid whenever you want.',
  readMore: [
    'Projects in Learn save straight into My songs on this browser. Open the saved song in Studio to arrange it beside other instruments.',
    'Keep experimenting: one small change to a pattern at a time is how live coders build whole tracks.',
  ],
};

export const PATTERNS: Lesson[] = [
  strudelWords,
  strudelGroups,
  strudelEuclid,
  strudelShapes,
  strudelChance,
  strudelGroove,
];
