/// <reference types="vitest" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';

import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

const r = (p: string) => fileURLToPath(new URL(p, import.meta.url));

const PROVIDERS = [
  'https://api.deepseek.com',
  'https://generativelanguage.googleapis.com',
  'https://openrouter.ai',
  'https://api.openai.com',
  'https://api.anthropic.com',
];

// Strict Content Security Policy for the hosted web build. The page talks to the LLM providers and nothing else.
const csp = (): Plugin => ({
  name: 'touch-base-csp',
  apply: 'build',
  transformIndexHtml: (html) =>
    html.replace(
      '<meta charset="UTF-8" />',
      `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self' ${PROVIDERS.join(' ')}; object-src 'none'; base-uri 'none'; form-action 'none'" />`,
    ),
});

// One codebase, two shells.
// mode "web"       -> dist/      static PWA for GitHub Pages
// mode "extension" -> dist-ext/  Chrome MV3 side panel extension
export default defineConfig(({ mode }) => {
  const isExt = mode === 'extension';
  return {
    plugins: isExt ? [react()] : [react(), csp()],
    base: isExt ? './' : '/touch-base/',
    publicDir: isExt ? 'public-ext' : 'public',
    define: { __SHELL__: JSON.stringify(isExt ? 'extension' : 'web'), __APP_VERSION__: JSON.stringify(pkg.version) },
    build: {
      outDir: isExt ? 'dist-ext' : 'dist',
      emptyOutDir: true,
      target: 'es2022',
      rollupOptions: isExt
        ? {
            input: {
              sidepanel: r('sidepanel.html'),
              background: r('src/ext/background.ts'),
            },
            output: {
              entryFileNames: (chunk) =>
                chunk.name === 'background' ? 'background.js' : 'assets/[name]-[hash].js',
            },
          }
        : { input: r('index.html') },
    },
    test: { environment: 'node' },
  };
});
