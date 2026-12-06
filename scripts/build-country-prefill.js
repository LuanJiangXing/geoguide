#!/usr/bin/env node

'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

const TOPO_URL = 'https://cdn.jsdelivr.net/npm/world-atlas@2/countries-50m.json';
const META_URL = 'https://raw.githubusercontent.com/mledoze/countries/master/countries.json';
const OUT = path.join(__dirname, '..', 'public', 'data', 'country-prefill.json');

const NEIGHBOR_DEG = 6;

const CORE_SHARE = 0.4;

const OVERRIDES = {
  'russia':        { sw: [41.2, 19.6],   ne: [77.7, 180.0] },
  'fiji':          { sw: [-19.2, 177.0], ne: [-16.1, 180.0] },
  'united-states': { sw: [24.5, -125.0], ne: [49.5, -66.9] },
  'norway':        { sw: [57.9, 4.6],    ne: [71.2, 31.1] },
  'new-zealand':   { sw: [-47.3, 166.4], ne: [-34.4, 178.6] },
  'tuvalu':        { sw: [-10.8, 176.1], ne: [-5.6, 179.9] }
};

const TERRITORY_OVERRIDES = {
  'hong-kong': { name: 'Hong Kong SAR' },
  'macau':     { name: 'Macau SAR' },
  'taiwan':    { name: 'Chinese Taipei', noFlag: true }
};

const ALIASES = {
  'turkiye': 'turkey',
  'czechia': 'czech-republic',
  'eswatini': 'swaziland',
  'north-macedonia': 'macedonia',
  'myanmar': 'burma',
  'cape-verde': 'cabo-verde',
  'timor-leste': 'east-timor',
  'ivory-coast': 'cote-d-ivoire',
  'dr-congo': 'democratic-republic-of-the-congo',
  'united-states': 'usa',
  'united-kingdom': 'uk',
  'united-arab-emirates': 'uae',
  'saudi-arabia': 'ksa',
  'south-korea': 'korea',
  'central-african-republic': 'car',
  'bosnia-and-herzegovina': 'bosnia',
  'trinidad-and-tobago': 'trinidad',
  'antigua-and-barbuda': 'antigua',
  'saint-vincent-and-the-grenadines': 'saint-vincent',
  'sao-tome-and-principe': 'sao-tome',
  'papua-new-guinea': 'png',
  'taiwan': 'chinese-taipei',
  'hong-kong': 'hongkong',
  'macau': 'macao'
};

const EXCLUDE = new Set(['antarctica']);

function decodeArcs(topology) {
  const [sx, sy] = topology.transform.scale;
  const [tx, ty] = topology.transform.translate;
  return topology.arcs.map(function(arc) {
    let x = 0, y = 0;
    return arc.map(function(p) {
      x += p[0]; y += p[1];
      return [x * sx + tx, y * sy + ty];
    });
  });
}

function ringPoints(arcIndexes, arcs) {
  const pts = [];
  arcIndexes.forEach(function(idx, i) {
    const arc = idx < 0 ? arcs[~idx].slice().reverse() : arcs[idx];
    pts.push.apply(pts, i === 0 ? arc : arc.slice(1));
  });
  return pts;
}

function ringArea(ring) {
  let sum = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    sum += (ring[j][0] * ring[i][1]) - (ring[i][0] * ring[j][1]);
  }
  return sum / 2;
}

function bboxOf(ring) {
  let s = Infinity, w = Infinity, n = -Infinity, e = -Infinity;
  ring.forEach(function(p) {
    if (p[1] < s) s = p[1];
    if (p[1] > n) n = p[1];
    if (p[0] < w) w = p[0];
    if (p[0] > e) e = p[0];
  });
  return { sw: [s, w], ne: [n, e] };
}

function outerRings(geometry, arcs) {
  let polys;
  if (geometry.type === 'Polygon') {
    polys = [geometry.arcs];
  } else if (geometry.type === 'MultiPolygon') {
    polys = geometry.arcs;
  } else {
    return [];
  }
  return polys.map(function(poly) { return ringPoints(poly[0], arcs); });
}

function centroidOf(ring) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  ring.forEach(function(p) {
    if (p[0] < x0) x0 = p[0];
    if (p[0] > x1) x1 = p[0];
    if (p[1] < y0) y0 = p[1];
    if (p[1] > y1) y1 = p[1];
  });
  return [(x0 + x1) / 2, (y0 + y1) / 2];
}

