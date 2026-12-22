// Recompresses the theme artwork. The originals are ~1MP each at high quality;
// they sit behind heavy scrims, so a lower webp quality is visually identical
// and roughly halves the bytes the browser downloads.
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const dir = path.join(process.cwd(), "public", "images", "theme");
const QUALITY = 64;

let before = 0;
let after = 0;

for (const file of fs.readdirSync(dir)) {
  if (!file.endsWith(".webp")) continue;
  const target = path.join(dir, file);
  const input = fs.readFileSync(target);
  const output = await sharp(input).webp({ quality: QUALITY, effort: 6 }).toBuffer();
  if (output.length < input.length) {
    fs.writeFileSync(target, output);
  }
  before += input.length;
  after += Math.min(output.length, input.length);
}

console.log(
  `images: ${(before / 1024 / 1024).toFixed(2)} MB -> ${(after / 1024 / 1024).toFixed(2)} MB`,
);
