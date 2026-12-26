/**
 * Renders the menu icon SVGs to small WebP files.
 *
 * The SVGs are traced artwork of up to 300 KB, but the menu shows them at 16 to
 * 36 px. Run `node scripts/build-menu-icons.mjs` after adding or changing one.
 */
import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const SOURCE_DIR = "public/svgs/menu-icons";
const OUTPUT_DIR = "public/images/menu-icons";
/** Sharp at the largest use (36 px) on a 3x screen. */
const ICON_SIZE = 108;

const files = await fs.readdir(SOURCE_DIR);
for (const file of files.filter((name) => name.endsWith(".svg"))) {
  const name = path.basename(file, ".svg");
  await sharp(path.join(SOURCE_DIR, file), { density: 300 })
    .resize(ICON_SIZE, ICON_SIZE, {
      fit: "contain",
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .webp({ quality: 90, alphaQuality: 100, effort: 6 })
    .toFile(path.join(OUTPUT_DIR, `${name}.webp`));
}