function countryBbox(rings) {
  if (!rings.length) return null;
  const parts = rings.map(function(ring) {
    return { ring: ring, area: Math.abs(ringArea(ring)), c: centroidOf(ring) };
  });
  parts.sort(function(a, b) { return b.area - a.area; });

  const used = [parts[0]];
  const rest = parts.slice(1);
  let grew = true;
  while (grew && rest.length) {
    grew = false;
    for (let i = rest.length - 1; i >= 0; i--) {
      const p = rest[i];
      const near = used.some(function(u) {
        return Math.abs(u.c[0] - p.c[0]) <= NEIGHBOR_DEG && Math.abs(u.c[1] - p.c[1]) <= NEIGHBOR_DEG;
      });
      if (near || p.area >= CORE_SHARE * parts[0].area) {
        p.viaShare = !near;
        used.push(p);
        rest.splice(i, 1);
        grew = true;
      }
    }
  }

  let s = Infinity, w = Infinity, n = -Infinity, e = -Infinity;
  used.forEach(function(p) {
    const b = bboxOf(p.ring);
    if (b.sw[0] < s) s = b.sw[0];
    if (b.sw[1] < w) w = b.sw[1];
    if (b.ne[0] > n) n = b.ne[0];
    if (b.ne[1] > e) e = b.ne[1];
  });

  const totalArea = parts.reduce(function(sum, p) { return sum + p.area; }, 0);
  const dist = function(p) { return Math.max(Math.abs(parts[0].c[0] - p.c[0]), Math.abs(parts[0].c[1] - p.c[1])); };
  const dropped = rest.filter(function(p) { return p.area / totalArea > 0.02; }).map(function(p) {
    return { share: p.area / totalArea, dist: dist(p), c: p.c };
  });
  const farChained = used.filter(function(p) { return !p.viaShare && dist(p) > 8; }).map(function(p) {
    return { share: p.area / totalArea, dist: dist(p), c: p.c };
  });

  return { sw: [s, w], ne: [n, e], dropped: dropped, farChained: farChained };
}

