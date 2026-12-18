import { mkdir, readdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const here = dirname(fileURLToPath(import.meta.url));
const shots = resolve(here, '..', 'screenshots');
const out = resolve(here, '..', 'images', 'guide');
await mkdir(out, { recursive: true });

const files = (await readdir(shots)).filter((name) => name.startsWith('app-') && name.endsWith('.png'));
for (const name of files) {
    const base = name.replace(/\.png$/, '');
    await sharp(resolve(shots, name))
        .resize({ width: 1440, withoutEnlargement: true })
        .jpeg({ quality: 82, mozjpeg: true })
        .toFile(resolve(out, `${base}.jpg`));
}
console.log(`Optimized ${files.length} screenshots into images/guide/*.jpg`);
