/**
 * Development utility: trims the letterbox bars and provider mark from artwork
 * rendered by scripts/generate-seed-images.mjs and writes web-optimized JPEGs.
 * Run after generating artwork: node scripts/optimize-images.mjs
 */
import { readdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const ROOTS = ['public/images/editions/2026-12-28', 'public/images/editions/2026-12-27'];

async function main() {
  let count = 0;
  for (const root of ROOTS) {
    for (const name of (await readdir(root)).filter((file) => file.endsWith('.jpg'))) {
      const file = path.join(root, name);
      const input = await readFile(file);
      const meta = await sharp(input).metadata();
      const width = meta.width ?? 940;
      const height = meta.height ?? 627;
      // The source is ~940x627 with a thin dark bar top and bottom and a small provider mark
      // in the bottom-right corner. A first pass (height 627) removes the outermost bands; a
      // second pass trims the residual letterbox edge. Further passes are skipped as a no-op.
      if (width <= 925 && height <= 570) {
        console.log(`${file}: already optimized`);
        count += 1;
        continue;
      }
      const firstPass = height > 600;
      const top = firstPass ? 18 : 0;
      const bottom = firstPass ? 46 : 0;
      const left = firstPass ? 2 : 12;
      const right = firstPass ? 2 : 2;
      const cropHeight = Math.max(200, height - top - bottom);
      const cropWidth = width - left - right;
      const output = await sharp(input)
        .extract({ left, top, width: cropWidth, height: cropHeight })
        .jpeg({ quality: 84, mozjpeg: true, progressive: true })
        .toBuffer();
      await writeFile(file, output);
      console.log(`${file}: ${width}x${height} → ${cropWidth}x${cropHeight}, ${Math.round(input.length / 1024)} KB → ${Math.round(output.length / 1024)} KB`);
      count += 1;
    }
  }
  console.log(`${count} images optimized.`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

void rename;
