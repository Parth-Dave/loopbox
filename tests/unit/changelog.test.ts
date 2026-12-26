import { describe, expect, it } from 'vitest';
import { CHANGELOG, LATEST_RELEASE } from '../../web/src/core/changelog';

describe('changelog data', () => {
  it('is newest-first with valid ISO dates and non-empty highlights', () => {
    expect(CHANGELOG.length).toBeGreaterThanOrEqual(4);
    expect(LATEST_RELEASE).toBe(CHANGELOG[0]);
    expect(LATEST_RELEASE.highlights.length).toBeGreaterThanOrEqual(5);
    for (let i = 0; i < CHANGELOG.length; i++) {
      const r = CHANGELOG[i]!;
      expect(r.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(r.title.trim().length).toBeGreaterThan(3);
      if (i > 0) expect(CHANGELOG[i - 1]!.date >= r.date).toBe(true);
    }
  });
});
