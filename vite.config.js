import { defineConfig } from 'vite';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';

export default defineConfig({
  base: './',
  plugins: [tailwindcss(), {
    name: 'status-signup-dialog',
    transformIndexHtml(html) {
      const slot = '<!-- status:free-system-dialog -->';
      if (!html.includes(slot)) return;
      // Share the homepage's actual dialog, resolving its link from /status/.
      const home = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
      const dialog = home.match(/<dialog id="free-system-dialog"[\s\S]*?<\/dialog>/)?.[0];
      if (!dialog) throw new Error('Missing Free System dialog');
      return html.replace(slot, dialog.replace('href="./privacy/"', 'href="../privacy/"'));
    },
  }],
  build: {
    rollupOptions: {
      input: {
        main: fileURLToPath(new URL('./index.html', import.meta.url)),
        application: fileURLToPath(new URL('./apply/index.html', import.meta.url)),
        applicationStatus: fileURLToPath(new URL('./status/index.html', import.meta.url)),
        checkout: fileURLToPath(new URL('./checkout/index.html', import.meta.url)),
        contact: fileURLToPath(new URL('./contact/index.html', import.meta.url)),
        terms: fileURLToPath(new URL('./terms/index.html', import.meta.url)),
        privacy: fileURLToPath(new URL('./privacy/index.html', import.meta.url)),
        consentPreferences: fileURLToPath(new URL('./consent-preferences/index.html', import.meta.url)),
      },
    },
  },
  server: { port: 5173, strictPort: true },
  preview: { port: 4173, strictPort: true },
});
