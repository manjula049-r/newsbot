/**
 * Development utility: renders the twelve labeled editorial illustrations used
 * by the two starter editions through Pollinations' free image endpoint.
 *
 * Usage: node scripts/generate-seed-images.mjs
 * The free endpoint allows roughly one image every 45 seconds per network, so
 * this script paces itself and retries politely. It is never run at app startup.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const ROOT = process.cwd();
const STYLE =
  'Photorealistic editorial photograph for a serious American broadsheet newspaper, natural available light, muted desaturated color grade, fine film grain, high detail, 3:2 landscape composition. No text, no captions, no logos, no watermarks. Not a documentary photograph. ';

const JOBS = [
  {
    file: 'public/images/editions/2026-12-28/01-havana.jpg',
    seed: 101,
    prompt:
      'Dawn over Havana, Cuba, viewed across the harbor toward the old city skyline and a distant fortress silhouette. A single distant plume of gray smoke rises near the port shipyard; no flames visible, no people in the foreground, no identifiable faces. Moody overcast early-morning light, 35mm lens, wide composition with open sky above.',
  },
  {
    file: 'public/images/editions/2026-12-28/02-noreaster.jpg',
    seed: 102,
    prompt:
      "A New England coastal town during a fierce nor'easter: enormous waves crashing over a granite seawall, exploding foam and sea spray, slanting rain, dark slate storm clouds. One tiny lone figure in a yellow rain slicker stands far off with their back turned. Cold blue-gray palette.",
  },
  {
    file: 'public/images/editions/2026-12-28/03-chips.jpg',
    seed: 103,
    prompt:
      'Close-up of advanced AI accelerator chips mounted on server boards inside a dim data center, rows of server racks with tiny amber and teal indicator lights receding into the background, shallow depth of field, macro lens, cool metallic surfaces with warm amber accents. No brand names or logos.',
  },
  {
    file: 'public/images/editions/2026-12-28/04-markets.jpg',
    seed: 104,
    prompt:
      'Wall Street on a gray winter afternoon: a neoclassical stock exchange facade with tall columns and an American flag, seen partly through a rain-streaked window with soft reflections of glowing market screens in the foreground. Blurred pedestrians with umbrellas in the distance, charcoal and slate palette, no readable numbers or text.',
  },
  {
    file: 'public/images/editions/2026-12-28/05-genetics.jpg',
    seed: 105,
    prompt:
      'Editorial still life for a health policy story: a clear glass DNA double helix model on a dark walnut desk beside an open manila insurance file folder and a silver fountain pen, soft window light from the left, shallow depth of field, muted neutral palette, no readable text.',
  },
  {
    file: 'public/images/editions/2026-12-28/06-justice.jpg',
    seed: 106,
    prompt:
      'Somber editorial scene: a lone prison guard tower and coils of razor wire silhouetted against a pale winter dusk sky, long shadows across an empty frosty field, a single small candle glowing at the base of the fence. Muted charcoal, slate and faint amber palette, wide cinematic shot, no people.',
  },
  {
    file: 'public/images/editions/2026-12-27/01-chips-bill.jpg',
    seed: 201,
    prompt:
      'Editorial still life for a story about semiconductor export controls: a circular silicon wafer with iridescent circuitry resting on a dark oak table in the foreground, the United States Capitol dome softly out of focus behind it at dusk. Muted navy and amber palette, no people, no text, no logos.',
  },
  {
    file: 'public/images/editions/2026-12-27/02-cuba-pressure.jpg',
    seed: 202,
    prompt:
      'A gray US Navy amphibious warship silhouette patrolling calm Caribbean waters at golden hour, seen from a distance, a helicopter on the flight deck, no visible hull numbers or flags. Tense mood, wide shot, muted teal and amber tones.',
  },
  {
    file: 'public/images/editions/2026-12-27/03-storm-arrives.jpg',
    seed: 203,
    prompt:
      "A New England coastal village street at dusk before a nor'easter: dark storm clouds gathering over clapboard houses, fishing boats tied up in a small harbor, wet pavement, warm lamps beginning to glow in windows, empty street, no people, no readable signs. Muted blue-gray palette.",
  },
  {
    file: 'public/images/editions/2026-12-27/04-somali-refugees.jpg',
    seed: 204,
    prompt:
      'A quiet main street in Minneapolis in winter: a small neighborhood money-transfer shop with a frosted window and plain sign shapes with no readable lettering, snow falling softly, an American flag and a Somali flag hanging side by side above the door, overcast snow light, muted colors, no people in the foreground.',
  },
  {
    file: 'public/images/editions/2026-12-27/05-ukraine.jpg',
    seed: 205,
    prompt:
      "Somber winter dawn in a residential neighborhood of Kyiv, Ukraine: an apartment block with several shattered windows and a damaged section, thin smoke drifting in the far distance, a fire engine's red glow reflected on the wet street, bare trees, muted steel-blue and gray palette, no casualties, no bodies, no identifiable people.",
  },
  {
    file: 'public/images/editions/2026-12-27/06-box-office.jpg',
    seed: 206,
    prompt:
      'Interior of a grand old movie palace at night: rows of red velvet seats mostly empty, a bright projector beam cutting through darkness toward a glowing blank screen, a single silhouetted usher standing far off in the aisle, warm crimson and gold against deep shadow, wide cinematic shot, no recognizable film characters or titles.',
  },
];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function retryDelayMs(response, body) {
  const header = Number(response.headers.get('retry-after'));
  if (Number.isFinite(header) && header > 0) return (header + 3) * 1000;
  try {
    const parsed = JSON.parse(body);
    const timestamp = parsed?.error?.timestamp ? Date.parse(parsed.error.timestamp) : NaN;
    if (Number.isFinite(timestamp)) {
      const delta = timestamp + 2800 - Date.now();
      if (delta > 0) return delta;
    }
  } catch {
    // ignore non-JSON bodies
  }
  return 48_000;
}

async function generate(job, attempt = 1) {
  const url = new URL(`https://image.pollinations.ai/prompt/${encodeURIComponent(STYLE + job.prompt)}`);
  url.searchParams.set('width', '1280');
  url.searchParams.set('height', '854');
  url.searchParams.set('model', 'flux');
  url.searchParams.set('nologo', 'true');
  url.searchParams.set('seed', String(job.seed));
  try {
    const response = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 DailyChronicleSeedImages/1.0' } });
    const type = response.headers.get('content-type') ?? '';
    if (!response.ok || !type.startsWith('image/')) {
      const body = await response.text();
      const wait = retryDelayMs(response, body);
      if (attempt >= 8) throw new Error(`HTTP ${response.status}: ${body.slice(0, 160)}`);
      console.log(`  rate limited (${response.status}); waiting ${Math.ceil(wait / 1000)}s before retry ${attempt + 1}`);
      await sleep(wait);
      return generate(job, attempt + 1);
    }
    const buffer = Buffer.from(await response.arrayBuffer());
    await writeFile(path.join(ROOT, job.file), buffer);
    console.log(`saved ${job.file} (${Math.round(buffer.length / 1024)} KB)`);
    return true;
  } catch (error) {
    if (attempt >= 8) throw error;
    console.log(`  network error (${error.message}); retrying in 20s`);
    await sleep(20_000);
    return generate(job, attempt + 1);
  }
}

async function main() {
  for (const job of JOBS) {
    await mkdir(path.dirname(path.join(ROOT, job.file)), { recursive: true });
    console.log(`generating ${job.file}…`);
    await generate(job);
    // Respect the free tier's one-image-per-45-seconds limit between successful jobs.
    await sleep(46_000);
  }
  console.log('All seed illustrations are ready.');
}

main().catch((error) => {
  console.error('Seed image generation failed:', error.message);
  process.exit(1);
});
