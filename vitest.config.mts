// Unit tests cover web/src/core only: code with no UI and no live audio (DEC-011).
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'node',
  },
});
