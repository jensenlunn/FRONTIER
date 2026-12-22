import { defineConfig } from 'vite';

const CRITICAL_FONT_PATTERNS = [
  /^syne-latin-800-normal/,
  /^syne-latin-700-normal/,
  /^plus-jakarta-sans-latin-400-normal/,
  /^plus-jakarta-sans-latin-500-normal/,
  /^plus-jakarta-sans-latin-600-normal/,
  /^jetbrains-mono-latin-400-normal/,
  /^jetbrains-mono-latin-500-normal/,
];

function preloadCriticalFonts() {
  return {
    name: 'preload-critical-fonts',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(_html, ctx) {
        if (!ctx.bundle) return [];
        const tags = [];
        for (const [fileName, asset] of Object.entries(ctx.bundle)) {
          if (asset.type !== 'asset' || !fileName.endsWith('.woff2')) continue;
          const basename = fileName.split('/').pop() || '';
          if (!CRITICAL_FONT_PATTERNS.some((re) => re.test(basename))) continue;
          tags.push({
            tag: 'link',
            attrs: {
              rel: 'preload',
              as: 'font',
              type: 'font/woff2',
              crossorigin: '',
              href: `./${fileName}`,
            },
            injectTo: 'head',
          });
        }
        return tags;
      },
    },
  };
}

export default defineConfig({
  base: './',
  server: { host: true, port: 5173 },
  plugins: [preloadCriticalFonts()],
  css: {
    postcss: {
      plugins: [
        {
          postcssPlugin: 'fontsource-display-block',
          Declaration: {
            'font-display'(decl) {
              if (decl.parent?.type === 'atrule' && decl.parent.name === 'font-face') {
                decl.value = 'block';
              }
            },
          },
        },
      ],
    },
  },
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    sourcemap: false,
    target: 'es2022',
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/three')) return 'three';
        },
      }
    }
  }
});
