import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import puppeteer from 'puppeteer';

const baseline = process.argv[2] && JSON.parse(readFileSync(process.argv[2], 'utf8'));
const rounds = 3;
const rows = [];
async function measure(shape, renderer, worker, sample) {
  await sample();
  const samples = [];
  for (let i = 0; i < rounds; i++) samples.push(await sample());
  const row = { shape, renderer, worker };
  for (const key of Object.keys(samples[0])) {
    const values = samples.map(item => item[key]).sort((a, b) => a - b);
    assert.ok(values.every(n => Number.isFinite(n) && n >= 0), `Invalid ${shape} ${key}`);
    row[key] = Number(values[Math.floor(rounds / 2)].toFixed(2));
  }
  rows.push(row);
}

const browser = await puppeteer.launch({ headless: true });
try {
  for (const renderer of ['dom', 'canvas']) {
    const page = await browser.newPage();
    try {
      await page.setViewport({ width: 1280, height: 800 });
      await page.setContent('<div id="host" style="width:1000px;height:600px;overflow:auto"></div>');
      await page.addStyleTag({ path: 'dist/css/orgchart.css' });
      for (const name of ['web.min', 'viewport.min', 'orgchart']) await page.addScriptTag({ path: `demo/js/${name}.js` });
      await measure('tree-1000', renderer, false, () => page.evaluate(async renderer => {
        const data = { id: 0, name: 'Root', children: Array.from({ length: 27 }, (_, i) => ({
          id: i + 1, name: `Team ${i}`, children: Array.from({ length: 36 }, (_, j) => ({
            id: 28 + i * 36 + j, name: `Person ${i}-${j}`
          }))
        })) };
        let ready;
        const initialized = new Promise(resolve => { ready = resolve; });
        const start = performance.now();
        const chart = new window.OrgChart('#host', { data, renderer, initCompleted: ready });
        await initialized;
        const readyMs = performance.now() - start;
        const edits = performance.now();
        chart.batch(() => {
          for (let i = 900; i < 1000; i++) chart.updateNode(i, { name: `Updated ${i}` });
        });
        const batch100Ms = performance.now() - edits;
        if (chart.getNodeRef(999).data.name !== 'Updated 999') throw new Error('Batch did not commit');
        chart.destroy();
        return { readyMs, batch100Ms };
      }, renderer));
    } finally {
      await page.close();
    }
  }
  for (const shape of ['regular', 'wide', 'deep', 'skew']) {
    for (const worker of [false, true]) await measure(shape, 'canvas', worker, async () => {
      const page = await browser.newPage();
      try {
        await page.setViewport({ width: 1280, height: 800 });
        await page.evaluateOnNewDocument(() => {
          document.addEventListener('layout.orgchart', event => { window.measuredWorker = event.detail.worker; });
        });
        const url = new URL('../demo/1000000-nodes-canvas.html', import.meta.url);
        url.search = new URLSearchParams({ shape, worker: worker ? '1' : '0' });
        await page.goto(url.href);
        await page.waitForFunction(() => document.querySelector('#status')?.textContent.includes('Initialization completed'));
        const measures = await page.evaluate(() => {
          const chart = window.largeOrgChart;
          const status = document.querySelector('#status').textContent;
          const [, generation, ready] = /generation ([\d.]+) ms, ready ([\d.]+) ms/.exec(status);
          const start = performance.now();
          for (let i = 0; i < 50; i++) {
            const id = `n${1000000 - i * 9973}`;
            if (chart.getNodeRef(id).data.id !== id) throw new Error(`Lookup failed: ${id}`);
          }
          const lookup = performance.now() - start;
          if (!chart.centerNode('n1000000')) throw new Error('Cannot center last node');
          const mounted = chart.chart.querySelectorAll('.node:not(.controls-active)').length;
          chart.destroy();
          return { generationMs: Number(generation), readyMs: Number(ready), lookup50Ms: Number(lookup.toFixed(2)),
            mounted, worker: window.measuredWorker === true };
        });
        assert.equal(measures.worker, worker, `${shape}: unexpected layout fallback`);
        assert.equal(measures.mounted, 0, `${shape}: native cards unexpectedly materialized`);
        return { generationMs: measures.generationMs, readyMs: measures.readyMs, lookup50Ms: measures.lookup50Ms };
      } finally {
        await page.close();
      }
    });
  }
  console.table(rows);
  writeFileSync('.build/benchmark.json', JSON.stringify({ browser: await browser.version(), rounds, rows }, null, 2) + '\n');
  if (baseline) for (const row of rows) {
    const label = `${row.shape}/${row.renderer}/worker=${row.worker}`;
    const reference = baseline.rows.find(r => r.shape === row.shape && r.renderer === row.renderer && r.worker === row.worker);
    assert.ok(reference, `Missing baseline: ${label}`);
    for (const metric of ['readyMs', 'batch100Ms', 'lookup50Ms']) {
      if (!(metric in row)) continue;
      const previous = reference[metric];
      assert.ok(Number.isFinite(previous) && previous >= 0, `Invalid baseline: ${label} ${metric}`);
      const limit = previous + Math.max(5, previous * 0.3);
      assert.ok(row[metric] <= limit, `${label} ${metric}: ${row[metric]} ms exceeds ${limit} ms`);
    }
  }
} finally {
  await browser.close();
}
