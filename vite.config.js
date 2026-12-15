import { defineConfig } from 'vite';

// Relative base: the site lives at ubub111.github.io/depth/ and opens from any sub-path.
export default defineConfig({
  base: './',
  build: {
    target: 'es2020',
    assetsInlineLimit: 4096,
  },
});
