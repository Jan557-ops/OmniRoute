import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { parseWorkbook } from './src/importer/excel';

/** Liest data/*.xlsx beim Bauen, prüft den Katalog und bettet die Fragen ein. */
function bundledCatalog(): Plugin {
  const id = '\0virtual:fragenkatalog';
  return {
    name: 'fragenkatalog',
    resolveId: (source) => (source === 'virtual:fragenkatalog' ? id : undefined),
    load(source) {
      if (source !== id) return;
      const dir = fileURLToPath(new URL('./data/', import.meta.url));
      const file = readdirSync(dir).find((f) => f.endsWith('.xlsx'));
      if (!file) return 'export default null';
      this.addWatchFile(dir + file);
      const catalog = parseWorkbook(readFileSync(dir + file), file);
      for (const i of catalog.issues) this.warn(`${i.where}: ${i.message}`);
      return `export default ${JSON.stringify(catalog)}`;
    },
  };
}

/** Packt JavaScript und CSS in die index.html: Das Spiel startet per Doppelklick, ohne Server. */
function singleFile(): Plugin {
  return {
    name: 'single-file',
    apply: 'build',
    enforce: 'post',
    generateBundle(_, bundle) {
      const html = bundle['index.html'];
      if (html?.type !== 'asset') return;
      let page = String(html.source);
      for (const [name, item] of Object.entries(bundle)) {
        if (item.type === 'chunk') {
          page = page.replace(/<script type="module"[^>]*><\/script>/, '');
          const code = item.code.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
          page = page.replace('</body>', () => `<script type="module">${code}</script></body>`);
          delete bundle[name];
        } else if (name.endsWith('.css')) {
          page = page.replace(/<link rel="stylesheet"[^>]*>/, () => `<style>${String(item.source)}</style>`);
          delete bundle[name];
        }
      }
      html.source = page;
    },
  };
}

export default defineConfig({
  base: './',
  // Eigenständiges Projekt: die PostCSS-Konfiguration des übergeordneten Repos nicht übernehmen.
  css: { postcss: { plugins: [] } },
  plugins: [bundledCatalog(), react(), tailwindcss(), singleFile()],
  build: { assetsInlineLimit: 100_000_000, cssCodeSplit: false, modulePreload: false, chunkSizeWarningLimit: 5000 },
  test: { include: ['tests/**/*.test.ts'] },
});
