const lines = {
  chart: '<path d="M3 3v17h18M7 15V9m5 6V5m5 10v-4"/>',
  layout: '<rect x="2.5" y="4" width="19" height="16" rx="2.5"/><path d="M3 9h18m-12 0v11"/>',
  compass: '<circle cx="12" cy="12" r="8.5"/><path d="m15.8 8.2-2.2 5.4-5.4 2.2 2.2-5.4z"/>',
  bookmark: '<path d="M6.5 5a1.5 1.5 0 0 1 1.5-1.5h8A1.5 1.5 0 0 1 17.5 5v15L12 16.2 6.5 20z"/>',
  branch: '<circle cx="7" cy="5" r="2.3"/><circle cx="7" cy="19" r="2.3"/><circle cx="17" cy="6.5" r="2.3"/><path d="M7 7.5v9M7 15c5 0 10-1.7 10-6"/>',
  grid: '<rect x="3.8" y="3.8" width="6.3" height="6.3" rx="1.2"/><rect x="13.9" y="3.8" width="6.3" height="6.3" rx="1.2"/><rect x="3.8" y="13.9" width="6.3" height="6.3" rx="1.2"/><rect x="13.9" y="13.9" width="6.3" height="6.3" rx="1.2"/>',
  claude: '<path d="m12 2 .1 20M2 12l20 .1M4.6 5.4l14.8 13.2M5.2 19.5 18.8 4.6M8 2.9l8 18.2M2.8 16l18.4-8"/>',
  terminal: '<rect x="2.5" y="4" width="19" height="16" rx="3"/><path d="m6.5 8.5 3.4 3.5-3.4 3.5m6.3-.1h4.7"/>',
  community: '<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4.1" ry="9"/><path d="M3 12h18"/>',
  radio: '<circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"/><path d="M8.5 8.4a5 5 0 0 0 0 7.2m7-7.2a5 5 0 0 1 0 7.2M5.5 5.4a9.3 9.3 0 0 0 0 13.2m13-13.2a9.3 9.3 0 0 1 0 13.2"/>',
  layers: '<path d="m3 8 9-4.5L21 8l-9 4.5zM3 12l9 4.5 9-4.5M3 16l9 4.5 9-4.5"/>',
  activity: '<path d="M2 13h5l3-8 4 14 3-8h5"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.6"/><path d="m15.5 15.5 4.8 4.8"/>',
  sort: '<path d="M3 6h17M3 12h12M3 18h7"/>',
  chevron: '<path d="m6.5 9 5.5 5.5L17.5 9"/>',
  refresh: '<path d="M20.2 9A8.4 8.4 0 0 0 6 5.8L3.5 8.4m0-4.7v4.7h4.8m-4.5 6.5A8.4 8.4 0 0 0 18 18.2l2.5-2.6m0 4.7v-4.7h-4.8"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  github: '<path fill="currentColor" stroke="none" d="M12 .9A11.1 11.1 0 0 0 8.49 22.54c.56.1.76-.24.76-.54v-2.09c-3.1.68-3.75-1.32-3.75-1.32-.51-1.29-1.24-1.64-1.24-1.64-1.01-.69.08-.68.08-.68 1.12.08 1.71 1.15 1.71 1.15.99 1.7 2.6 1.21 3.24.93.1-.72.39-1.21.71-1.49-2.47-.28-5.07-1.24-5.07-5.5 0-1.21.43-2.2 1.15-2.98-.11-.28-.5-1.42.11-2.96 0 0 .94-.3 3.05 1.14a10.62 10.62 0 0 1 5.55 0c2.12-1.44 3.05-1.14 3.05-1.14.61 1.54.22 2.68.11 2.96.72.78 1.14 1.77 1.14 2.98 0 4.27-2.6 5.21-5.08 5.49.4.35.76 1.03.76 2.07V22c0 .3.2.65.77.54A11.1 11.1 0 0 0 12 .9Z"/>',
  clock: '<circle cx="12" cy="12" r="8.6"/><path d="M12 7v5.4l3.5 2"/>',
  commit: '<circle cx="12" cy="12" r="4.2"/><path d="M2 12h5.8m8.4 0H22"/>',
  check: '<path d="m4.5 12.5 4.7 4.7L19.7 6.7"/>',
  trash: '<path d="M4 6h16M9 6V3.5h6V6m-9 0 1 14h10l1-14M10 10v6m4-6v6"/>',
  file: '<path d="M6 3.5h8l4 4v13H6zM14 3.5V8h4M9.5 12h5m-5 4h5"/>',
};

