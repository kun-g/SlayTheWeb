import fs from 'node:fs';
import path from 'node:path';

const distDir = path.resolve(process.cwd(), 'dist/web');
const indexPath = path.join(distDir, 'index.html');
let html = fs.readFileSync(indexPath, 'utf8');

// Inline <link rel="stylesheet" ... href="./assets/...">
html = html.replace(/<link\s+[^>]*rel=["']stylesheet["'][^>]*href=["']([^"']+)["'][^>]*>/gi, (_m, href) => {
  const clean = href.replace(/^\.\//, '');
  const css = fs.readFileSync(path.join(distDir, clean), 'utf8');
  return `<style>\n${css}\n</style>`;
});

// Inline <script type="module" ... src="./assets/...">
html = html.replace(/<script\s+[^>]*src=["']([^"']+)["'][^>]*><\/script>/gi, (_m, src) => {
  const clean = src.replace(/^\.\//, '');
  const js = fs.readFileSync(path.join(distDir, clean), 'utf8');
  // Escape any literal </script> inside JS string literals so HTML parser never terminates early
  const safeJs = js.replace(/<\/script>/gi, '<\\/script>');
  return `<script type="module">\n${safeJs}\n</script>`;
});

const outArg = process.argv[2] || path.join(distDir, 'slaytheweb-standalone.html');
fs.mkdirSync(path.dirname(outArg), { recursive: true });
fs.writeFileSync(outArg, html, 'utf8');
console.log(`build-single-html OK -> ${outArg} (${(Buffer.byteLength(html) / 1024).toFixed(1)} KB)`);
