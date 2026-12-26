/* The synchronous sound registry in superdough 1.4. Loopbox passes a context with
   the event so live rendering and an offline WAV can use the same registered pack. */
declare module 'superdough' {
  interface Handle {
    node: AudioNode;
    stop(time: number): void;
  }
  type Trigger = (time: number, value: Record<string, any>, ended: () => void, cps: number) => Handle;
  export function registerSound(name: string, trigger: Trigger, data?: Record<string, unknown>): void;
  export function getSound(name: string): { onTrigger: Trigger } | undefined;
}