export function icon(name, size = 18) {
  return '<svg aria-hidden="true" width="' + size + '" height="' + size +
    '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + (lines[name] || '') + '</svg>';
}

export function hydrateIcons() {
  for (const node of document.querySelectorAll('i[data-icon]')) node.outerHTML = icon(node.dataset.icon);
}

// Small pixel illustrations distinguish skills even when several share a publisher.
const pixels = {
  window: ['11111111111111','12222222222221','11111111111111','10000000000001','10111101111101','10100101000101','10100101111101','10100100000001','10111101111101','10000000000001','11111111111111'],
  phone: ['00011111111000','00012222221000','00010000001000','00010111001000','00010100101000','00010111001000','00010000001000','00010111101000','00010000001000','00012222221000','00011111111000'],
  flag: ['00110000000000','00111111100000','00122222111100','00122222122110','00122222122210','00111111122210','00110000111110','00110000000000','00110000000000','00110000000000','01111000000000'],
  box: ['00000011000000','00001122110000','00112222221100','11222211222211','10112222112201','10001122110001','10100011000101','10110011001101','00110011001100','00001111110000','00000011000000'],
  cloud: ['00000111100000','00001122110000','00111222211000','01122222221100','11222222222110','12222222222221','11111111111111','00000011000000','00010111101000','00011011011000','00000011000000'],
  terminal: ['11111111111111','12222222222221','11111111111111','10000000000001','10110000000001','10011000000001','10001100000001','10011001111001','10110000000001','10000000000001','11111111111111'],
  spark: ['00000010000000','00000011000000','00000122100010','00001122110111','00112222221010','11122222222100','00112222221000','00001122110000','01000122100000','11100011000000','01000010000000'],
  layers: ['00000011000000','00001122110000','00112222221100','11222222222211','00112222221100','11001122110011','00110011001100','11001100110011','00110011001100','00001100110000','00000011000000'],
  book: ['11111100111111','12222211222221','12112211221121','12222211222221','12112211221121','12222211222221','12112211221121','12222211222221','11111111111111','00000111100000','00000011000000'],
  graph: ['01110000001110','01210000001210','01111111111110','00100000000100','00100111100100','00111122111100','00000111100000','00000011000000','00001111110000','00001222210000','00001111110000'],
  film: ['11111111111111','12100100100121','11111111111111','10000000000001','10000110000001','10000121100001','10000121100001','10000110000001','11111111111111','12100100100121','11111111111111'],
};
const themes = [
  [/iphone|mobile|ios|android/, 'phone', 'blue'],
  [/kanban|ui|website|browser|design.system|frontend|slide|figma/, 'window', 'violet'],
  [/flagship|feature.flag/, 'flag', 'rose'],
  [/artifact|package|container|docker/, 'box', 'blue'],
  [/cloud|deploy|hosting|serverless/, 'cloud', 'teal'],
  [/workflow|pipeline|connect|agents?|mcp|graph/, 'graph', 'teal'],
  [/video|image|music|audio|media|remotion/, 'film', 'rose'],
  [/cli|terminal|shell|code|debug|worker/, 'terminal', 'orange'],
  [/research|doc|paper|pdf|learn|guide/, 'book', 'gold'],
  [/creativ|art|canvas|brand|writing/, 'spark', 'rose'],
];
const fallback = [['layers','violet'], ['graph','teal'], ['spark','gold'], ['terminal','orange'], ['box','blue']];
const shapes = {};
for (const [name, grid] of Object.entries(pixels)) {
  const paths = ['', ''];
  grid.forEach((row, y) => [...row].forEach((pixel, x) => {
    if (pixel !== '0') paths[Number(pixel) - 1] += 'M' + x + ' ' + y + 'h1v1h-1Z';
  }));
  shapes[name] = '<svg aria-hidden="true" viewBox="-1 -2 16 15" shape-rendering="crispEdges"><path fill="currentColor" d="' + paths[0] +
    '"/><path fill="currentColor" opacity=".35" d="' + paths[1] + '"/></svg>';
}
export function thumbnail(name) {
  const theme = themes.find(([pattern]) => pattern.test(name.toLowerCase()));
  const [shape, color] = theme ? theme.slice(1) : fallback[[...name].reduce((n, c) => n + c.charCodeAt(0), 0) % fallback.length];
  return '<span class="thumb ' + color + '" aria-hidden="true">' + shapes[shape] + '</span>';
}


