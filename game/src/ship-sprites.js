// Painterly ship sprites: pre-rendered ship paintings on a solid green
// backing, chroma-keyed to transparency once at load and cached as offscreen
// canvases. The entry stays self-contained: the PNGs live next to this
// module under ./assets/ and are fetched from the same local server, so no
// network is needed at runtime.
//
// Sprite files (bow points LEFT, whole ship + foam wake, centred):
//   kestrel.png          hero sloop, cream-white sails
//   red-eel.png          rival sloop, crimson sails
//   red-eel-crippled.png rival sloop, one sail torn, grey smoke, deck debris
//   black-tide.png       rival galleon, dark slate-purple sails, 3 masts
//
// The backing green sits near (0, 248, 0) but is not exactly pure, so the
// key uses a distance test, not an exact match: a pixel is background when
// its green channel clearly dominates both red and blue. A soft band between
// "surely background" and "surely ship" fades the alpha over ~1 px, which
// kills the green fringe without eating sail edges.
//
// Draw contract: drawShipSprite(ctx, { sail, kind, crippled, sunk, s })
// draws the sprite centred on the current origin (the caller has already
// translated to the ship's waterline point and applied heel / list / sink
// rotation), at width 250 * s. The sprite art is ~2:3 tall-to-wide and its
// waterline sits ~80% down the frame, so the top of the sails lands about
// 133 * s above the origin — level with the name plate. Sunk ships need no
// extra sprite: the caller lists, sinks and fades them in code.

const FILES = {
  kestrel: 'kestrel.png',
  eel: 'red-eel.png',
  eelCrippled: 'red-eel-crippled.png',
  tide: 'black-tide.png',
};

// A pixel is background when green beats both other channels by this much.
const KEY_FLOOR = 62; // below: surely ship, alpha 255
const KEY_CEIL = 108; // above: surely backing, alpha 0 (feather between)

const keyed = new Map(); // file -> keyed offscreen canvas (or null while loading)
const loaders = [];

function keyCanvas(source) {
  const w = source.naturalWidth;
  const h = source.naturalHeight;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d');
  g.drawImage(source, 0, 0);
  const image = g.getImageData(0, 0, w, h);
  const data = image.data;
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const gg = data[i + 1];
    const b = data[i + 2];
    const margin = Math.min(gg - r, gg - b);
    if (margin >= KEY_CEIL) {
      data[i + 3] = 0;
    } else if (margin > KEY_FLOOR) {
      // Feather: fade out across the band so edges get no hard green rim.
      data[i + 3] = Math.round(255 * (KEY_CEIL - margin) / (KEY_CEIL - KEY_FLOOR));
    }
    // margin <= KEY_FLOOR: keep the pixel fully opaque as painted.
  }
  g.putImageData(image, 0, 0);
  return canvas;
}

for (const [name, file] of Object.entries(FILES)) {
  const img = new Image();
  loaders.push(new Promise((resolve) => {
    img.onload = () => {
      try {
        keyed.set(name, keyCanvas(img));
      } catch {
        keyed.set(name, null);
      }
      resolve(true);
    };
    img.onerror = () => {
      keyed.set(name, null);
      resolve(false);
    };
    img.src = new URL(`./assets/${file}`, import.meta.url).href;
  }));
}

// Resolves once every sprite has loaded (or failed); screenshot staging
// waits on this so the first painted frame already shows the ships.
export const spritesReady = Promise.all(loaders);

export function spritesLoaded() {
  return [...keyed.values()].every((canvas) => canvas != null);
}

function pickSprite({ sail, kind, crippled }) {
  if (sail === 'dark' || kind === 'galleon') return keyed.get('tide') ?? null;
  if (sail === 'red') {
    return crippled
      ? (keyed.get('eelCrippled') ?? keyed.get('eel') ?? null)
      : (keyed.get('eel') ?? null);
  }
  return keyed.get('kestrel') ?? null;
}

export function drawShipSprite(ctx, opts) {
  const sprite = pickSprite(opts);
  if (!sprite) return false;
  const s = opts.s ?? 1;
  const w = 250 * s;
  const h = (w * sprite.height) / sprite.width;
  // Origin is the waterline: ~80% of the frame sits above it (sails, masts),
  // ~20% below it (hull foot + foam wake).
  ctx.drawImage(sprite, -w / 2, -h * 0.8, w, h);
  return true;
}
