#!/usr/bin/env node
/**
 * Re-shoots the curated expert portraits on the studio backdrop of the newer hero photos: a dark,
 * mottled red-brown cloth with a warm glow behind the head and a vignette to near-black.
 *
 * The legacy uploads sit on flat, darker backgrounds, so next to the studio portraits the hero
 * collage looked like two photo shoots. This lifts each person off their background with macOS
 * Vision subject masking (VNGenerateForegroundInstanceMaskRequest, called through JXA, so no Swift
 * toolchain is needed) and composites them on a generated backdrop. Each expert gets their own
 * cloud pattern, so the tiles don't repeat.
 *
 * macOS 14+ only (Vision). Writes public/landing/experts/<id>-studio-{256,480}.webp.
 *   npm run assets:experts:studio
 */
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import sharp from "sharp";

const SCRIPT_SOURCE = await readFile(new URL("./optimize-landing-experts.mjs", import.meta.url), "utf8");
/** Same source list as optimize-landing-experts.mjs, so the two scripts can't drift. */
const CURATED = [...SCRIPT_SOURCE.matchAll(/\["([a-z-]+)", "(https:[^"]+)"\]/g)].map((m) => [m[1], m[2]]);

/**
 * More experts for the landing experts rail, from their directory avatars (keys in comments). Only
 * the studio version exists for these. Keep in sync with `moreExperts` in
 * src/features/landing/content/experts.ts.
 */
const DIRECTORY = [
  ["ehab-yacoub", "https://s3.eu-west-1.amazonaws.com/trainer.emasteryacademy.com/b0yehx2lk2.png"], // 62
  ["nayef-alawbathani", "https://s3.eu-west-1.amazonaws.com/trainer.emasteryacademy.com/hch0jkp9xt.png"], // 72
  ["ibrahim-salama", "https://s3.eu-west-1.amazonaws.com/trainer.emasteryacademy.com/54rsouhhsa.png"], // 108
  ["khaled-alhaddad", "https://s3.eu-west-1.amazonaws.com/trainer.emasteryacademy.com/lxjfvjrksa.png"], // 57
  ["abdulrahman-zidan", "https://s3.eu-west-1.amazonaws.com/trainer.emasteryacademy.com/b2r2wl4x56.png"], // 82
  ["ayman-elsayed", "https://s3.eu-west-1.amazonaws.com/trainer.emasteryacademy.com/frlr336wwy.png"], // 22
  ["medhat-yassin", "https://s3.eu-west-1.amazonaws.com/trainer.emasteryacademy.com/mrqlgr7ixm.png"], // 116
  ["mohamed-sharkawy", "https://s3.eu-west-1.amazonaws.com/trainer.emasteryacademy.com/m6fpahf132.png"], // 97
];

/** `node scripts/studio-backdrop-experts.mjs ehab-yacoub …` regenerates only those ids. */
const only = new Set(process.argv.slice(2));
const SOURCES = [...CURATED, ...DIRECTORY].filter(([id]) => only.size === 0 || only.has(id));

const W = 600;
const H = 811;
const WIDTHS = [256, 480];

/** JXA bridge to Vision: writes the subject mask of `argv[0]` to `argv[1]` as an 8-bit PNG. */
const MASK_JXA = `
ObjC.import('Vision'); ObjC.import('CoreImage'); ObjC.import('AppKit');
function run(argv) {
  const input = $.CIImage.imageWithContentsOfURL($.NSURL.fileURLWithPath(argv[0]));
  const handler = $.VNImageRequestHandler.alloc.initWithCIImageOptions(input, $({}));
  const req = $.VNGenerateForegroundInstanceMaskRequest.alloc.init;
  const err = Ref();
  if (!handler.performRequestsError($([req]), err)) throw new Error('Vision request failed');
  const obs = req.results.firstObject;
  if (!obs || obs.isNil()) throw new Error('no subject found');
  const buf = obs.generateScaledMaskForImageForInstancesFromRequestHandlerError(obs.allInstances, handler, err);
  const ok = $.CIContext.context.writePNGRepresentationOfImageToURLFormatColorSpaceOptionsError(
    $.CIImage.imageWithCVPixelBuffer(buf), $.NSURL.fileURLWithPath(argv[1]), $.kCIFormatL8,
    $.CGColorSpaceCreateDeviceGray(), $({}), err);
  if (!ok) throw new Error('mask write failed');
  return 'ok';
}`;

/** Small deterministic PRNG so a re-run gives the same files. */
function rng(seedText) {
  let seed = [...seedText].reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) >>> 0, 2166136261);
  return () => {
    seed = (seed + 0x6d2b79f5) >>> 0;
    let t = seed;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Low-frequency noise: a tiny random grid scaled up smoothly reads as cloth folds/clouds. */
async function clouds(random, cols, rows) {
  const grid = Buffer.alloc(cols * rows);
  for (let i = 0; i < grid.length; i++) grid[i] = Math.round(random() * 255);
  return sharp(grid, { raw: { width: cols, height: rows, channels: 1 } })
    .resize(W, H, { kernel: "cubic" })
    .blur(40)
    .raw()
    .toBuffer();
}

async function backdrop(id) {
  const random = rng(id);
  const coarse = await clouds(random, 4, 5);
  const fine = await clouds(random, 9, 12);
  // Glow centre wanders a little per expert, always behind the head and shoulders.
  const gx = W * (0.4 + random() * 0.2);
  const gy = H * (0.28 + random() * 0.12);
  const out = Buffer.alloc(W * H * 3);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const dx = (x - gx) / W;
      const dy = (y - gy) / H;
      // Broad glow: most of the frame is warm, only the corners fall towards near-black.
      const glow = Math.max(0, 1 - Math.sqrt(dx * dx + dy * dy) * 1.25) ** 1.1;
      const cloud = (coarse[i] / 255) * 0.6 + (fine[i] / 255) * 0.4;
      const heat = Math.min(1, glow * (0.45 + cloud * 0.85));
      // Fine grain keeps the smooth gradients from banding after WebP compression.
      const grain = (random() - 0.5) * 4;
      out[i * 3] = Math.min(255, Math.max(0, 14 + heat * 82 + cloud * 12 + grain));
      out[i * 3 + 1] = Math.min(255, Math.max(0, 8 + heat * 20 + cloud * 6 + grain));
      out[i * 3 + 2] = Math.min(255, Math.max(0, 8 + heat * 17 + cloud * 6 + grain));
    }
  }
  return sharp(out, { raw: { width: W, height: H, channels: 3 } }).blur(0.6).png().toBuffer();
}

