/* A 16-bit PCM WAV file from rendered audio (docs/redesign/05, phase 6; core/audio/render.ts).
   Plain code with no browser parts, so unit tests run it. */

/** Bytes a WAV of this length takes. */
export function wavBytes(frames: number, channels = 2): number {
  return 44 + frames * channels * 2;
}

/** Encodes channels of samples (-1 to 1) as a WAV file. All channels must be the same length. */
export function encodeWav(channels: Float32Array[], sampleRate: number): ArrayBuffer {
  const count = Math.max(1, channels.length);
  const frames = channels[0]?.length ?? 0;
  const buf = new ArrayBuffer(wavBytes(frames, count));
  const v = new DataView(buf);
  const text = (at: number, s: string): void => {
    for (let i = 0; i < s.length; i++) v.setUint8(at + i, s.charCodeAt(i));
  };
  const dataBytes = frames * count * 2;
  text(0, 'RIFF');
  v.setUint32(4, 36 + dataBytes, true);
  text(8, 'WAVE');
  text(12, 'fmt ');
  v.setUint32(16, 16, true); // size of this part
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, count, true);
  v.setUint32(24, sampleRate, true);
  v.setUint32(28, sampleRate * count * 2, true); // bytes a second
  v.setUint16(32, count * 2, true); // bytes a frame
  v.setUint16(34, 16, true); // bits a sample
  text(36, 'data');
  v.setUint32(40, dataBytes, true);
  let at = 44;
  for (let i = 0; i < frames; i++) {
    for (let c = 0; c < count; c++) {
      const x = Math.max(-1, Math.min(1, channels[c]?.[i] ?? 0));
      v.setInt16(at, x < 0 ? Math.round(x * 0x8000) : Math.round(x * 0x7fff), true);
      at += 2;
    }
  }
  return buf;
}
