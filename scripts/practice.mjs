import { build } from 'vite';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
const result = await build({
  configFile: false,
  define: { 'process.env.NODE_ENV': JSON.stringify('production') },
  resolve: { alias: { '@': path.resolve('src') } },
  esbuild: { jsx: 'automatic' },
  build: {
    write: false,
    // This single-file browser bundle never runs inside a server component.
    rollupOptions: {
      onwarn(warning, warn) {
        if (warning.code === 'MODULE_LEVEL_DIRECTIVE' && warning.message.includes('use client')) return;
        warn(warning);
      },
    },
    assetsInlineLimit: 1000000,
    lib: { entry: 'src/standalone.tsx', name: 'Practice', formats: ['iife'] },
  },
});
const chunks = (Array.isArray(result) ? result[0] : result).output;
const css = chunks.find((c) => c.fileName.endsWith('.css')).source;
const js = chunks.find((c) => c.type === 'chunk').code;
writeFileSync(
  'Study-Tracker-Practice.html',
  '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Study Tracker · Maths</title><style>' +
    css +
    '</style><div id="root"></div><script>' +
    js.replaceAll('</script', '<\\/script') +
    '</script><!--\n' +
    readFileSync('public/FONT-LICENSES.txt', 'utf8') +
    '\n--></html>',
);
