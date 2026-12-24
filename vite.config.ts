import { defineConfig } from 'vite';

export default defineConfig({
  // Relative links, so the page also works in a folder of a site.
  base: './',
  assetsInclude: ['**/*.packed'],
  build: { rolldownOptions: { input: ['index.html', 'accuracy.html'] } },
});
