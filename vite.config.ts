import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';

/** Tells the service worker which files the app needs without a connection. */
function listOfflineFiles(): Plugin {
  return {
    name: 'list-offline-files',
    apply: 'build',
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        const worker = bundle['service-worker.js'];
        if (worker?.type !== 'chunk') throw new Error('The build has no service worker');
        // The app shows no Cyrillic or Vietnamese text of its own.
        const assets = Object.keys(bundle).filter(
          name => name.startsWith('assets/') && !/-(cyrillic|cyrillic-ext|vietnamese)-/.test(name),
        );
        // The names of the assets change with their content, but the names of these files do not.
        const fixed = {
          '/': bundle['index.html'],
          '/accuracy': bundle['accuracy.html'],
          '/favicon.svg': readFileSync('public/favicon.svg'),
        };
        const files = [...Object.keys(fixed), ...assets.map(name => `/${name}`).sort()];
        const version = createHash('sha256').update(files.join('\n'));
        for (const [path, file] of Object.entries(fixed)) {
          const content = Buffer.isBuffer(file) ? file : file?.type === 'asset' ? file.source : undefined;
          if (content === undefined) throw new Error(`The build has no file for ${path}`);
          version.update(content);
        }
        worker.code = worker.code
          .replace('__FILES__', JSON.stringify(files))
          .replace('__VERSION__', JSON.stringify(version.digest('hex').slice(0, 12)));
      },
    },
  };
}

export default defineConfig({
  assetsInclude: ['**/*.packed'],
  plugins: [listOfflineFiles()],
  build: {
    rolldownOptions: {
      input: ['index.html', 'accuracy.html', '404.html', 'worker/service-worker.ts'],
      output: {
        // A service worker controls only the pages below its own address, and its name must stay the same.
        entryFileNames: ({ name }) => (name === 'service-worker' ? '[name].js' : 'assets/[name]-[hash].js'),
      },
    },
  },
});
