// Run with Node.js 20+ and ImageMagick 7 with WebP support on PATH.
// Use --limit=10 to add the next ten images while retaining previously imported cards.
import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { promisify } from "node:util";

const run = promisify(execFile);
const root = new URL("../content/", import.meta.url);
const api = "https://openaccess-api.clevelandart.org";
const cdn = "https://openaccess-cdn.clevelandart.org";
const museum = "Cleveland Museum of Art";
const maxBytes = 150_000;
const longDashes = /[\u2012-\u2015]/g;
const sourceFiles = ["wc-objects.json", "wc-objects-2.json"];
const deckPath = new URL("which-century.json", root);
const placeholderImages = ["placeholder-1.png", "placeholder-2.png", "placeholder-3.png"];

async function loadSources() {
  const lists = await Promise.all(sourceFiles.map(async file => {
    const path = new URL("sources/" + file, root);
    return JSON.parse(await readFile(path, "utf8")).objects;
  }));
  const objects = lists.flat();
  if (new Set(objects.map(object => object.accession_number)).size !== objects.length) {
    throw new Error("Duplicate accession number in the source lists.");
  }
  return objects;
}

async function request(url, origin) {
  const target = new URL(url);
  if (target.origin !== origin || target.username || target.password) {
    throw new Error("Unexpected museum URL: " + target.href);
  }
  return fetch(target, { redirect: "error", signal: AbortSignal.timeout(30_000) });
}

function skipReason(artwork) {
  const { share_license_status: licence, creation_date_earliest: low, creation_date_latest: high } = artwork;
  if (licence !== "CC0") return "share_license_status is " + (licence ?? "missing");
  if (!artwork.images?.web?.url) return "no web image";
  if (!Number.isInteger(low) || !Number.isInteger(high) || low > high) return "missing or invalid API date range";
  if (low < 1100 || high > 1900) return "API date range outside 1100-1900 (" + low + "-" + high + ")";
  if (high - low > 50) return "API date range exceeds 50 years (" + low + "-" + high + ")";
  return null;
}

function expectedRange(label) {
  const match = label.match(/^(?:(c\.|late) )?(\d{4})(s)?(?:-(\d{2}|\d{4})(s)?)?$/);
  if (!match) throw new Error("Unrecognized expected_date: " + label);
  const [, qualifier, start, startDecade, end, endDecade] = match;
  const low = Number(start);
  if (qualifier === "late" && startDecade && !end) return [low + 67, low + 99];
  if (!end) return [low, low + (startDecade ? 9 : 0)];
  let high = Number(end);
  if (end.length === 2) {
    high += Math.floor(low / 100) * 100;
    if (high < low) high += 100;
  }
  return [low, high + (endDecade ? 9 : 0)];
}

