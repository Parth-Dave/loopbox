import { describe, expect, it } from 'vitest';
import { isPhoneMessage } from '../../web/src/core/midi';

describe('phone record protocol guard', () => {
  it('accepts rec and recState messages and rejects malformed ones', () => {
    expect(isPhoneMessage({ t: 'rec', on: true })).toBe(true);
    expect(isPhoneMessage({ t: 'rec', on: false })).toBe(true);
    expect(isPhoneMessage({ t: 'recState', on: true, label: 'Drums · bar 1' })).toBe(true);
    expect(isPhoneMessage({ t: 'recState', on: false })).toBe(true);
    expect(isPhoneMessage({ t: 'rec' })).toBe(false);
    expect(isPhoneMessage({ t: 'rec', on: 'yes' })).toBe(false);
    expect(isPhoneMessage({ t: 'recState', on: 'yes' })).toBe(false);
    expect(isPhoneMessage({ t: 'recState', on: true, label: 'x'.repeat(200) })).toBe(false);
  });
});
