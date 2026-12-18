// Original layered mountain illustration. Bake the many small trees and facets once.
import sharp from 'sharp';
let seed = 4738;
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
let svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 280" width="2250" height="700">
<defs>
<linearGradient id="sky" x2="0" y2="1"><stop stop-color="#112457"/><stop offset=".44" stop-color="#386bca"/><stop offset=".65" stop-color="#8ac8ff"/><stop offset="1" stop-color="#3456a1"/></linearGradient>
<radialGradient id="glow"><stop stop-color="#d6edff" stop-opacity=".85"/><stop offset=".26" stop-color="#a4d3ff" stop-opacity=".45"/><stop offset="1" stop-color="#477def" stop-opacity="0"/></radialGradient>
<linearGradient id="snow" x2="0.1" y2="1"><stop stop-color="#d5eaff"/><stop offset=".27" stop-color="#78aeff"/><stop offset="1" stop-color="#1d3d82"/></linearGradient>
<linearGradient id="rock" x2=".2" y2="1"><stop stop-color="#3764b2"/><stop offset="1" stop-color="#0f204b"/></linearGradient>
<linearGradient id="lake" x2="0" y2="1"><stop stop-color="#78b2fa"/><stop offset="1" stop-color="#163573"/></linearGradient>
</defs><path fill="url(#sky)" d="M0 0h900v280H0z"/><circle cx="688" cy="92" r="171" fill="url(#glow)"/>`;
const path = (d, c, o = 1) => {
  svg += '<path d="' + d + '" fill="' + c + '" opacity="' + o + '"/>';
};
for (let i = 0; i < 220; i++)
  svg +=
    '<circle cx="' +
    random() * 900 +
    '" cy="' +
    random() * 140 +
    '" r="' +
    (0.25 + random() ** 3 * 1.25) +
    '" fill="#e0f2ff" opacity="' +
    random() +
    '"/>';
svg += '<circle cx="688" cy="92" r="33" fill="#e4f3ff"/>';
for (let i = 0; i < 34; i++) {
  const x = random() * 900,
    y = 90 + random() * 65,
    w = 20 + random() * 140;
  path(`M${x} ${y}l${w} -4 -${w * 0.44} 4z`, '#c1e4ff', random() * 0.22);
}
function ridge(x, y, a, b, amount = 1) {
  if (a - x < 3) return [[x, y]];
  const m = (x + a) / 2,
    h = (y + b) / 2 + (random() - 0.5) * Math.sqrt(a - x) * amount;
  return [...ridge(x, y, m, h, amount), ...ridge(m, h, a, b, amount)];
}
function peaks(arr, c, noise = 1.4) {
  const points = arr.flatMap(([x, y], i) => (i ? ridge(...arr[i - 1], x, y, noise) : []));
  path('M' + points.join(' ') + 'L900 280H0Z', c);
  return points;
}
peaks(
  [
    [0, 186],
    [360, 117],
    [425, 158],
    [546, 87],
    [610, 136],
    [690, 113],
    [709, 132],
    [820, 85],
    [903, 150],
  ],
  '#6292de',
);
peaks(
  [
    [0, 190],
    [290, 169],
    [382, 112],
    [462, 154],
    [584, 99],
    [670, 159],
    [740, 135],
    [791, 148],
    [902, 106],
  ],
  '#4574bf',
);
function mountain(x, y, w, h) {
  const left = ridge(x - w, y + h, x, y, 1.7),
    right = ridge(x, y, x + w, y + h, 1.9);
  path('M' + [...left, ...right].join(' ') + 'v160H0Z', 'url(#rock)');
  for (const [i, [a, b]] of left.entries()) {
    const next = left[i + 1] ?? [x, y];
    const mid = a - (0.14 + random() * 0.68) * w,
      base = b + random() * h * 0.91;
    path(`M${a} ${b}L${next} ${mid} ${base}z`, 'url(#snow)', 0.45 + random() * 0.55);
  }
  const edge = ridge(x - w, y + h, x, y, 1.6);
  path(
    'M' +
      left.join(' ') +
      'L' +
      edge
        .reverse()
        .map(([a, b], i) => [a + random() * i * 0.33, b + random() * 14])
        .join(' ') +
      'Z',
    'url(#snow)',
    0.82,
  );
  for (let i = 0; i < right.length - 1; i++) {
    const [a, b] = right[i];
    path(
      `M${a} ${b}L${right[i + 1]} ${a + (random() - 0.34) * 100} ${b + random() * 85}z`,
      random() < 0.66 ? '#172d69' : '#6391de',
      0.16 + random() * 0.55,
    );
  }
}
mountain(776, 83, 154, 110);
mountain(479, 103, 158, 92);
mountain(585, 63, 182, 139);
mountain(847, 114, 143, 77);
peaks(
  [
    [0, 173],
    [370, 157],
    [480, 177],
    [534, 161],
    [640, 198],
    [684, 207],
    [744, 177],
    [903, 139],
  ],
  '#1e3d7d',
  0.9,
);
path('M0 208H900V280H0Z', 'url(#lake)');
for (let i = 0; i < 470; i++) {
  const x = random() * 900,
    y = 208 + random() * 72;
  path(
    `M${x} ${y}h${random() * 48}l-17 .9z`,
    Math.abs(x - 680) < 17 + random() * 30 ? '#cfe8ff' : '#95caff',
    random() * 0.55,
  );
}
function fir(x, y, h, c) {
  let d = 'M' + x + ' ' + (y - h);
  for (const k of [1, -1]) {
    for (let j = 1; j <= 15; j++) {
      const t = (k === 1 ? j : 16 - j) / 16;
      d +=
        'L' +
        (x + k * h * t * (0.13 + random() * 0.13)) +
        ' ' +
        (y - h + h * (t + 0.05)) +
        ' ' +
        (x + k * h * t * 0.065) +
        ' ' +
        (y - h + h * (t - 0.07));
    }
    d += 'L' + x + ' ' + (k === 1 ? y : y - h);
  }
  path(d + 'Z', c);
}
for (const [x, y, w, h, c, trees] of [
  [0, 130, 624, 213, '#1a3671', 20],
  [748, 217, 160, 151, '#183671', 24],
  [0, 140, 552, 232, '#102755', 45],
  [695, 270, 208, 178, '#0d224a', 56],
  [0, 179, 504, 285, '#0a1939', 86],
  [736, 286, 173, 221, '#081836', 99],
]) {
  let points = ridge(x, y, x + w, h, 0.65);
  path(
    'M' +
      points.join(' ') +
      `L${x + w + (x === 0 ? 44 : -5)} ${x === 0 ? h + 4 : y} ${x === 0 ? 'H' + x : 'V300H' + (x + w) + 'V' + h}Z`,
    c,
  );
  for (const [a, b] of points)
    if (random() > 0.17) fir(a, b + 2, 4 + random() ** 2 * trees * Math.abs((a - 658) / 250), c);
}
svg += '</svg>';
await sharp(Buffer.from(svg)).webp({ quality: 94 }).toFile('public/alpine.webp');
