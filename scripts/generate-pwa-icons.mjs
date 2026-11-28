/**
 * Genera los iconos PNG de la PWA a partir del SVG maestro.
 * Uso: npm run icons
 */
import sharp from 'sharp';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const svg = readFileSync(join(root, 'public', 'icons', 'icon.svg'));
const SIZES = [192, 512];

for (const size of SIZES) {
  const output = join(root, 'public', 'icons', `icon-${size}.png`);
  await sharp(svg).resize(size, size).png({ compressionLevel: 9 }).toFile(output);
  console.log(`✓ ${output} (${size}x${size})`);
}