const activityCharts = new WeakMap();
const dayMs = 86400000;
const weeks = 26;
const greens = [
  ['#1d333d', '#12242d', '#142b34'],
  ['#24634f', '#163d36', '#185144'],
  ['#38966b', '#225b45', '#286f53'],
  ['#5edc95', '#2b8262', '#389969'],
  ['#a0ffd2', '#42a77a', '#5bc695'],
];

function publicationActivity(entries) {
  const now = new Date();
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const start = today - (now.getUTCDay() + 7 * (weeks - 1)) * dayMs;
  const days = Array(weeks * 7).fill(0);
  let total = 0;
  for (const item of entries) {
    const timestamp = Date.parse(item.publishedAt);
    const index = Math.floor((timestamp - start) / dayMs);
    if (index >= 0 && index < days.length && timestamp < today + dayMs) {
      days[index]++;
      total++;
    }
  }
  return { start, days, total, lastDay: Math.round((today - start) / dayMs) };
}

function paintActivity(canvas, activity) {
  const { width, height } = canvas.getBoundingClientRect();
  if (!width || !height) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const density = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(width * density);
  canvas.height = Math.round(height * density);
  const scale = Math.min(width / 510, height / 245);
  ctx.setTransform(scale * density, 0, 0, scale * density,
    density * (width - scale * 510) / 2, density * (height - scale * 245) / 2);

  const originX = 33, originY = 175;
  const project = (week, day, z = 0) =>
    [originX + week * 14.35 + day * 10.1, originY - week * 3.95 + day * 5.8 - z];
  function face(points, fill) {
    ctx.beginPath();
    ctx.moveTo(...points[0]);
    for (const point of points.slice(1)) ctx.lineTo(...point);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  }
  function line(a, b, color) {
    ctx.beginPath();
    ctx.moveTo(...a);
    ctx.lineTo(...b);
    ctx.strokeStyle = color;
    ctx.lineWidth = 0.8;
    ctx.stroke();
  }

  // A week runs diagonally up the plane. Each tile is one UTC publication day.
  for (let week = 0; week <= weeks; week++) {
    line(project(week, -0.5, -5), project(week, 7.5, -5), '#173039');
  }
  for (let day = 0; day <= 7; day++) {
    line(project(-0.5, day, -5), project(26.5, day, -5), '#173039');
  }
  const maximum = Math.max(...activity.days, 1);
  for (let week = weeks - 1; week >= 0; week--) {
    for (let day = 0; day < 7; day++) {
      const index = week * 7 + day;
      if (index > activity.lastDay) continue;
      const count = activity.days[index];
      const fraction = Math.log1p(count) / Math.log1p(maximum);
      const z = 3 + fraction * 46;
      const level = count ? Math.min(4, Math.ceil(fraction * 4)) : 0;
      const [top, west, south] = greens[level];
      const side = .87;
      const a = project(week, day, z), b = project(week + side, day, z);
      const c = project(week + side, day + side, z), d = project(week, day + side, z);
      face([a, d, project(week, day + side), project(week, day)], west);
      face([d, c, project(week + side, day + side), project(week, day + side)], south);
      face([a, b, c, d], top);
    }
  }

  ctx.font = '10px "IBM Plex Mono", monospace';
  ctx.fillStyle = '#9cb5c3';
  let lastMonth;
  for (let week = 0; week < weeks; week++) {
    const date = new Date(activity.start + week * 7 * dayMs);
    const month = date.getUTCMonth();
    if (month !== lastMonth && (week === 0 || week > 2) && week < 25) {
      const [x, y] = project(week, 8.1, -4);
      ctx.fillText(date.toLocaleDateString('en', { month: 'short', timeZone: 'UTC' }).toUpperCase(), x, y);
    }
    lastMonth = month;
  }
}

export function drawRadar(canvas, entries = []) {
  let chart = activityCharts.get(canvas);
  if (!chart) {
    chart = {};
    const repaint = () => paintActivity(canvas, chart.activity);
    chart.observer = new ResizeObserver(repaint);
    chart.observer.observe(canvas);
    activityCharts.set(canvas, chart);
    document.fonts?.ready.then(repaint);
  }
  chart.activity = publicationActivity(entries);
  canvas.setAttribute('aria-label', chart.activity.total.toLocaleString() +
    ' indexed skills first published in the past 26 calendar weeks. Taller, brighter tiles show more skills on that day.');
  paintActivity(canvas, chart.activity);
}
