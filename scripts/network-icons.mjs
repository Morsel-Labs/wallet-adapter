// Builds src/core/network-icons.ts: each network's mark as one self-contained SVG data URI (no fetch,
// no relative path), the same look as the Morsel wallet's NetworkMark (src/features/network/ui/
// NetworkMark.js there): a rounded tile in the network's gradient with its logo inside, at the
// wallet's scale.
//
//   node scripts/network-icons.mjs
//
// The raster logos in assets/networks/ are the wallet's own (public/assets/networks/*.png and
// public/assets/cookie.png), downscaled to fit 96px (Lanczos, premultiplied alpha) and stored as
// palette PNGs: smaller than WebP at the same fidelity and decoded everywhere. Solana's mark is the
// wallet's SVG, inlined as vectors. A test network shows its network's mark. A network added later
// without a logo asset must not borrow another network's: give it a text mark on its own colour.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const png = (name) => `data:image/png;base64,${readFileSync(join(root, 'assets/networks', `${name}.png`)).toString('base64')}`;

// The wallet's Solana mark (398x312), drawn as vectors.
const SOLANA_LOGO =
  "<defs><linearGradient id='g' x1='360.9' y1='-37.5' x2='141.2' y2='383.3' gradientUnits='userSpaceOnUse'>" +
  "<stop stop-color='#00FFA3'/><stop offset='1' stop-color='#DC1FFF'/></linearGradient></defs><g fill='url(#g)'>" +
  "<path d='M64.6 237.9c2.4-2.4 5.7-3.8 9.2-3.8h317.4c5.8 0 8.7 7 4.6 11.1l-62.7 62.7c-2.4 2.4-5.7 3.8-9.2 3.8H6.5c-5.8 0-8.7-7-4.6-11.1l62.7-62.7z'/>" +
  "<path d='M64.6 3.8C67.1 1.4 70.4 0 73.8 0h317.4c5.8 0 8.7 7 4.6 11.1l-62.7 62.7c-2.4 2.4-5.7 3.8-9.2 3.8H6.5c-5.8 0-8.7-7-4.6-11.1L64.6 3.8z'/>" +
  "<path d='M333.1 120.1c-2.4-2.4-5.7-3.8-9.2-3.8H6.5c-5.8 0-8.7 7-4.6 11.1l62.7 62.7c2.4 2.4 5.7 3.8 9.2 3.8h317.4c5.8 0 8.7-7 4.6-11.1l-62.7-62.7z'/>" +
  '</g>';

// The wallet's LOOK table: tile gradient (CSS angle and stops) and the logo's side as a share of the tile.
const LOOK = {
  SOLANA: { angle: 150, stops: [['#23202F', 0], ['#101018', 0.6], ['#08080C', 1]], scale: 0.56, svg: { w: 398, h: 312, body: SOLANA_LOGO } },
  COOKIE: { angle: 150, stops: [['#FFE9AE', 0], ['#FBC65A', 0.55], ['#F2A93B', 1]], scale: 0.8, png: 'cookie' },
  FOGO: { angle: 150, stops: [['#FF7A45', 0], ['#FF4F1F', 0.6], ['#E8400F', 1]], scale: 1.04, png: 'fogo' },
  X1: { angle: 150, stops: [['#2A2A36', 0], ['#15151D', 0.6], ['#0B0B10', 1]], scale: 0.92, png: 'x1' },
  SONICSVM: { angle: 150, stops: [['#1D2350', 0], ['#10143A', 0.6], ['#0A0D28', 1]], scale: 0.74, png: 'sonicsvm' },
  // Gorbagana's and MorselSVM's artwork is drawn edge to edge; the tile's corners round it.
  GORBAGANA: { angle: 150, stops: [['#3A2263', 0], ['#150A26', 0.6], ['#07030F', 1]], scale: 1, png: 'gorbagana' },
  MORSELSVM: { angle: 180, stops: [['#A492FF', 0], ['#CFC1FB', 0.55], ['#F3DFE6', 1]], scale: 1, png: 'morselsvm' },
  // Solayer's mark is its own green square: drawn edge to edge, the tile's corners round it.
  SOLAYER: { angle: 150, stops: [['#0B5E4C', 0], ['#084D3E', 0.6], ['#063D31', 1]], scale: 1, png: 'solayer' },
};

const N = 100; // viewBox side
const R = 32; // corner radius: the wallet's round(size * 0.32)
const num = (n) => String(+n.toFixed(2));

/** The SVG gradient line for a CSS linear-gradient angle over the square tile. */
function gradientLine(deg) {
  const a = (deg * Math.PI) / 180;
  const dx = Math.sin(a), dy = -Math.cos(a);
  const half = ((Math.abs(dx) + Math.abs(dy)) * N) / 2;
  const c = N / 2;
  return `x1='${num(c - dx * half)}' y1='${num(c - dy * half)}' x2='${num(c + dx * half)}' y2='${num(c + dy * half)}'`;
}

function tile(look, inner) {
  const stops = look.stops.map(([color, at]) => `<stop${at ? ` offset='${at}'` : ''} stop-color='${color}'/>`).join('');
  return (
    `<svg xmlns='http://www.w3.org/2000/svg' width='40' height='40' viewBox='0 0 ${N} ${N}'>` +
    `<defs><linearGradient id='t' gradientUnits='userSpaceOnUse' ${gradientLine(look.angle)}>${stops}</linearGradient>` +
    `<clipPath id='c'><rect width='${N}' height='${N}' rx='${R}'/></clipPath></defs>` +
    `<rect width='${N}' height='${N}' rx='${R}' fill='url(#t)'/>` +
    // The wallet's hairline ring, under the logo like its inset shadow.
    `<rect x='1' y='1' width='${N - 2}' height='${N - 2}' rx='${R - 1}' fill='none' stroke='#fff' stroke-opacity='.3' stroke-width='2'/>` +
    `<g clip-path='url(#c)'>${inner}</g></svg>`
  );
}

function logoBox(scale) {
  const side = N * scale;
  const at = (N - side) / 2;
  return `x='${num(at)}' y='${num(at)}' width='${num(side)}' height='${num(side)}'`;
}

function markSvg(look) {
  // Both keep the logo's aspect and centre it in the box (preserveAspectRatio's default), as the
  // wallet's background-size: contain does.
  const inner = look.svg
    ? `<svg ${logoBox(look.scale)} viewBox='0 0 ${look.svg.w} ${look.svg.h}'>${look.svg.body}</svg>`
    : `<image ${logoBox(look.scale)} href='${png(look.png)}'/>`;
  return tile(look, inner);
}

/** A data URI any <img src> or CSS url() takes: only the characters a URI needs escaped are. */
const dataUri = (svg) =>
  'data:image/svg+xml,' + svg.replace(/[%#<>"\s{}|\\^`]/g, (ch) => '%' + ch.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0'));

const lines = [
  '// Generated by scripts/network-icons.mjs from assets/networks/: do not edit by hand.',
  "// Each network's mark as in the Morsel wallet: its logo on a rounded tile in its colours, one",
  '// self-contained SVG data URI (raster logos embedded as base64 PNG, Solana as vectors).',
  '',
];
for (const [name, look] of Object.entries(LOOK)) {
  lines.push(`export const ${name}_ICON: string =\n  ${JSON.stringify(dataUri(markSvg(look)))};`);
}
const out = join(root, 'src/core/network-icons.ts');
writeFileSync(out, lines.join('\n') + '\n');
for (const [name, look] of Object.entries(LOOK)) console.log(`${name}: ${dataUri(markSvg(look)).length} chars`);
console.log(`wrote ${out}`);
