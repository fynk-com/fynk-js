import { defineConfig } from 'tsdown';

export default defineConfig({
  entry: 'src/index.ts',
  format: ['esm', 'cjs'],
  target: 'node20',
  dts: true,
  // The documentation of each method is in the type declarations, where editors read it.
  outputOptions: { comments: false },
  publint: { strict: true },
  attw: { level: 'error' },
});
