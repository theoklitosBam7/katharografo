import { defineConfig } from 'vite';

export default defineConfig({
  assetsInclude: ['**/*.packed'],
  build: { rolldownOptions: { input: ['index.html', 'accuracy.html', '404.html'] } },
});
