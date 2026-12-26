// The pinned packages ship JavaScript. Keep their untyped boundary inside platform.
declare module '@strudel/core' {
  export class Pattern {
    constructor(query: (state: any) => any[]);
    [key: string]: any;
    queryArc(from: number, to: number): any[];
    withHaps(fn: (haps: Hap[]) => Hap[]): Pattern;
  }
  export class Hap {
    constructor(whole: any, part: any, value: any, context: any);
    [key: string]: any;
  }
  export const controls: Record<string, any>, getControlName: (name: string) => string;
  export const Fraction: any, TimeSpan: any, noteToMidi: any, register: any, registerControl: any;
  export const stack: any, pure: any, silence: Pattern, rev: any, setStringParser: any;
  export function note(value: string | number): Pattern;
  export function n(value: string | number): Pattern;
  export function s(value: string): Pattern;
}
declare module '@strudel/mini';
declare module '@strudel/tonal';
declare module '@strudel/webaudio';