function slugify(name) {
  return String(name)
    .normalize('NFD').replace(/[̀-ͯ]/g, '')  // Côte d'Ivoire → Cote d'Ivoire
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const round2 = (v) => Math.round(v * 100) / 100;

async function getJSON(url) {
  const cacheFile = path.join(os.tmpdir(), 'geoguide-prefill-' + crypto.createHash('sha1').update(url).digest('hex').slice(0, 12) + '.json');
  if (fs.existsSync(cacheFile)) return JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
  const res = await fetch(url);
  if (!res.ok) throw new Error(url + ' → HTTP ' + res.status);
  const text = await res.text();
  fs.writeFileSync(cacheFile, text);
  console.log('已缓存 ' + url);
  return JSON.parse(text);
}

(async function main() {
  const [topo, meta] = await Promise.all([getJSON(TOPO_URL), getJSON(META_URL)]);
  const arcs = decodeArcs(topo);

  const byCcn3 = new Map();
  meta.forEach(function(c) {
    if (c.ccn3) byCcn3.set(String(c.ccn3), { cca2: (c.cca2 || '').toLowerCase(), name: c.name.common });
  });

  const ringsByCcn3 = new Map();
  const skipped = [];
  topo.objects.countries.geometries.forEach(function(g) {
    const m = byCcn3.get(String(g.id));
    if (!m || !m.cca2) { skipped.push(g.properties && g.properties.name); return; }
    const rings = outerRings(g, arcs);
    if (!rings.length) { skipped.push(g.properties && g.properties.name); return; }
    if (!ringsByCcn3.has(String(g.id))) ringsByCcn3.set(String(g.id), []);
    ringsByCcn3.get(String(g.id)).push.apply(ringsByCcn3.get(String(g.id)), rings);
  });

  const out = {};
  const truncList = [];
  const chainList = [];
  ringsByCcn3.forEach(function(rings, ccn3) {
    const m = byCcn3.get(ccn3);
    const slug = slugify(m.name);
    if (EXCLUDE.has(slug)) return;
    const box = countryBbox(rings);
    if (!box) return;
    if (box.dropped.length) truncList.push({ slug: slug, dropped: box.dropped });
    if (box.farChained.length) chainList.push({ slug: slug, far: box.farChained });
    out[slug] = {
      name: m.name,
      flag: m.cca2,
      sw: [round2(box.sw[0]), round2(box.sw[1])],
      ne: [round2(box.ne[0]), round2(box.ne[1])]
    };
  });

  Object.keys(OVERRIDES).forEach(function(slug) {
    if (!out[slug]) {
      if (slug !== 'tuvalu') { console.warn('override 无对应国家，忽略：' + slug); return; }
      const tu = meta.find((c) => c.cca2 === 'TV');
      out[slug] = { name: tu.name.common, flag: 'tv' };
    }
    out[slug].sw = OVERRIDES[slug].sw.slice();
    out[slug].ne = OVERRIDES[slug].ne.slice();
  });

  Object.keys(TERRITORY_OVERRIDES).forEach(function(slug) {
    if (!out[slug]) return;
    Object.assign(out[slug], TERRITORY_OVERRIDES[slug]);
  });

  const aka = {};
  Object.keys(ALIASES).forEach(function(slug) {
    if (!out[slug]) { console.warn('别名指向不存在的条目，忽略：' + slug); return; }
    aka[ALIASES[slug]] = slug;
  });

  const sorted = {};
  Object.keys(out).sort().forEach(function(k) { sorted[k] = out[k]; });

  const lines = ['"_aka":' + JSON.stringify(aka)].concat(
    Object.keys(sorted).map(function(k) { return JSON.stringify(k) + ':' + JSON.stringify(sorted[k]); })
  );
  fs.writeFileSync(OUT, '{\n' + lines.join(',\n') + '\n}\n');

  console.log('写入 ' + OUT + '：' + Object.keys(sorted).length + ' 条，别名 ' + Object.keys(aka).length + ' 条');
  console.log('无 ISO2/几何、已跳过：' + JSON.stringify(skipped));

  const inverted = Object.keys(sorted).filter(function(k) {
    const c = sorted[k];
    return c.sw[0] >= c.ne[0] || c.sw[1] >= c.ne[1];
  });
  console.log('\n⚠ sw/ne 反了：' + (inverted.length ? JSON.stringify(inverted) : '无'));

  const wide = Object.keys(sorted).filter(function(k) {
    const c = sorted[k];
    return (c.ne[1] - c.sw[1]) > 60 || (c.ne[0] - c.sw[0]) > 60;
  });
  console.log('跨 >60° 的（预填会很宽）：');
  wide.forEach(function(k) {
    const c = sorted[k];
    console.log('  ' + k + '  sw=' + JSON.stringify(c.sw) + ' ne=' + JSON.stringify(c.ne));
  });

  truncList.sort(function(a, b) { return b.dropped[0].share - a.dropped[0].share; });
  console.log('\n国土被切开、丢掉 >2% 的国家（' + truncList.length + ' 个）：');
  truncList.forEach(function(t) {
    const d = t.dropped[0];
    console.log('  ' + t.slug.padEnd(26) + ' 丢掉 ' + (d.share * 100).toFixed(1).padStart(5) + '%  离锚点 ' + d.dist.toFixed(1).padStart(5) + '°  质心 ' + JSON.stringify(d.c.map(function(v) { return Math.round(v * 10) / 10; })) + (OVERRIDES[t.slug] ? '  [已人工覆盖]' : ''));
  });

  chainList.sort(function(a, b) { return b.far[0].dist - a.far[0].dist; });
  console.log('\n链式并入偏远地块（离锚点 >8°）的国家（' + chainList.length + ' 个）：');
  chainList.forEach(function(t) {
    const f = t.far[0];
    console.log('  ' + t.slug.padEnd(26) + ' 共 ' + t.far.length + ' 块，最远 ' + f.dist.toFixed(1).padStart(5) + '°  质心 ' + JSON.stringify(f.c.map(function(v) { return Math.round(v * 10) / 10; })) + (OVERRIDES[t.slug] ? '  [已人工覆盖]' : ''));
  });

  const KNOWN = {
    'paraguay': { sw: [-27.6, -62.6], ne: [-19.3, -54.3] },
    'united-states': { sw: [24.5, -125.0], ne: [49.5, -66.9] }
  };
  console.log('\n与仓库手工值对比（差值）：');
  Object.keys(KNOWN).forEach(function(k) {
    const a = sorted[k], b = KNOWN[k];
    if (!a) { console.log('  ' + k + '：生成数据里没有'); return; }
    console.log('  ' + k + '  Δsw=[' + (a.sw[0] - b.sw[0]).toFixed(1) + ',' + (a.sw[1] - b.sw[1]).toFixed(1)
      + '] Δne=[' + (a.ne[0] - b.ne[0]).toFixed(1) + ',' + (a.ne[1] - b.ne[1]).toFixed(1) + ']');
  });

  console.log('\n样例：');
  ['china', 'japan', 'turkiye', 'singapore', 'maldives', 'south-africa'].forEach(function(k) {
    console.log('  ' + k + ' → ' + JSON.stringify(sorted[k]));
  });
})().catch(function(e) { console.error(e); process.exit(1); });