function createCard(source, artwork) {
  const slug = source.object_type.normalize("NFKD").toLowerCase()
    .replace(/\p{M}/gu, "").replace(/['']/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const id = "wc-" + slug + "-" + source.accession_number.toLowerCase().replaceAll(".", "-");
  const { title, url, creation_date: label, creation_date_earliest: low, creation_date_latest: high } = artwork;
  return {
    id,
    mechanic: "wc",
    battle_id: null,
    century: Math.max(12, Math.ceil((low + high) / 200)),
    difficulty: source.difficulty,
    sources: [{ title: museum + " - " + title, url }],
    status: "draft",
    object_type: source.object_type,
    image: "images/objects/" + id + ".webp",
    title,
    museum,
    object_url: url,
    date_label: label.replace(longDashes, "-"),
    year_low: low,
    year_high: high,
    licence: "CC0",
  };
}

async function imageExists(path) {
  try {
    const info = await stat(path);
    if (!info.isFile() || !info.size || info.size > maxBytes) {
      throw new Error("Invalid existing image: " + path.pathname);
    }
    return true;
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    return false;
  }
}

async function writeAtomically(path, data) {
  const temporary = new URL(path.href + "." + randomUUID() + ".tmp");
  try {
    await writeFile(temporary, data);
    await rename(temporary, path);
  } finally {
    await rm(temporary, { force: true });
  }
}

async function saveImage(url, path) {
  const response = await request(url, cdn);
  if (!response.ok) throw new Error("Web image HTTP " + response.status);
  const input = Buffer.from(await response.arrayBuffer());

  for (const size of [900, 800, 700, 600, 500, 400, 300, 200, 100]) {
    for (const quality of [86, 78, 70, 62, 54]) {
      const image = await new Promise((resolve, reject) => {
        const converter = execFile("magick", [
          "jpeg:-", "-auto-orient", "-resize", size + "x" + size + ">", "-colorspace", "Gray",
          "-brightness-contrast", "0x4", "-strip", "-quality", String(quality), "webp:-",
        ], { encoding: "buffer", maxBuffer: 2_000_000 }, (error, stdout) => {
          if (error) reject(error);
          else resolve(stdout);
        });
        converter.stdin.on("error", reject);
        converter.stdin.end(input);
      });
      if (image.length > 0 && image.length <= maxBytes) {
        await writeAtomically(path, image);
        return;
      }
    }
  }
  throw new Error("Could not encode an image within " + maxBytes + " bytes.");
}

async function main() {
  const args = process.argv.slice(2);
  const limit = args.length === 0 ? Infinity : Number(args[0]?.match(/^--limit=(\d+)$/)?.[1]);
  if (args.length > 1 || !(limit > 0)) throw new Error("Usage: node scripts/fetch-objects.mjs [--limit=10]");
  const objects = await loadSources();
  const cards = [];
  const counts = new Map();
  let downloaded = 0;
  let reused = 0;
  let skipped = 0;
  let pending = 0;
  await mkdir(new URL("images/objects/", root), { recursive: true });

  for (const source of objects) {
    const accession = source.accession_number;
    try {
      const response = await request(api + "/api/artworks/" + encodeURIComponent(accession), api);
      if (!response.ok && response.status !== 404) throw new Error("Museum API HTTP " + response.status);
      const artwork = response.ok ? (await response.json()).data : null;
      if (response.ok && artwork?.accession_number !== accession) {
        throw new Error("Unexpected accession number in the API response.");
      }
      const reason = artwork ? skipReason(artwork) : "accession not found (HTTP 404)";
      if (reason) {
        console.log("Skip " + accession + " - " + reason);
        skipped++;
        continue;
      }

      const card = createCard(source, artwork);
      const [expectedLow, expectedHigh] = expectedRange(source.expected_date);
      if (Math.max(Math.abs(card.year_low - expectedLow), Math.abs(card.year_high - expectedHigh)) > 25) {
        console.log("Date difference " + accession + " - expected " + source.expected_date + ", API " +
          card.date_label + " (" + card.year_low + "-" + card.year_high + ")");
      }

      const imagePath = new URL(card.image, root);
      if (await imageExists(imagePath)) {
        reused++;
      } else {
        if (downloaded >= limit) {
          pending++;
          continue;
        }
        if (downloaded === 0) await run("magick", ["-version"]);
        await saveImage(artwork.images.web.url, imagePath);
        downloaded++;
        console.log("Downloaded " + accession + " - " + card.image);
      }
      cards.push(card);
      counts.set(card.century, (counts.get(card.century) ?? 0) + 1);
    } catch (error) {
      throw new Error(accession + " - " + error.message + (error.cause ? " (" + error.cause.message + ")" : ""), {
        cause: error,
      });
    }
  }

  if (cards.length === 0) throw new Error("No eligible cards with images. The current deck was preserved.");
  await writeAtomically(deckPath, JSON.stringify(cards, null, 2) + "\n");
  for (const image of placeholderImages) {
    await rm(new URL("images/objects/" + image, root), { force: true });
  }
  console.log(cards.length + " cards (" + downloaded + " downloaded, " + reused + " reused, " +
    skipped + " skipped, " + pending + " pending)");
  for (let century = 12; century <= 19; century++) {
    console.log("Century " + century + " - " + (counts.get(century) ?? 0));
  }
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
