// Generates the PWA icons from the BankPrep logo SVG. Run: npm run icons
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const root = path.resolve(import.meta.dirname, '..');
const iconsDir = path.join(root, 'public', 'icons');
await fs.mkdir(iconsDir, { recursive: true });

const logoSvg = await fs.readFile(path.join(iconsDir, 'logo.svg'), 'utf8');

/** Rounded icon for "any" use. */
async function roundedIcon(size) {
  return sharp(Buffer.from(logoSvg), { density: 300 }).resize(size, size).png().toBuffer();
}

/** Maskable icon: logo sits inside the safe zone on a full-bleed brand background. */
async function maskableIcon(size) {
  const inner = Math.round(size * 0.7);
  const offset = Math.round((size - inner) / 2);
  const logo = await sharp(Buffer.from(logoSvg), { density: 300 }).resize(inner, inner).png().toBuffer();
  return sharp({
    create: {
      width: size,
      height: size,
      channels: 4,
      background: { r: 101, g: 82, b: 232, alpha: 1 },
    },
  })
    .composite([{ input: logo, top: offset, left: offset }])
    .png()
    .toBuffer();
}

await fs.writeFile(path.join(iconsDir, 'icon-192.png'), await roundedIcon(192));
await fs.writeFile(path.join(iconsDir, 'icon-512.png'), await roundedIcon(512));
await fs.writeFile(path.join(iconsDir, 'icon-180.png'), await roundedIcon(180));
await fs.writeFile(path.join(iconsDir, 'icon-maskable-512.png'), await maskableIcon(512));
await fs.writeFile(path.join(root, 'public', 'favicon.png'), await roundedIcon(64));
console.log('Generated PWA icons in public/icons');
