/* Importing this file registers every built-in instrument, in picker order. */
import './drums';
import './bass';
import './synth';
import './strings';

export { INSTRUMENTS, defineInstrument, instrument, firstPresetName, presetGroups, presetSound, num, kitOf } from './registry';
export { PARAMS, WAVES, lerp, expo } from './params';
export type * from './types';
