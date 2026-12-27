import netlify from '@netlify/vite-plugin';
import { defineConfig } from 'vite';

/** Link previews need full addresses. Netlify provides the site's own at build time. */
const siteUrl = process.env.URL ?? 'http://localhost:5173';

// No React plugin on purpose: it injects an inline script in development, and the
// security headers, which also apply locally, refuse inline scripts.
export default defineConfig(({ mode }) => ({
  plugins: [
    ...(mode === 'test' ? [] : [netlify()]),
    {
      name: 'site-url',
      transformIndexHtml: (html) => html.replaceAll('%SITE_URL%', siteUrl),
    },
  ],
  build: {
    rollupOptions: { input: { invitation: 'index.html', thanks: 'thanks.html', planner: 'planner.html' } },
  },
}));