async function fetchBytes(url, attempt = 1) {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return Buffer.from(await response.arrayBuffer());
  } catch (error) {
    if (attempt >= 3) throw error;
    await new Promise((done) => setTimeout(done, 500 * attempt));
    return fetchBytes(url, attempt + 1);
  }
}

const outDir = resolve(process.cwd(), "public/landing/experts");
const work = await mkdtemp(join(tmpdir(), "studio-experts-"));
const jxa = join(work, "mask.js");
await writeFile(jxa, MASK_JXA);

let total = 0;
try {
  for (const [id, url] of SOURCES) {
    const source = join(work, `${id}.png`);
    const maskFile = join(work, `${id}.mask.png`);
    // Same 600:811 crop as the plain portraits, as PNG so Vision and sharp agree on pixels.
    // Flattened to RGB: directory avatars are RGBA, and the mask must become the only alpha channel.
    await sharp(await fetchBytes(url))
      .resize({ width: W, height: H, fit: "cover", position: "top" })
      .flatten({ background: "#ffffff" })
      .png()
      .toFile(source);
    execFileSync("osascript", ["-l", "JavaScript", jxa, source, maskFile]);

    // Slight feather so hair and shoulders sit in the backdrop instead of looking cut out.
    const alpha = await sharp(maskFile).resize(W, H).blur(0.8).extractChannel(0).raw().toBuffer();
    // The flattened source is 3-channel RGB; `removeAlpha()` here would run after the join and drop it.
    const person = await sharp(source)
      .joinChannel(alpha, { raw: { width: W, height: H, channels: 1 } })
      .png()
      .toBuffer();
    const composed = await sharp(await backdrop(id)).composite([{ input: person }]).png().toBuffer();

    for (const width of WIDTHS) {
      const height = Math.round((width * H) / W);
      const output = await sharp(composed).resize(width, height).webp({ quality: 70, effort: 6 }).toBuffer();
      await writeFile(resolve(outDir, `${id}-studio-${width}.webp`), output);
      total += output.length;
      console.log(`${id}-studio-${width}.webp  ${width}×${height}  ${(output.length / 1024).toFixed(1)} KB`);
    }
  }
} finally {
  await rm(work, { recursive: true, force: true });
}
console.log(`\n${SOURCES.length * WIDTHS.length} files, ${(total / 1024).toFixed(0)} KB total → ${outDir}`);
