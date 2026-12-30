import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const icon = fileURLToPath(new URL('../public/icon.svg', import.meta.url));
const sizes = {
  'apple-touch-icon.png': 180,
  'icon-192x192.png': 192,
  'pwa-192x192.png': 192,
  'pwa-512x512.png': 512,
  'pwa-maskable-512x512.png': 512,
};

for (const [file, size] of Object.entries(sizes)) {
  const output = fileURLToPath(new URL(`../public/${file}`, import.meta.url));
  execFileSync('inkscape', [icon, `--export-width=${size}`, `--export-filename=${output}`]);
}
