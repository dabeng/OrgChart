const chai = require('chai');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const puppeteer = require('puppeteer');

const repositoryRoot = path.resolve(__dirname, '../..');
const directions = ['t2b', 'b2t', 'l2r', 'r2l'];
const markerColors = [[240, 30, 30], [25, 180, 75], [250, 180, 25], [45, 90, 240], [170, 55, 210], [25, 190, 200]];

function luminance(rgb) {
  const [r, g, b] = rgb.match(/\d+/g).map(channel => Number(channel) / 255)
    .map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

describe('orgchart browser option compatibility', function () {
  this.timeout(30000);

  let browser;
  let page;

  before(async function () {
    browser = await puppeteer.launch({
      headless: true,
      args: process.platform === 'linux' && process.env.GITHUB_ACTIONS === 'true' ? ['--no-sandbox'] : []
    });
  });

  after(async function () {
    if (browser) {
      await browser.close();
    }
  });

  beforeEach(async function () {
    page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 800 });
    await page.setContent('<!doctype html><html><head></head><body><div id="chart-host"><div id="chart-container"></div></div></body></html>');
    await page.addStyleTag({ path: path.join(repositoryRoot, 'dist/css/orgchart.css') });
    await page.addStyleTag({ content: '#chart-container { position: relative; width: 640px; max-width: calc(100vw - 16px); height: 280px; overflow: auto; } .orgchart.r2l { left: 260px; }' });
    await page.addScriptTag({ path: path.join(repositoryRoot, 'dist/js/orgchart.js') });
  });

  afterEach(async function () {
    if (page) {
      await page.close();
    }
  });

  it('loads the light entry before Canvas and replays field batches without remounting either view', async function () {
    const build = await require('esbuild').build({
      stdin: {
        contents: "import Chart, { loadCanvas } from 'orgchart/light'; window.light = { Chart, loadCanvas };",
        resolveDir: repositoryRoot
      },
      bundle: true, platform: 'browser', write: false, metafile: true
    });
    const entry = Object.entries(build.metafile.inputs).find(([key]) => key.endsWith('light.mjs'))[1];
    chai.expect(entry.imports.every(item => item.kind === 'dynamic-import')).to.equal(true);
    await page.addScriptTag({ content: build.outputFiles[0].text });
    const result = await page.evaluate(async () => {
      const { Chart, loadCanvas } = window.light;
      const host = document.getElementById('chart-container');
      const chart = new Chart(host, { data: { id: 0, name: 'A' }, history: true });
      let earlyError;
      try { chart.setOptions('renderer', 'canvas'); } catch (err) { earlyError = err.message; }
      const results = [];
      const events = [];
      host.addEventListener('changeset.orgchart', e => events.push([e.detail.source, e.detail.changes.length]));
      for (const renderer of ['dom', 'canvas']) {
        if (renderer === 'canvas') {
          await Promise.all([loadCanvas(), loadCanvas()]);
          chart.setOptions('renderer', renderer);
        }
        chart.selectNode(0);
        const root = chart.chart;
        chart.batch(() => {
          chart.updateNode(0, { name: 'B' });
          chart.batch(() => chart.updateNode(0, { custom: 12 }));
        });
        chart.undo();
        const data = chart.getSelectedNode();
        chart.redo();
        results.push([data.name, 'custom' in data, chart.getSelectedNode().custom, chart.chart === root]);
        chart.undo();
      }
      chart.destroy();
      return { earlyError, results, events };
    });
    chai.expect(result.earlyError).to.include('loadCanvas');
    chai.expect(result.results).to.deep.equal([['A', false, 12, true], ['A', false, 12, true]]);
    const sequence = [['edit', 2], ['undo', 2], ['redo', 2], ['undo', 2]];
    chai.expect(result.events).to.deep.equal([...sequence, ...sequence]);
  });

  it('keeps the same edit, event and history contract through the browser ESM entry', async function () {
    const result = await require('esbuild').build({
      stdin: {
        contents: "import Chart from 'orgchart'; import 'orgchart/style.css'; window.ModuleChart = Chart;",
        resolveDir: repositoryRoot
      },
      bundle: true, platform: 'browser', write: false, outdir: 'out'
    });
    const js = result.outputFiles.find(output => output.path.endsWith('.js'));
    const css = result.outputFiles.find(output => output.path.endsWith('.css'));
    chai.expect(css.text).to.include('.orgchart');
    await page.addScriptTag({ content: js.text });
    for (const renderer of ['dom', 'canvas']) {
      const actual = await page.evaluate(renderer => {
        const host = document.getElementById('chart-container');
        const chart = new window.ModuleChart(host, { renderer, history: true, nodeId: 'key',
          data: [{ key: 0, name: 'Root' }, { key: 1, parent_id: 0, name: 'First' }] });
        const events = [];
        const record = event => events.push(event.ref?.id);
        host.addEventListener('selectionchange.orgchart', record);
        const ref = chart.getNodeRef(1);
        ref.select();
        ref.update({ name: 'Edited' });
        chart.setOptions('renderer', renderer === 'dom' ? 'canvas' : 'dom');
        const edited = ref.data.name;
        const parent = ref.parents()[0].key;
        chart.undo();
        const original = ref.data.name;
        chart.redo();
        const restored = ref.data.name;
        host.removeEventListener('selectionchange.orgchart', record);
        chart.destroy();
        return { edited, parent, original, restored, events, charts: host.querySelectorAll('.orgchart').length };
      }, renderer);
      chai.expect(actual).to.deep.equal({
        edited: 'Edited', parent: 0, original: 'First', restored: 'Edited', events: [1], charts: 0
      });
    }
  });

  it('imports legacy graph marks incrementally and retains selection without DOM scans across mounts', async function () {
    const build = await require('esbuild').build({
      stdin: { contents: "import Chart from 'orgchart'; window.EditChart = Chart;", resolveDir: repositoryRoot },
      bundle: true, platform: 'browser', write: false
    });
    await page.addScriptTag({ content: build.outputFiles[0].text });
    const results = await page.evaluate(() => {
      const chart = new window.EditChart(document.getElementById('chart-container'), {
        nodeId: 'key', graphClipboard: true,
        data: { nodes: [{ key: 0, name: 'A' }, { key: 1, name: 'B' }], edges: [{ from: 0, to: 1 }] }
      });
      const [a, b] = chart.chart.querySelectorAll('.graph-stage > .node');
      const results = [];
      const root = chart.chart;
      const original = root.querySelectorAll;
      root.querySelectorAll = function (selector) {
        if (selector.includes('selected')) throw new Error('Selection cannot depend on scanning marked nodes');
        return original.call(this, selector);
      };
      a.classList.add('selected');
      b.classList.add('selected');
      results.push(chart.getSelectedIds());
      b.classList.remove('selected');
      results.push(chart.getSelectedIds());
      chart.setOptions('renderer', 'canvas');
      results.push(chart.getSelectedIds());
      chart.setOptions('renderer', 'dom');
      results.push(chart.getSelectedIds());
      chart.clearSelection();
      results.push(chart.getSelectedIds());
      chart.destroy();
      return results;
    });
    chai.expect(results).to.deep.equal([['0', '1'], ['0'], ['0'], ['0'], []]);
  });

  it('exports routed graph strokes independently of live attributes and ignores retired selection inputs', async function () {
    const build = await require('esbuild').build({
      stdin: { contents: "import Chart from 'orgchart'; window.EditChart = Chart;", resolveDir: repositoryRoot },
      bundle: true, platform: 'browser', write: false
    });
    await page.addScriptTag({ content: build.outputFiles[0].text });
    const result = await page.evaluate(async () => {
      const chart = new window.EditChart(document.getElementById('chart-container'), {
        graphClipboard: true, nodeId: 'key',
        data: { nodes: [{ key: 0, name: 'A' }, { key: 1, name: 'B' }], edges: [{ from: 0, to: 1 }] }
      });
      const card = chart.chart.querySelector('.graph-stage > .node');
      const line = chart.chart.querySelector('.graph-lines path');
      const route = line.getAttribute('d');
      line.removeAttribute('d');
      line.setAttribute('stroke-dasharray', '99 99');
      const exported = new DOMParser().parseFromString(chart.exportSVG(), 'image/svg+xml').querySelector('path');
      const intact = !!route && exported?.getAttribute('d') === route && exported.getAttribute('stroke-dasharray') !== '99 99';
      chart.selectNode(0);
      chart.setOptions('renderer', 'canvas');
      chart.clearSelection();
      card.classList.add('selected');
      await Promise.resolve();
      const canvas = chart.getSelectedIds();
      chart.setOptions('renderer', 'dom');
      const dom = chart.getSelectedIds();
      chart.destroy();
      return { intact, canvas, dom };
    });
    chai.expect(result).to.deep.equal({ intact: true, canvas: [], dom: [] });
  });

  it('keeps Graph connectors at 1px on selection, Canvas paint and SVG export', async function () {
    const build = await require('esbuild').build({
      stdin: { contents: "import Chart from 'orgchart'; window.EditChart = Chart;", resolveDir: repositoryRoot },
      bundle: true, platform: 'browser', write: false
    });
    await page.addScriptTag({ content: build.outputFiles[0].text });
    const result = await page.evaluate(async () => {
      const chart = new window.EditChart(document.getElementById('chart-container'), {
        connectorStyle: { color: '#3571ab' },
        data: { nodes: [{ id: 0, name: 'A' }, { id: 1, name: 'B' }], edges: [{ from: 0, to: 1 }] }
      });
      const width = () => getComputedStyle(chart.chart.querySelector('.graph-lines path')).strokeWidth;
      const exported = () => new DOMParser().parseFromString(chart.exportSVG(), 'image/svg+xml')
        .querySelector('path').getAttribute('stroke-width');
      const normal = width();
      chart.selectNode(0);
      const selected = width(), svg = exported();
      const proto = CanvasRenderingContext2D.prototype;
      const stroke = proto.stroke;
      const paints = new Set();
      proto.stroke = function (...args) {
        if (this.strokeStyle === '#3571ab') paints.add(this.lineWidth);
        return stroke.apply(this, args);
      };
      try {
        chart.setOptions('renderer', 'canvas');
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        return { normal, selected, svg, canvas: [...paints], canvasSvg: exported() };
      } finally {
        proto.stroke = stroke;
        chart.destroy();
      }
    });
    chai.expect(result).to.deep.equal({ normal: '1px', selected: '1px', svg: '1', canvas: [1], canvasSvg: '1' });
  });

  it('exports matching badge text, status dots and curves in both renderers', async function () {
    const build = await require('esbuild').build({
      stdin: { contents: "import Chart from 'orgchart'; window.EditChart = Chart;", resolveDir: repositoryRoot },
      bundle: true, platform: 'browser', write: false
    });
    await page.addScriptTag({ content: build.outputFiles[0].text });
    const results = await page.evaluate(() => ['dom', 'canvas'].map(renderer => {
      const chart = new window.EditChart(document.getElementById('chart-container'), {
        renderer, data: { id: 0, name: 'Root', children: [{ id: 1, name: 'Child' }] },
        nodeStyle: node => node.id === 0 ? { badge: 'R&D', statusColor: '#123456' } : {},
        connectorStyle: { route: 'bezier' }
      });
      const xml = new DOMParser().parseFromString(chart.exportSVG(), 'image/svg+xml');
      const result = {
        labels: [...xml.querySelectorAll('text')].map(el => el.textContent).sort(),
        colors: [...xml.querySelectorAll('circle')].map(el => el.getAttribute('fill')),
        curve: !!xml.querySelector('path[d*="C"]')
      };
      chart.destroy();
      return result;
    }));
    chai.expect(results).to.deep.equal(Array(2).fill({
      labels: ['Child', 'R&D', 'Root'], colors: ['#123456'], curve: true
    }));
  });

  it('runs dynamic layouts in workers and resolves immediate geometry reads without stale replies', async function () {
    const build = await require('esbuild').build({
      stdin: { contents: "import Chart from 'orgchart'; window.EditChart = Chart;", resolveDir: repositoryRoot },
      bundle: true, platform: 'browser', write: false, minify: true
    });
    await page.addScriptTag({ content: build.outputFiles[0].text });
    const cases = await page.evaluate(async () => {
      const host = document.getElementById('chart-container');
      const cases = [];
      for (const kind of ['tree', 'family', 'graph']) {
        const root = { id: 0, name: 'Root' }, a = { id: 1, name: 'Alpha' }, b = { id: 2, name: 'Beta' };
        const data = kind === 'tree' ? { ...root, children: [a, b] } :
          kind === 'family' ? [[{ ...root, children: [[a], [b]] }]] :
            { nodes: [root, a, b], edges: [{ from: 0, to: 1 }, { from: 0, to: 2 }] };
        let ready;
        const initialized = new Promise(resolve => { ready = resolve; });
        const chart = new window.EditChart(host, { renderer: 'canvas', data, workerLayout: true, initCompleted: ready });
        await initialized;
        const results = [];
        const run = async action => {
          const done = new Promise(resolve => host.addEventListener('layout.orgchart', e => resolve(e.detail), { once: true }));
          action();
          const detail = await done;
          const xml = new DOMParser().parseFromString(chart.exportSVG(), 'image/svg+xml');
          results.push([detail.reason, detail.worker, [...xml.querySelectorAll('text')].map(el => el.textContent).sort()]);
        };
        await run(() => chart.hideChildren(0));
        await run(() => chart.showChildren(0));
        await run(() => chart.filterNodes('Beta'));
        await run(() => chart.clearFilter());
        if (kind !== 'graph') await run(() => chart.removeNodes(1));
        chart.hideChildren(0);
        chart.showChildren(0);
        const centered = chart.centerNode(2);
        cases.push({ results, centered });
        chart.destroy();
      }
      return cases;
    });
    cases.forEach(({ results, centered }, i) => {
      const expected = [
        ['visibility', true, ['Root']], ['visibility', true, ['Alpha', 'Beta', 'Root']],
        ['filter', true, ['Beta', 'Root']], ['filter', true, ['Alpha', 'Beta', 'Root']]
      ];
      if (i !== 2) expected.push(['edit', true, ['Beta', 'Root']]);
      chai.expect(results).to.deep.equal(expected);
      chai.expect(centered).to.equal(true);
    });
  });

  it('matches synchronous graph geometry in a worker without cloning business fields', async function () {
    const build = await require('esbuild').build({
      stdin: { contents: "import Chart from 'orgchart'; window.EditChart = Chart;", resolveDir: repositoryRoot },
      bundle: true, platform: 'browser', write: false, minify: true
    });
    await page.addScriptTag({ content: build.outputFiles[0].text });
    const results = await page.evaluate(async () => {
      const host = document.getElementById('chart-container');
      const results = [];
      for (const workerLayout of [false, true]) {
        let ready, detail;
        const initialized = new Promise(resolve => { ready = resolve; });
        if (workerLayout) host.addEventListener('layout.orgchart', event => { detail = event.detail; }, { once: true });
        const chart = new window.EditChart(host, {
          renderer: 'canvas', workerLayout, initCompleted: ready, nodeId: 'key',
          data: { nodes: [0, 1, 2, 3].map(key => ({ key, name: `N${key}`, format: () => key })),
            edges: [{ from: 0, to: 1 }, { from: 1, to: 3 }, { from: 2, to: 3 }, { from: 0, to: 3 }] }
        });
        await initialized;
        results.push({ worker: detail?.worker, svg: chart.exportSVG(), center: chart.centerNode(3) });
        chart.destroy();
      }
      return results;
    });
    chai.expect(results[1].worker).to.equal(true);
    chai.expect(results[1].svg).to.equal(results[0].svg);
    chai.expect(results[1].center).to.equal(true);
  });

  it('matches synchronous family geometry in a real worker and after a blocked worker', async function () {
    const build = await require('esbuild').build({
      stdin: { contents: "import Chart from 'orgchart'; window.EditChart = Chart;", resolveDir: repositoryRoot },
      bundle: true, platform: 'browser', write: false, minify: true
    });
    await page.addScriptTag({ content: build.outputFiles[0].text });
    const results = await page.evaluate(async () => {
      const host = document.getElementById('chart-container');
      const results = [];
      for (const mode of ['sync', 'worker', 'blocked']) {
        if (mode === 'blocked') window.Worker = class { constructor() { throw new Error('blocked'); } };
        let detail, ready;
        const initialized = new Promise(resolve => { ready = resolve; });
        host.addEventListener('layout.orgchart', event => { detail = event.detail; }, { once: true });
        const chart = new window.EditChart(host, {
          renderer: 'canvas', workerLayout: mode !== 'sync', initCompleted: ready, nodeId: 'key',
          verticalLevel: 2,
          data: [[{ key: 0, children: [[{ key: 1, outsider: true }, { key: 2 }], [{ key: 3 }]] },
            { key: 4, children: [[{ key: 5 }]] }]]
        });
        await initialized;
        results.push({ svg: chart.exportSVG(), worker: detail?.worker, error: detail?.error?.message, center: chart.centerNode(2) });
        chart.destroy();
      }
      return results;
    });
    chai.expect(results[1].worker).to.equal(true);
    chai.expect(results[2].worker).to.equal(false);
    chai.expect(results[2].error).to.equal('blocked');
    for (const result of results) {
      chai.expect(result.svg).to.equal(results[0].svg);
      chai.expect(result.center).to.equal(true);
    }
  });

  it('cancels superseded layouts and reports unreadable worker results only once', async function () {
    const build = await require('esbuild').build({
      entryPoints: [path.join(repositoryRoot, 'src/layout/WorkerScheduler.ts')],
      bundle: true, globalName: 'schedulerTest', platform: 'browser', write: false
    });
    await page.addScriptTag({ content: build.outputFiles[0].text });
    const result = await page.evaluate(() => {
      const jobs = [], errors = [];
      let stopped = 0;
      const controller = new AbortController();
      class FakeWorker {
        postMessage() { jobs.push(this); }
        terminate() { stopped++; }
      }
      const scheduler = new window.schedulerTest.WorkerScheduler({
        Worker: FakeWorker, URL, Blob, setTimeout: window.setTimeout.bind(window), clearTimeout: window.clearTimeout.bind(window)
      }, controller.signal);
      const submit = () => scheduler.run('', {}, (_, error) => errors.push(error));
      submit();
      submit();
      jobs[0].onmessage({ data: 'stale' });
      jobs[1].onmessageerror();
      jobs[1].onmessage({ data: 'duplicate' });
      submit();
      controller.abort();
      jobs[2].onmessage({ data: 'aborted' });
      return { errors, stopped };
    });
    chai.expect(result).to.deep.equal({ errors: ['Cannot deserialize layout result'], stopped: 3 });
  });

  it('prunes selected descendants once per batch across renderer switches', async function () {
    const build = await require('esbuild').build({
      stdin: { contents: "import Chart from 'orgchart'; window.EditChart = Chart;", resolveDir: repositoryRoot },
      bundle: true, platform: 'browser', write: false
    });
    await page.addScriptTag({ content: build.outputFiles[0].text });
    const results = await page.evaluate(() => ['dom', 'canvas'].map(renderer => {
      const chart = new window.EditChart(document.getElementById('chart-container'), {
        renderer, nodeId: 'key', data: { key: 0, children: [{ key: 1, children: [{ key: 2 }] }, { key: 3 }] }
      });
      chart.selectNodes([0, 2, 3]);
      chart.setOptions('renderer', renderer === 'dom' ? 'canvas' : 'dom');
      const events = [];
      chart.chart.addEventListener('multiselectionchange.orgchart', event => events.push(event.detail.ids));
      chart.batch(() => {
        chart.removeNodes(1);
        chart.removeNodes(3);
      });
      const selected = chart.getSelectedIds();
      chart.destroy();
      return { events, selected };
    }));
    chai.expect(results).to.deep.equal(Array(2).fill({ events: [[0]], selected: [0] }));
  });

  it('wraps non-root nodes and individual family members identically across engines', async function () {
    const build = await require('esbuild').build({
      stdin: { contents: "import Chart from 'orgchart'; window.EditChart = Chart;", resolveDir: repositoryRoot },
      bundle: true, platform: 'browser', write: false
    });
    await page.addScriptTag({ content: build.outputFiles[0].text });
    const results = await page.evaluate(() => {
      const host = document.getElementById('chart-container');
      const results = [];
      for (const renderer of ['dom', 'canvas']) {
        for (const family of [false, true]) {
          const data = family ? [[{ key: 1, children: [[{ key: 0 }, { key: 2 }]] }]]
            : { key: 1, children: [{ key: 0 }, { key: 2 }] };
          const initial = JSON.stringify(data);
          const chart = new window.EditChart(host, { data, renderer, history: true, nodeId: 'key' });
          const parent = id => chart.getParent(id).key;
          chart.addParent(0, { key: 3 });
          const parents = [parent(0), parent(3), parent(2)];
          chart.setOptions('renderer', renderer === 'dom' ? 'canvas' : 'dom');
          const root = chart.chart;
          chart.undo();
          parents.push(parent(0));
          chart.redo();
          parents.push(parent(0), parent(2));
          results.push({ parents, mounted: root === chart.chart, unchanged: initial === JSON.stringify(data) });
          chart.destroy();
        }
      }
      return results;
    });
    for (const result of results) chai.expect(result).to.deep.equal({
      parents: [3, 1, 1, 1, 3, 1], mounted: true, unchanged: true
    });
  });

  it('routes context menus to graph edges and tree nodes, with cancellation and lifecycle cleanup', async function () {
    await page.evaluate(() => {
      const host = document.querySelector('#chart-container');
      window.events = [];
      for (const name of ['contextmenu', 'contextmenuopen', 'contextmenuclose']) {
        host.addEventListener(`orgchart:${name}`, event => events.push(`${name}:${event.detail.type}`));
      }
      window.chart = new OrgChart(host, {
        data: { nodes: [{ id: 0, name: 'Manager' }, { id: 1, name: 'Team' }], edges: [{ from: 0, to: 1 }] },
        contextMenu(ctx) {
          const label = ctx.type === 'edge' ? `${ctx.edge.from} to ${ctx.edge.to}` : ctx.data.name;
          return [{ label, action: () => events.push(label) }];
        }
      });
    });
    const point = await page.$eval('.graph-lines path[data-from]', path => {
      const p = path.getPointAtLength(path.getTotalLength() / 2).matrixTransform(path.getScreenCTM());
      return { x: p.x, y: p.y };
    });
    await page.mouse.click(point.x, point.y, { button: 'right' });
    await page.keyboard.press('Enter');
    chai.expect(await page.evaluate(() => events)).to.deep.equal([
      'contextmenu:edge', 'contextmenuopen:edge', 'contextmenuclose:edge', '0 to 1'
    ]);
    await page.evaluate(() => {
      chart.init({ data: { id: 'root', name: 'Root' } });
      chart.chart.addEventListener('orgchart:contextmenu', event => event.preventDefault(), { once: true });
    });
    await page.click('#root .title', { button: 'right' });
    chai.expect(await page.$('.oc-context-menu')).to.equal(null);
    await page.click('#root .title', { button: 'right' });
    chai.expect(await page.$eval('.oc-context-menu', el => el.textContent)).to.equal('Root');
    await page.evaluate(() => chart.destroy());
    chai.expect(await page.$('.oc-context-menu')).to.equal(null);
    chai.expect(await page.evaluate(() => events.slice(4))).to.deep.equal([
      'contextmenu:node', 'contextmenu:node', 'contextmenuopen:node', 'contextmenuclose:node'
    ]);
  });

  it('dismisses context menus on viewport changes and chart switches without running actions', async function () {
    await page.evaluate(() => {
      const host = document.querySelector('#chart-container');
      window.closedMenus = 0;
      window.invoked = 0;
      host.addEventListener('orgchart:contextmenuclose', () => closedMenus++);
      window.chart = new OrgChart(host, {
        data: { id: 'first', name: 'First' }, pan: true, zoom: true,
        contextMenu: () => [{ label: 'Run', action: () => invoked++ }]
      });
      chart.chart.style.minHeight = '500px';
      new OrgChart(document.body.appendChild(document.createElement('div')), { data: { id: 'second', name: 'Second' } });
    });
    const changes = [
      () => page.$eval('#chart-container', host => { host.scrollTop = 10; }),
      () => page.evaluate(() => { chart.chart.style.transform = 'translate(15px, 10px)'; }),
      () => page.evaluate(() => chart.setChartScale(chart.chart, 1.2)),
      () => page.$eval('#chart-container', host => { host.style.width = '550px'; }),
      () => page.setViewport({ width: 1000, height: 650 }),
      () => page.focus('#second')
    ];
    for (const change of changes) {
      await page.click('#first .title', { button: 'right' });
      await page.waitForSelector('.oc-context-menu:popover-open');
      await change();
      await page.waitForSelector('.oc-context-menu', { hidden: true, timeout: 2000 });
    }
    chai.expect(await page.evaluate(() => [closedMenus, invoked])).to.deep.equal([changes.length, 0]);
  });

  it('keeps every node and text box action clickable inside a partially visible frame', async function () {
    const iframe = await page.evaluateHandle(() => {
      const frame = document.body.appendChild(document.createElement('iframe'));
      frame.style.cssText = 'position:absolute;left:700px;top:400px;width:900px;height:700px;border:none';
      return frame;
    });
    const frame = await iframe.contentFrame();
    await frame.addStyleTag({ path: path.join(repositoryRoot, 'dist/css/orgchart.css') });
    await frame.addScriptTag({ path: path.join(repositoryRoot, 'dist/js/orgchart.js') });
    await frame.evaluate(() => {
      const host = document.body.appendChild(document.createElement('div'));
      host.style.cssText = 'width:600px;height:440px;overflow:auto';
      window.results = [];
      const chart = new OrgChart(host, {
        data: { nodes: [{ id: 'card', name: 'Card', graphPosition: { x: 480, y: 310 } }], edges: [] },
        graphDraggable: true,
        contextMenu: ctx => ['Cut', 'Copy', 'Delete'].map(label => ({ label, action: () => results.push(`${ctx.type}:${label}`) }))
      });
      chart.chart.style.cssText = 'margin:0;padding:0;min-width:800px;min-height:600px';
      chart.addTextBox({ x: 465, y: 345, width: 100, height: 42, text: 'Note' });
    });
    for (const selector of ['#card .title', '.oc-text-box']) {
      const point = await frame.$eval(selector, el => {
        const rect = el.getBoundingClientRect();
        return [700 + rect.left + 25, 400 + rect.top + 12];
      });
      for (let index = 1; index <= 3; index++) {
        await page.mouse.click(...point, { button: 'right' });
        const menu = await (await frame.$('.oc-context-menu')).boundingBox();
        chai.expect(menu.x + menu.width).to.be.at.most(1280);
        chai.expect(menu.y + menu.height).to.be.at.most(800);
        const button = await (await frame.$(`.oc-context-menu button:nth-child(${index})`)).boundingBox();
        await page.mouse.click(button.x + button.width / 2, button.y + button.height / 2);
      }
    }
    chai.expect(await frame.evaluate(() => results)).to.deep.equal([
      'node:Cut', 'node:Copy', 'node:Delete', 'textBox:Cut', 'textBox:Copy', 'textBox:Delete'
    ]);
    chai.expect(await page.evaluate(() => [scrollX, scrollY])).to.deep.equal([0, 0]);
  });

  it('lets callers replace one right-click target, cancel actions or bypass both menus', async function () {
    const result = await page.evaluate(() => {
      const calls = [];
      const chart = new OrgChart('#chart-container', {
        data: { name: 'Lead' },
        contextMenu(ctx) {
          calls.push(ctx.type);
          if (ctx.type === 'textBox') {
            calls.push(ctx.editor.value);
            return false;
          }
          return null;
        }
      });
      const box = chart.addTextBox({ x: 0, y: 0, text: 'Draft' });
      const rightClick = el => el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
      const native = rightClick(chart.chart);
      const suppressed = rightClick(box);
      chart.chart.addEventListener('orgchart:contextmenu', ({ detail }) => {
        if (detail.type === 'node') detail.respondWith([{
          label: 'Inspect', keepOpen: true, action: (ctx, event) => calls.push(ctx.data.name, event.type)
        }]);
      });
      chart.chart.addEventListener('orgchart:contextmenuaction', event => event.preventDefault(), { once: true });
      rightClick(chart.chart.querySelector('.title'));
      const button = document.querySelector('.oc-context-menu button');
      button.click();
      button.click();
      const open = button.parentElement.matches(':popover-open');
      chart.destroy();
      return { native, suppressed, calls, open };
    });
    chai.expect(result).to.deep.equal({
      native: true, suppressed: false, calls: ['canvas', 'textBox', 'Draft', 'Lead', 'click'], open: true
    });
  });

  it('replaces the builder line menu with custom DOM without selecting the line or leaving stale UI', async function () {
    await familyFixture([[150, 80], [150, 250]], [[1, 2]]);
    await page.evaluate(() => {
      document.querySelector('#workspace').addEventListener('orgchart:contextmenu', ({ detail }) => {
        if (detail.type !== 'edge') return;
        const panel = document.createElement('section');
        panel.id = 'custom-panel';
        panel.textContent = `${detail.edge.from} → ${detail.edge.to}`;
        detail.respondWith(panel);
      });
    });
    const point = await page.$eval('#workspace .graph-hit', path => {
      const p = path.getPointAtLength(path.getTotalLength() / 2).matrixTransform(path.getScreenCTM());
      return { x: p.x, y: p.y };
    });
    await page.mouse.click(point.x, point.y, { button: 'right' });
    chai.expect(await page.$eval('#custom-panel:popover-open', el => el.textContent)).to.equal('builder-1 → builder-2');
    chai.expect(await page.$('.builder-selected-line, #line-actions:popover-open')).to.equal(null);
    await page.keyboard.press('Escape');
    await page.waitForSelector('#custom-panel', { hidden: true });
    chai.expect(await page.$('#custom-panel')).to.equal(null);
  });

  it('edits standalone OrgChart text boxes without builder scripts or changes to tree and graph data', async function () {
    await page.evaluate(() => {
      window.chart = new OrgChart('#chart-container', { data: { id: 'root', name: 'Lead' }, pan: true });
      window.note = chart.addTextBox({ x: 10, y: 5, width: 140, height: 44, text: 'Initial' });
    });
    await page.click('.oc-text-box', { count: 2 });
    await page.$eval('.oc-text-box textarea', field => field.select());
    await page.keyboard.type('New text');
    await page.keyboard.press('Escape');
    const result = await page.evaluate(() => {
      const tree = chart.getHierarchy();
      const data = { nodes: [{ id: 'root', name: 'Lead' }], edges: [] };
      chart.init({ data });
      const notes = chart.getTextBoxes();
      chart.removeTextBox(note);
      const empty = chart.getTextBoxes();
      chart.addTextBox(notes[0]);
      const restored = chart.getTextBoxes();
      const graph = chart.getGraph();
      chart.destroy();
      return { tree, graph, notes, empty, restored, destroyed: chart.getTextBoxes() };
    });
    chai.expect(result.tree).to.deep.equal({ id: 'root' });
    chai.expect(result.graph).to.deep.equal({ nodes: [{ id: 'root', name: 'Lead' }], edges: [] });
    chai.expect(result.notes).to.deep.equal([{ x: 10, y: 5, width: 140, height: 44, text: 'New text' }]);
    chai.expect(result.restored).to.deep.equal(result.notes);
    chai.expect(result.empty).to.deep.equal([]);
    chai.expect(result.destroyed).to.deep.equal([]);
  });

  it('places and moves editable builder text boxes independently of graph updates', async function () {
    await page.goto(pathToFileURL(path.join(repositoryRoot, 'demo', 'build-svg-chart.html')).href);
    await page.$eval('.builder', el => el.scrollIntoView({ block: 'center' }));
    const grid = await (await page.$('#workspace')).boundingBox();
    const x = grid.x + 120, y = grid.y + 100;
    await page.mouse.click(x, y, { button: 'right' });
    await page.click('::-p-aria(Add text box[role="menuitem"])');
    const box = await page.$('#workspace textarea:focus');
    const frame = await page.$('#workspace .oc-text-box');
    const bounds = await frame.boundingBox();
    chai.expect(bounds.x).to.be.closeTo(x, 1);
    chai.expect(bounds.y).to.be.closeTo(y, 1);
    await page.keyboard.type('Team overview');
    await page.mouse.move(x + 24, y + 20);
    await page.mouse.down();
    await page.mouse.move(x + 64, y + 100, { steps: 6 });
    await page.mouse.up();
    const moved = await frame.boundingBox();
    chai.expect(moved.x).to.be.closeTo(bounds.x + 40, 1);
    chai.expect(moved.y).to.be.closeTo(bounds.y + 80, 1);
    const corner = await (await frame.$('.oc-text-resize')).boundingBox();
    await page.mouse.move(corner.x + 8, corner.y + 8);
    await page.mouse.down();
    await page.mouse.move(corner.x + 48, corner.y + 38, { steps: 5 });
    await page.mouse.up();
    const resized = await frame.boundingBox();
    chai.expect(resized.width).to.equal(moved.width + 40);
    chai.expect(resized.height).to.equal(moved.height + 30);
    await page.mouse.click(x + 250, y, { button: 'right' });
    await page.click('.oc-context-menu button:first-child');
    chai.expect(await page.$$('#workspace .node')).to.have.length(1);
    chai.expect(await box.evaluate(el => el.value)).to.equal('Team overview');
    chai.expect(await frame.boundingBox()).to.deep.equal(resized);
    await frame.click({ count: 2 });
    chai.expect(await box.evaluate(el => el === document.activeElement)).to.equal(true);
    await box.evaluate(el => el.select());
    await page.keyboard.press('Delete');
    await page.mouse.click(x, y + 140);
    chai.expect(await page.$('#workspace textarea')).to.equal(null);
  });

  it('keeps text behind pickable nodes and edges and excludes it from connection targets', async function () {
    const { grid } = await familyFixture([[150, 80], [150, 250]], [[1, 2]]);
    const x = grid.x + 400, y = grid.y + 80;
    await page.mouse.click(x, y, { button: 'right' });
    await page.click('::-p-aria(Add text box[role="menuitem"])');
    await page.keyboard.type('Background');
    await page.mouse.move(x + 20, y + 20);
    await page.mouse.down();
    await page.mouse.move(grid.x + 130, y + 20, { steps: 6 });
    await page.mouse.up();
    const title = await (await page.$('#builder-1 .title')).boundingBox();
    const cx = title.x + title.width / 2;
    const behind = await page.$eval('.oc-text-box.selected', box => {
      const r = box.getBoundingClientRect();
      return [r.left, r.right, r.bottom];
    });
    chai.expect(cx).to.be.within(behind[0], behind[1]);
    chai.expect(title.y + title.height + 14).to.be.lessThan(behind[2]);
    await page.mouse.click(cx, title.y + title.height + 14);
    chai.expect(await page.$('.builder-selected-line')).not.to.equal(null);
    await page.hover('#builder-1 .title');
    await page.click('#builder-1 .builder-handle');
    chai.expect(await page.$eval('#builder-status', el => el.textContent)).to.include('Source: Node 1');
    await page.mouse.click(grid.x + 120, y + 24);
    chai.expect(await page.$$('#workspace path[data-from]')).to.have.length(1);
    await page.keyboard.press('Delete');
    chai.expect(await page.$('.oc-text-box')).to.equal(null);
    chai.expect(await page.$$('#workspace .graph-stage > .node')).to.have.length(2);
  });

  it('uses builder context menus to place, copy, paste and delete cards', async function () {
    await page.goto(pathToFileURL(path.join(repositoryRoot, 'demo', 'build-svg-chart.html')).href);
    await page.$eval('.builder', el => el.scrollIntoView({ block: 'center' }));
    const grid = await (await page.$('#workspace')).boundingBox();
    for (const y of [45, 250]) {
      await page.mouse.click(grid.x + 140, grid.y + y, { button: 'right' });
      chai.expect(await page.$('::-p-aria(Paste[role="menuitem"])')).to.equal(null);
      chai.expect(await page.$$eval('.oc-context-menu button:disabled', buttons =>
        buttons.map(el => el.textContent))).to.include.members(['Cut', 'Copy', 'Delete']);
      chai.expect(await page.$eval('.oc-context-menu button:last-child', el => el.disabled)).to.equal(y === 45);
      await page.click('.oc-context-menu button:first-child');
    }
    await page.click('#builder-1 .title', { button: 'right' });
    chai.expect(await page.$$eval('.oc-context-menu button', items => items.map(el => el.textContent)))
      .to.deep.equal(['Cut', 'Copy', 'Delete']);
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    for (const y of [45, 250]) {
      await page.mouse.click(grid.x + 400, grid.y + y, { button: 'right' });
      await page.click('::-p-aria(Paste[role="menuitem"])');
      chai.expect(await page.$eval('#workspace .node.selected .title', el => el.textContent)).to.equal('Node 1');
      const rect = await (await page.$('#workspace .node.selected')).boundingBox();
      chai.expect(rect.x - grid.x).to.be.closeTo(400, 1);
      chai.expect(rect.y - grid.y).to.be.closeTo(y, 1);
    }
    await page.click('#builder-2 .title', { button: 'right' });
    await page.keyboard.press('Escape');
    await page.waitForSelector('.oc-context-menu', { hidden: true });
    await page.click('#builder-2 .title', { button: 'right' });
    await page.click('.oc-context-menu button:last-child');
    chai.expect(await page.$('#builder-2')).to.equal(null);
    chai.expect(await page.$('#builder-1')).not.to.equal(null);
    chai.expect(await page.$('#workspace path[data-from]')).to.equal(null);
  });

  it('builds a chart from a blank grid by dragging palette cards and typed reporting lines, then tidies it', async function () {
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(pathToFileURL(path.join(repositoryRoot, 'demo', 'build-svg-chart.html')).href);
    await page.$eval('.builder', el => el.scrollIntoView({ block: 'center' }));
    const canvas = await page.$('#workspace');
    const statusHeight = () => page.$eval('#builder-status', el => el.getBoundingClientRect().height);
    chai.expect(await statusHeight()).to.be.at.most(1);
    chai.expect(await canvas.evaluate(el => [el.offsetWidth, el.offsetHeight, el.querySelectorAll('.node').length]))
      .to.deep.equal([800, 600, 0]);
    const layout = await canvas.evaluate(el => {
      const grid = el.getBoundingClientRect();
      const panel = el.closest('.builder').getBoundingClientRect();
      const toolbar = document.querySelector('#builder-tools').getBoundingClientRect();
      return { left: grid.left - panel.left, right: panel.right - grid.right, top: grid.top - panel.top,
        toolbarBottom: panel.bottom - toolbar.bottom, toolbarCenter: (toolbar.left + toolbar.right - panel.left - panel.right) / 2 };
    });
    chai.expect(layout.left).to.be.greaterThan(1);
    chai.expect(layout.left).to.be.closeTo(layout.right, 1);
    chai.expect(layout.top).to.be.at.most(1);
    chai.expect(layout.toolbarBottom).to.be.within(1, 32);
    chai.expect(layout.toolbarCenter).to.be.closeTo(0, 1);
    const drag = async (from, x, y, onHover) => {
      const box = await (await page.$(from)).boundingBox();
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.mouse.move(x, y, { steps: 6 });
      if (onHover) await onHover();
      await page.mouse.up();
    };
    const origin = await canvas.boundingBox();
    await drag('[data-node]', origin.x + 275, origin.y + 130, async () => {
      chai.expect(await page.$eval('.builder-node-preview', el => el.textContent)).to.equal('Node');
      chai.expect(await page.$('#workspace .node')).to.equal(null);
    });
    await drag('[data-node]', origin.x + 345, origin.y + 310);
    await drag('[data-node]', origin.x + 185, origin.y + 12);
    await drag('[data-node]', origin.x + 346, origin.y + 311);
    await page.mouse.move(0, 0);
    const cardFace = selector => page.$eval(selector, async card => {
      await Promise.all(card.getAnimations({ subtree: true }).map(animation => animation.finished));
      const title = getComputedStyle(card.querySelector('.title'));
      const surface = getComputedStyle(card.querySelector('.node-surface'));
      return [title.width, title.height, title.font, title.color, surface.backgroundColor, surface.boxShadow];
    });
    chai.expect(await cardFace('[data-node]')).to.deep.equal(await cardFace('#builder-1'));
    await page.click('#builder-1 .title');
    await page.hover('#builder-2 .title');
    chai.expect(await page.$('#builder-1.graph-selected')).not.to.equal(null);
    const handleOpacity = id => page.$eval(`#builder-${id} .builder-handle`, el => getComputedStyle(el).opacity);
    chai.expect(await handleOpacity(1)).to.equal('0');
    chai.expect(await handleOpacity(2)).to.equal('1');
    chai.expect(await page.$$eval('#workspace .node', cards => cards.every(card => getComputedStyle(card).opacity === '1'))).to.be.true;
    await page.mouse.move(0, 0);
    await page.keyboard.press('Tab');
    chai.expect(await page.$('#builder-1 .builder-handle:focus')).not.to.equal(null);
    chai.expect(await handleOpacity(1)).to.equal('1');
    const cards = () => page.$$eval('#workspace .node', list => list.map(card => ({
      id: card.id, name: card.querySelector('.title').textContent, x: card.offsetLeft, y: card.offsetTop
    })).sort((a, b) => a.id.localeCompare(b.id)));
    const manual = await cards();
    chai.expect(manual.map(({ name, x, y }) => [name, x, y]))
      .to.deep.equal([['Node 1', 275, 130], ['Node 2', 345, 310], ['Node 3', 185, 12]]);
    const connect = async (kind, from, to, onHover) => {
      await page.hover(`#builder-${from}`);
      if (kind === 'matrix') await page.keyboard.down('Shift');
      const box = await (await page.$(`#builder-${to}`)).boundingBox();
      let preview;
      await drag(`#builder-${from} .builder-handle`, box.x + box.width / 2, box.y + box.height / 2, async () => {
        preview = await page.$eval('.builder-guide', path => path.getAttribute('d'));
        if (onHover) await onHover();
      });
      if (kind === 'matrix') await page.keyboard.up('Shift');
      const edge = await page.$(`#workspace path[data-from="builder-${from}"][data-to="builder-${to}"]`);
      if (edge) {
        chai.expect(preview).to.be.a('string').and.not.to.be.empty;
        chai.expect(await edge.evaluate(path => path.getAttribute('d'))).to.equal(preview);
      } else chai.expect(preview).to.equal(null);
    };
    const edges = () => page.$$eval('#workspace path[data-from]', list => list.map(path =>
      [path.dataset.from, path.dataset.to, path.dataset.kind, path.getAttribute('stroke-dasharray')]).sort());
    await connect('direct', 1, 2, async () => {
      chai.expect(await page.$eval('.builder-guide', path => getComputedStyle(path).strokeWidth)).to.equal('1px');
      chai.expect(await page.$eval('.builder-guide', path => path.getAttribute('stroke-dasharray'))).to.equal('4 3');
      chai.expect(await page.$eval('.builder-guide', path => {
        const url = getComputedStyle(path).markerEnd.match(/#([^"]+)"\)$/);
        return url && document.getElementById(url[1]) instanceof SVGMarkerElement;
      })).to.equal(true);
      chai.expect(await page.$('#builder-2.builder-target')).not.to.equal(null);
      chai.expect(await edges()).to.deep.equal([]);
    });
    chai.expect(await page.$('#workspace .builder-guide, #workspace .lab-direction')).to.equal(null);
    chai.expect(await page.$eval('#workspace [data-kind="direct"]', path => getComputedStyle(path).strokeWidth)).to.equal('1px');
    chai.expect(await page.evaluate(() => getComputedStyle(document.querySelector('#workspace .graph-hit')).strokeWidth)).to.equal('12px');
    await page.click('#builder-3 .title');
    chai.expect(await page.$('#builder-3.graph-selected')).not.to.equal(null);
    chai.expect(await page.$eval('#workspace [data-from="builder-1"][data-to="builder-2"]',
      path => getComputedStyle(path).opacity)).to.equal('1');
    await connect('matrix', 2, 3);
    const lineWidths = () => page.$$eval('#workspace path[data-from]', paths => paths.map(path => getComputedStyle(path).strokeWidth));
    const normalWidths = await lineWidths();
    await page.click('#builder-2 .title');
    chai.expect(await page.$('#builder-2.graph-selected')).not.to.equal(null);
    chai.expect(await lineWidths()).to.deep.equal(normalWidths);
    const expected = [['builder-1', 'builder-2', 'direct', null], ['builder-2', 'builder-3', 'matrix', '6 4']];
    chai.expect(await edges()).to.deep.equal(expected);
    await connect('direct', 3, 1);
    chai.expect(await page.$eval('#builder-status', el => el.textContent)).to.include('cycle');
    chai.expect(await statusHeight()).to.be.greaterThan(1);
    chai.expect(await cards()).to.deep.equal(manual);
    await drag('#builder-1', origin.x + 450, origin.y + 180);
    chai.expect((await cards())[0].x).to.be.greaterThan(manual[0].x);
    chai.expect(await edges()).to.deep.equal(expected);
    await page.click('#tidy-layout');
    chai.expect(await statusHeight()).to.be.at.most(1);
    const layered = await cards();
    chai.expect(layered[0].y).to.be.within(10, 40);
    chai.expect(layered[1].y).to.be.greaterThan(layered[0].y);
    chai.expect(layered[2].y).to.be.greaterThan(layered[1].y);
    const root = await (await page.$('#builder-1')).boundingBox();
    const grid = await canvas.boundingBox();
    chai.expect(root.x + root.width / 2).to.be.closeTo(grid.x + grid.width / 2, 1);
    chai.expect(layered.map(card => card.x)).to.deep.equal(layered.map(() => layered[0].x));
    await page.click('#tidy-layout');
    chai.expect(await cards()).to.deep.equal(layered);
    chai.expect(await edges()).to.deep.equal(expected);
    chai.expect(await page.$$('#workspace .lab-direction')).to.have.length(1);
    const hoverLine = async (from = 1) => {
      const { x, y } = await page.$eval(`#workspace path[data-from="builder-${from}"]`, path => {
        const point = path.getPointAtLength(path.getTotalLength() / 2).matrixTransform(path.getScreenCTM());
        return { x: point.x, y: point.y };
      });
      await page.mouse.move(x, y);
      return { x, y };
    };
    const accents = new Set();
    for (const theme of ['green', 'red', 'blue']) {
      await page.select('.demo-theme-picker select', theme);
      await page.hover('#builder-1 .title');
      const dot = await page.$eval('#builder-1 .builder-handle', el => getComputedStyle(el, '::after').backgroundColor);
      const hit = '.graph-hit[data-edge="builder-1:builder-2"]';
      chai.expect(await page.$eval(hit, el => getComputedStyle(el).strokeOpacity)).to.equal('0');
      await hoverLine();
      chai.expect(await page.$eval(hit, el => getComputedStyle(el).strokeOpacity)).to.equal('0');
      const [color, width] = await page.$eval('#workspace .builder-hover-line', el =>
        [getComputedStyle(el).stroke, getComputedStyle(el).strokeWidth]);
      chai.expect(color).to.equal(dot);
      chai.expect(width).to.equal('1px');
      accents.add(dot);
    }
    chai.expect(accents.size).to.equal(3);
    const clickLine = async (from = 1, count = 1) => {
      const { x, y } = await hoverLine(from);
      await page.mouse.click(x, y, { count });
    };
    await clickLine(2);
    const selectedLine = await page.waitForSelector('#workspace .builder-selected-line');
    chai.expect(await selectedLine.evaluate(path => getComputedStyle(path).strokeWidth)).to.equal('1px');
    chai.expect(await selectedLine.evaluate(path => path.dataset.from)).to.equal('builder-2');
    chai.expect(await page.$('#line-actions:popover-open')).to.equal(null);
    await clickLine(1, 2);
    chai.expect(await page.$('#line-actions:popover-open')).not.to.equal(null);
    await page.click('#line-actions [value="matrix"]');
    await page.click('#line-actions [type="submit"]');
    chai.expect((await edges())[0][2]).to.equal('matrix');
    await clickLine(1, 2);
    chai.expect(await page.$eval('#line-actions', form => form.innerText)).not.to.include('Delete line');
    await page.keyboard.press('Delete');
    chai.expect(await edges()).to.have.length(2);
    await page.click('#line-actions [value="cancel"]');
    await page.keyboard.press('Delete');
    chai.expect(await edges()).to.deep.equal(expected.slice(1));
    await drag('[data-node]', grid.x + 25, grid.y + 110);
    chai.expect((await cards())[3]).to.include({ x: 25, y: 110 });
    await drag('#builder-1', grid.x + 135, grid.y + 60);
    const movedRoot = await (await page.$('#builder-1')).boundingBox();
    chai.expect(movedRoot.x + movedRoot.width / 2).to.be.closeTo(grid.x + 135, 1);
    await connect('direct', 1, 2);
    const beforeDelete = await cards();
    await clickLine();
    await page.keyboard.press('Delete');
    chai.expect(await edges()).to.deep.equal(expected.slice(1));
    chai.expect(await cards()).to.deep.equal(beforeDelete);
    await connect('direct', 1, 2);
    await connect('direct', 4, 3);
    await page.click('#builder-2 .title');
    await page.mouse.click(grid.x + 20, grid.y + 20);
    await page.keyboard.press('Delete');
    chai.expect(await cards()).to.deep.equal(beforeDelete);
    await page.click('#builder-2 .title');
    await page.keyboard.press('Delete');
    chai.expect(await cards()).to.deep.equal(beforeDelete.filter(card => card.id !== 'builder-2'));
    chai.expect(await edges()).to.deep.equal([['builder-4', 'builder-3', 'direct', null]]);
    chai.expect(errors).to.deep.equal([]);
  });

  it('edits independent notes at points on a builder line without committing dismissed drafts', async function () {
    await page.goto(pathToFileURL(path.join(repositoryRoot, 'demo', 'build-svg-chart.html')).href);
    await page.$eval('.builder', el => el.scrollIntoView({ block: 'center' }));
    const grid = await (await page.$('#workspace')).boundingBox();
    for (const y of [45, 300]) {
      await page.click('[data-node]');
      await page.mouse.click(grid.x + grid.width - 120, grid.y + y);
    }
    await page.hover('#builder-1 .title');
    await page.click('#builder-1 .builder-handle');
    await page.click('#builder-2 .title');
    const edgePath = '#workspace path[data-from="builder-1"]', note = '.builder-line-note';
    const field = '#line-actions [name="annotation"]', save = '#line-actions [type="submit"]';
    const openAt = async fraction => {
      const { x, y } = await page.$eval(edgePath, (p, t) => {
        const point = p.getPointAtLength(p.getTotalLength() * t).matrixTransform(p.getScreenCTM());
        return { x: point.x, y: point.y };
      }, fraction);
      await page.mouse.click(x, y, { count: 2 });
    };
    const notes = () => page.$$eval(note, items => items.map(el => el.textContent));
    const openNote = async () => {
      const { x, y } = await page.evaluate(selector => {
        const box = document.querySelector(selector).getBoundingClientRect();
        return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
      }, note);
      await page.mouse.click(x, y, { count: 2 });
    };
    const tailSide = () => page.evaluate((selector, edge) => {
      const bubble = document.querySelector(selector), path = document.querySelector(edge);
      const anchor = path.getPointAtLength(path.getTotalLength() * .06).matrixTransform(path.getScreenCTM());
      const box = bubble.getBoundingClientRect();
      const left = box.right < anchor.x;
      const x = (anchor.x + (left ? box.right : box.left)) / 2;
      const y = (anchor.y + (box.bottom < anchor.y ? box.bottom - 5 : box.top + 5)) / 2;
      // The tail, outside the label's box but between its corner and the line, belongs to the note.
      if (document.elementFromPoint(x, y) !== bubble) return null;
      return left ? 'left' : 'right';
    }, note, edgePath);
    await openAt(.06);
    chai.expect(await page.$eval('#line-actions :checked', el => el.value)).to.equal('direct');
    await page.click('#line-actions [value="matrix"]');
    await page.type(field, 'At the manager');
    chai.expect(await page.$eval(edgePath, el => el.dataset.kind)).to.equal('direct');
    chai.expect(await notes()).to.deep.equal([]);
    await page.click(save);
    chai.expect(await page.$eval(edgePath, el => el.dataset.kind)).to.equal('matrix');
    chai.expect(await notes()).to.deep.equal(['At the manager']);
    chai.expect(await tailSide()).to.equal('left');
    // At the overlap the opaque annotation, not the manager card, must win hit testing.
    chai.expect(await page.evaluate(selector => {
      const el = document.querySelector(selector);
      const r = el.getBoundingClientRect(), c = document.querySelector('#builder-1').getBoundingClientRect();
      const x = Math.max(r.left, c.left) + 1, y = Math.max(r.top, c.top) + 1;
      return x < Math.min(r.right, c.right) && y < Math.min(r.bottom, c.bottom) && document.elementFromPoint(x, y) === el;
    }, note)).to.equal(true);
    await openAt(.08);
    chai.expect(await page.$eval(field, el => el.value)).to.equal('At the manager');
    chai.expect(await page.$eval('#line-actions :checked', el => el.value)).to.equal('matrix');
    await page.type(field, ' - draft');
    await page.click('#line-actions [value="direct"]');
    await page.click('#line-actions [value="cancel"]');
    await openAt(.8);
    chai.expect(await page.$eval(field, el => el.value)).to.equal('');
    await page.type(field, 'At the report');
    await page.click(save);
    chai.expect(await notes()).to.deep.equal(['At the manager', 'At the report']);
    await openNote();
    await page.type(field, ' - discarded');
    await page.click('#line-actions [value="direct"]');
    await page.mouse.click(grid.x + 10, grid.y + 10);
    chai.expect(await page.$('#line-actions:popover-open')).to.equal(null);
    chai.expect(await page.$eval(edgePath, el => el.dataset.kind)).to.equal('matrix');
    await openNote();
    chai.expect(await page.$eval(field, el => el.value)).to.equal('At the manager');
    await page.$eval(field, el => el.select());
    await page.keyboard.type('Revised');
    await page.click(save);
    await page.click('#tidy-layout');
    chai.expect(await notes()).to.deep.equal(['Revised', 'At the report']);
    chai.expect(await tailSide()).to.equal('right');
    await openNote();
    await page.$eval(field, el => el.select());
    await page.keyboard.press('Delete');
    await page.click(save);
    chai.expect(await notes()).to.deep.equal(['At the report']);
  });

  for (const modifier of ['Control', 'Meta']) {
    it(`handles ${modifier} clipboard shortcuts on standalone mixed SVG selections`, async function () {
      await page.evaluate(() => {
        const host = document.querySelector('#chart-container');
        window.graph = new OrgChart(host, { graphClipboard: true, nodeId: 'key',
          data: { nodes: [{ key: 1, name: 'A', graphPosition: { x: 25, y: 30 } },
            { key: 2, name: 'B', graphPosition: { x: 25, y: 175 } },
            { key: 3, name: 'C', graphPosition: { x: 440, y: 175 } }],
          edges: [{ from: 1, to: 2, kind: 'matrix', appearance: { annotations: [{ text: 'Budget', position: .4 }] } },
            { from: 1, to: 3 }] } });
        graph.addTextBox({ text: 'Memo', x: 210, y: 40, width: 100, height: 55 });
      });
      const state = () => page.evaluate(() => ({ ...graph.getGraph(), boxes: graph.getTextBoxes() }));
      const shortcut = async key => {
        await page.keyboard.down(modifier);
        await page.keyboard.press(key);
        await page.keyboard.up(modifier);
      };
      await page.keyboard.down(modifier);
      for (const item of ['[id="1"] .title', '[id="2"] .title', '.oc-text-box']) await page.click(item);
      await page.keyboard.up(modifier);
      chai.expect(await page.$$('.selected')).to.have.length(3);
      await shortcut('c');
      await shortcut('v');
      await shortcut('v');
      const copies = await state();
      chai.expect(new Set(copies.nodes.map(n => n.key)).size).to.equal(7);
      chai.expect(copies.edges).to.have.length(4);
      chai.expect(copies.edges[1]).to.deep.equal({ from: 1, to: 3 });
      chai.expect(copies.boxes).to.have.length(3);
      for (const [i, start] of [[1, 3], [2, 5]]) {
        chai.expect(copies.edges[i + 1]).to.deep.equal({
          ...copies.edges[0], from: copies.nodes[start].key, to: copies.nodes[start + 1].key
        });
        const a = copies.nodes[start].graphPosition, b = copies.nodes[start + 1].graphPosition;
        chai.expect(b.y - a.y).to.equal(145);
        chai.expect(copies.boxes[i]).to.include({ x: a.x + 185, y: a.y + 10, text: 'Memo', width: 100, height: 55 });
      }
      await shortcut('x');
      chai.expect((await state()).nodes).to.have.length(5);
      chai.expect((await state()).edges).to.deep.equal(copies.edges.slice(0, 3));
      chai.expect((await state()).boxes).to.have.length(2);
      await shortcut('v');
      chai.expect(await state()).to.deep.equal(copies);
      await page.focus('textarea');
      await shortcut('x');
      chai.expect((await state()).nodes).to.have.length(7);
      chai.expect(await page.evaluate(() => graph.canPaste())).to.equal(false);
    });
  }

  it('preserves, replaces and extends a mixed builder selection before running menu actions', async function () {
    const { grid } = await familyFixture([[90, 60], [90, 240]], []);
    await page.mouse.click(grid.x + 260, grid.y + 60, { button: 'right' });
    await page.click('::-p-aria(Add text box[role="menuitem"])');
    await page.keyboard.type('B');
    await page.keyboard.press('Escape');
    const selected = () => page.$$eval('#workspace :is(.selected,.graph-selected)', list => list.map(el => el.id || 'B').sort());
    const rightClick = async (selector, modifier) => {
      if (modifier) await page.keyboard.down(modifier);
      await page.click(selector, { button: 'right' });
      if (modifier) await page.keyboard.up(modifier);
      await page.waitForSelector('.oc-context-menu:popover-open');
    };
    await rightClick('#builder-1 .title', 'Control');
    for (const modifier of [undefined, 'Control']) {
      await page.keyboard.press('Escape');
      await rightClick('#builder-1 .title', modifier);
      chai.expect(await selected()).to.deep.equal(['B', 'builder-1']);
    }
    await page.keyboard.press('Escape');
    await rightClick('#builder-2 .title');
    chai.expect(await selected()).to.deep.equal(['builder-2']);
    await page.keyboard.press('Escape');
    await rightClick('.oc-text-box', 'Meta');
    await page.keyboard.press('Escape');
    await rightClick('#builder-1 .title', 'Control');
    chai.expect(await selected()).to.deep.equal(['B', 'builder-1', 'builder-2']);
    await page.click('::-p-aria(Delete[role="menuitem"])');
    chai.expect(await page.$$('#workspace .node, .oc-text-box')).to.have.length(0);
  });

  it('retains the builder right-click selection when the viewport scrolls', async function () {
    const { grid } = await familyFixture([[90, 60], [90, 240]], []);
    for (const id of [1, 2]) {
      await page.click(`#builder-${id} .title`, { button: 'right' });
      await page.$eval('.builder-viewport', el => { el.scrollTop += 15; });
      await page.waitForSelector('.oc-context-menu', { hidden: true, timeout: 2000 });
      chai.expect(await page.$$eval('.node.selected', cards => cards.map(el => el.id))).to.deep.equal([`builder-${id}`]);
    }
    await page.mouse.click(grid.x + 400, grid.y + 100, { button: 'right' });
    await page.waitForSelector('.oc-context-menu:popover-open');
    await page.$eval('.builder-viewport', el => { el.scrollTop = 0; });
    await page.waitForSelector('.oc-context-menu', { hidden: true, timeout: 2000 });
    chai.expect(await page.$$('.node.selected')).to.have.length(0);
  });

  it('clears a builder marquee on canvas right-click and keeps it cleared after dismissal', async function () {
    const { grid } = await familyFixture([[90, 60]], []);
    await page.mouse.click(grid.x + 260, grid.y + 60, { button: 'right' });
    await page.click('::-p-aria(Add text box[role="menuitem"])');
    await page.keyboard.type('B');
    await page.keyboard.press('Escape');
    const selected = () => page.$$('#workspace :is(.selected,.graph-selected)');
    for (const ctrl of [false, true]) {
      await page.mouse.move(grid.x + 35, grid.y + 20);
      await page.mouse.down();
      await page.mouse.move(grid.x + 490, grid.y + 160, { steps: 4 });
      await page.mouse.up();
      chai.expect(await selected()).to.have.length(2);
      if (ctrl) await page.keyboard.down('Control');
      await page.mouse.click(grid.x + 510, grid.y + 190, { button: 'right' });
      if (ctrl) await page.keyboard.up('Control');
      await page.waitForSelector('::-p-aria(Add node here[role="menuitem"])');
      chai.expect(await selected()).to.have.length(0);
      await page.keyboard.press('Escape');
      chai.expect(await selected()).to.have.length(0);
    }
  });

  it('omits Paste for unreadable, malformed and inconsistent builder clipboards', async function () {
    const { grid } = await familyFixture([[90, 60]], []);
    await page.evaluate(() => {
      const check = OrgChart.prototype.canPaste;
      OrgChart.prototype.canPaste = function () {
        Object.defineProperty(this, 'clipboard', {
          configurable: true,
          get() {
            if (window.invalid === 'unreadable') throw new Error('Cannot read clipboard');
            const base = { nodeId: 'id', nodes: [], boxes: [], edges: [], cut: false, offset: 0 };
            if (window.invalid === 'unsupported') return { text: 'Not a chart' };
            const box = { x: 10, y: 10, width: 100, height: 60, text: 'Note' };
            if (window.invalid === 'malformed') return { ...base, boxes: [{ ...box, width: NaN }] };
            return { ...base, boxes: [box], edges: [{ from: 1, to: 2 }] };
          }
        });
        return check.call(this);
      };
    });
    for (const invalid of ['unreadable', 'unsupported', 'malformed', 'inconsistent']) {
      await page.evaluate(value => { window.invalid = value; }, invalid);
      await page.mouse.click(grid.x + 350, grid.y + 100, { button: 'right' });
      const items = await page.$$eval('.oc-context-menu button:enabled', list => list.map(el => el.textContent));
      chai.expect(items).to.deep.equal(['Add node here', 'Add text box', 'Tidy layout']);
      chai.expect(await page.$('::-p-aria(Paste[role="menuitem"])')).to.equal(null);
      await page.keyboard.press('Escape');
    }
  });

  it('copies, cuts and deletes a mixed builder group from either item, preserving placement and other nodes', async function () {
    const { grid } = await familyFixture([[70, 60], [70, 250]], [[1, 2]]);
    const canvas = (x, y) => page.mouse.click(Math.round(grid.x) + x, Math.round(grid.y) + y, { button: 'right' });
    const action = label => page.click(`::-p-aria(${label}[role="menuitem"])`);
    const selected = () => page.$$eval('#workspace .selected', list => list.map(el =>
      [el.offsetLeft, el.offsetTop]).sort((a, b) => a[0] - b[0]));
    const original = await page.$eval('#builder-1', el => [el.offsetLeft, el.offsetTop]);
    await canvas(original[0] + 160, original[1]);
    await action('Add text box');
    await page.keyboard.type('B');
    await page.keyboard.press('Escape');
    await page.keyboard.down('Control');
    await page.click('#builder-1 .title', { button: 'right' });
    await page.keyboard.up('Control');
    await action('Copy');
    chai.expect(await selected()).to.deep.equal([original, [original[0] + 160, original[1]]]);
    await page.click('.oc-text-box', { button: 'right' });
    chai.expect(await page.$('::-p-aria(Paste[role="menuitem"])')).to.equal(null);
    await page.keyboard.press('Escape');
    await canvas(380, 180);
    await action('Paste');
    chai.expect(await selected()).to.deep.equal([[380, 180], [540, 180]]);
    await page.click('.oc-text-box.selected', { button: 'right' });
    await action('Cut');
    chai.expect(await selected()).to.deep.equal([]);
    chai.expect(await page.$$('#workspace .node')).to.have.length(2);
    chai.expect(await page.$$('.oc-text-box')).to.have.length(1);
    await canvas(350, 305);
    await action('Paste');
    chai.expect(await selected()).to.deep.equal([[350, 305], [510, 305]]);
    await page.click('#builder-1 .title', { button: 'right' });
    await page.keyboard.press('Escape');
    await page.keyboard.down('Control');
    await page.click('.oc-text-box', { button: 'right' });
    await page.keyboard.up('Control');
    await action('Delete');
    chai.expect(await page.$$('#builder-1, .graph-hit, #workspace .selected, .graph-selected')).to.have.length(0);
    chai.expect(await page.$('#builder-2')).not.to.equal(null);
    chai.expect(await page.$$('.oc-text-box')).to.have.length(1);
  });

  it('shares the builder marquee clipboard with the canvas menu and keyboard', async function () {
    const { grid } = await familyFixture([[90, 60], [90, 240]], [[1, 2]]);
    await page.mouse.click(grid.x + 235, grid.y + 60, { button: 'right' });
    await page.click('::-p-aria(Add text box[role="menuitem"])');
    await page.keyboard.type('Group');
    await page.keyboard.press('Escape');
    await page.mouse.move(grid.x + 40, grid.y + 30);
    await page.mouse.down();
    await page.mouse.move(grid.x + 450, grid.y + 160, { steps: 4 });
    await page.mouse.up();
    await page.keyboard.down('Control');
    await page.keyboard.press('x');
    await page.keyboard.up('Control');
    chai.expect(await page.$$('#builder-1, .oc-text-box, .graph-hit')).to.have.length(0);
    await page.mouse.click(grid.x + 650, grid.y + 200, { button: 'right' });
    await page.click('::-p-aria(Paste[role="menuitem"])');
    chai.expect(await page.$$('#builder-1.selected, .oc-text-box.selected')).to.have.length(2);
    const edge = await page.$eval('.oc-text-box', box => ({
      right: box.offsetLeft + box.offsetWidth, gap: box.offsetLeft - document.querySelector('#builder-1').offsetLeft
    }));
    chai.expect(edge).to.deep.equal({ right: grid.width, gap: 145 });
    chai.expect(await page.$$('.graph-hit')).to.have.length(0);
    await page.click('#builder-2', { button: 'right' });
    await page.click('::-p-aria(Copy[role="menuitem"])');
    await page.keyboard.down('Control');
    await page.keyboard.press('v');
    await page.keyboard.up('Control');
    chai.expect(await page.$$('#workspace .node')).to.have.length(3);
    chai.expect(await page.$$('.oc-text-box')).to.have.length(1);
  });

  for (const modifier of ['Control', 'Meta']) {
    it(`only deletes builder lines selected with ${modifier} and preserves the node clipboard`, async function () {
      await familyFixture([[90, 40], [90, 220], [410, 40], [410, 220]], [[1, 2], [3, 4]]);
      const click = async (from, options) => {
        const p = await page.$eval(`.graph-hit[data-oc-from="builder-${from}"]`, path => {
          const q = path.getPointAtLength(path.getTotalLength() / 2).matrixTransform(path.getScreenCTM());
          return [q.x, q.y];
        });
        await page.mouse.click(...p, options);
      };
      await click(1, { count: 2 });
      await page.type('#line-actions [name="annotation"]', 'Manager');
      await page.click('#line-actions [type="submit"]');
      await page.click('#builder-2 .title', { button: 'right' });
      await page.click('::-p-aria(Copy[role="menuitem"])');
      await page.click('#builder-1 .title');
      await click(1, { button: 'right' });
      chai.expect(await page.$$('#workspace :is(.selected, .graph-selected)')).to.have.length(0);
      chai.expect(await page.$$('.builder-selected-line')).to.have.length(1);
      chai.expect(await page.$$eval('.oc-context-menu button:disabled', list => list.map(el => el.textContent)))
        .to.deep.equal(['Cut', 'Copy']);
      chai.expect(await page.$('::-p-aria(Paste[role="menuitem"])')).to.equal(null);
      await page.keyboard.press('Escape');
      await page.keyboard.down(modifier);
      await click(3);
      await click(3);
      chai.expect(await page.$$('.builder-selected-line')).to.have.length(1);
      await click(3);
      for (const key of ['v', 'c', 'x', 'v']) await page.keyboard.press(key);
      await page.keyboard.up(modifier);
      chai.expect(await page.$$('.builder-selected-line')).to.have.length(2);
      chai.expect(await page.$$('#workspace .node')).to.have.length(4);
      await click(modifier === 'Control' ? 1 : 3, { button: 'right' });
      chai.expect(await page.$$eval('.oc-context-menu button:enabled', list => list.map(el => el.textContent))).to.deep.equal(['Delete']);
      await page.click('::-p-aria(Delete[role="menuitem"])');
      chai.expect(await page.$$('.graph-hit, .builder-line-note')).to.have.length(0);
      chai.expect(await page.$$('#workspace :is(.selected, .graph-selected, .builder-selected-line)')).to.have.length(0);
      chai.expect(await page.$$('#workspace .node')).to.have.length(4);
      await page.focus('#workspace');
      await page.keyboard.down(modifier);
      await page.keyboard.press('v');
      await page.keyboard.up(modifier);
      chai.expect(await page.$$('#workspace .node')).to.have.length(5);
      chai.expect(await page.$eval('#workspace .node.selected .title', el => el.textContent)).to.equal('Node 2');
    });
  }

  it('moves an annotated internal line with a builder marquee but drops the external line', async function () {
    const { grid } = await familyFixture([[100, 40], [100, 200], [100, 365]], [[1, 2], [2, 3]]);
    const point = await page.$eval('.graph-hit[data-edge="builder-1:builder-2"]', path => {
      const p = path.getPointAtLength(path.getTotalLength() / 2).matrixTransform(path.getScreenCTM());
      return { x: p.x, y: p.y };
    });
    await page.mouse.click(point.x, point.y, { count: 2 });
    await page.type('#line-actions [name="annotation"]', 'Budget');
    await page.click('#line-actions [type="submit"]');
    await page.mouse.move(grid.x + 40, grid.y + 15);
    await page.mouse.down();
    await page.mouse.move(grid.x + 280, grid.y + 270, { steps: 4 });
    await page.mouse.up();
    chai.expect(await page.$$('.node.selected')).to.have.length(2);
    await page.click('#builder-1 .title', { button: 'right' });
    chai.expect(await page.$$('.node.selected')).to.have.length(2);
    await page.click('::-p-aria(Cut[role="menuitem"])');
    chai.expect(await page.$$('#builder-1, #builder-2, .graph-hit, .builder-line-note')).to.have.length(0);
    await page.mouse.click(grid.x + 390, grid.y + 70, { button: 'right' });
    await page.click('::-p-aria(Paste[role="menuitem"])');
    chai.expect(await page.$$eval('.graph-hit', lines => lines.map(p => p.dataset.edge))).to.deep.equal(['builder-1:builder-2']);
    chai.expect(await page.$eval('.builder-line-note', el => el.textContent)).to.equal('Budget');
    chai.expect(await page.$$('#workspace .node')).to.have.length(3);
  });

  it('cuts only the clicked builder card and pastes it without its lines or notes', async function () {
    const { grid } = await familyFixture([[100, 40], [100, 200], [100, 365]], [[1, 2], [2, 3]]);
    const point = await page.$eval('.graph-hit', path => {
      const p = path.getPointAtLength(path.getTotalLength() / 2).matrixTransform(path.getScreenCTM());
      return { x: p.x, y: p.y };
    });
    await page.mouse.click(point.x, point.y, { count: 2 });
    await page.type('#line-actions [name="annotation"]', 'Reporting line');
    await page.click('#line-actions [type="submit"]');
    chai.expect(await page.$$('.builder-line-note')).to.have.length(1);
    await page.click('#builder-2 .title', { button: 'right' });
    await page.click('::-p-aria(Cut[role="menuitem"])');
    chai.expect(await page.$$('#builder-2, .graph-hit, .builder-line-note')).to.have.length(0);
    chai.expect(await page.$$('#builder-1, #builder-3')).to.have.length(2);
    await page.mouse.click(grid.x + 400, grid.y + 150, { button: 'right' });
    await page.click('::-p-aria(Paste[role="menuitem"])');
    chai.expect(await page.$eval('#builder-2 .title', el => el.textContent)).to.equal('Node 2');
    chai.expect(await page.$$('.graph-hit, .builder-line-note')).to.have.length(0);
  });

  it('selects builder endpoints without recentering and deletes the line with its notes but not the cards', async function () {
    await familyFixture([[70, 40], [70, 250]], [[1, 2]]);
    const click = async (fraction, options) => {
      const { x, y } = await page.$eval('#workspace .graph-hit', (path, t) => {
        const p = path.getPointAtLength(path.getTotalLength() * t).matrixTransform(path.getScreenCTM());
        return { x: p.x, y: p.y };
      }, fraction);
      await page.mouse.click(x, y, options);
    };
    for (const fraction of [.25, .75]) {
      await click(fraction, { count: 2 });
      await page.type('#line-actions [name="annotation"]', 'Note');
      await page.click('#line-actions [type="submit"]');
    }
    chai.expect(await page.$$('.builder-line-note')).to.have.length(2);
    const buttons = '.oc-context-menu button';
    const grid = () => page.$eval('#workspace', el => {
      const { x, y, width, height } = el.getBoundingClientRect();
      return [x, y, width, height];
    });
    const initial = await grid();
    for (const id of [1, 2]) {
      await click(.5, { button: 'right' });
      chai.expect(await page.$$eval(buttons, list => list.map(el => el.textContent))).to.deep.equal([
        'Go to source [Node 1]', 'Go to target [Node 2]', 'Cut', 'Copy', 'Delete'
      ]);
      await page.click(`${buttons}:nth-child(${id})`);
      chai.expect(await page.$$eval('#workspace .node.selected', cards => cards.map(c => c.id))).to.deep.equal([`builder-${id}`]);
      chai.expect(await grid()).to.deep.equal(initial);
    }
    await page.$eval('.builder-viewport', panel => { panel.scrollTop = 80; });
    await click(.5, { button: 'right' });
    await page.click(`${buttons}:first-child`);
    const top = await page.$eval('#builder-1', card =>
      card.getBoundingClientRect().top - card.closest('.builder-viewport').getBoundingClientRect().top);
    chai.expect(top).to.be.closeTo(0, 1);
    await click(.5, { button: 'right' });
    await page.click(`${buttons}:last-child`);
    chai.expect(await page.$$('#workspace path[data-from], .builder-line-note')).to.have.length(0);
    chai.expect(await page.$$('#workspace .node')).to.have.length(2);
  });

  async function familyFixture(positions, edges) {
    await page.goto(pathToFileURL(path.join(repositoryRoot, 'demo', 'build-svg-chart.html')).href);
    await page.$eval('.builder', el => el.scrollIntoView({ block: 'center' }));
    const grid = await (await page.$('#workspace')).boundingBox();
    const place = async (x, y) => {
      await page.click('[data-node]');
      await page.mouse.click(grid.x + x, grid.y + y);
    };
    for (const [x, y] of positions) await place(x, y);
    const beforeEdges = await familyCards();
    for (const [from, to] of edges) {
      await page.hover(`#builder-${from} .title`);
      await page.click(`#builder-${from} .builder-handle`);
      await page.click(`#builder-${to} .title`);
    }
    return { place, grid, beforeEdges };
  }
  const familyCards = () => page.$$eval('#workspace .graph-stage > .node', cards =>
    Object.fromEntries(cards.map(c => [c.id.slice(8), [c.offsetLeft + c.offsetWidth / 2, c.offsetTop]])));
  const branch = (from, to) => `.builder-branch[data-edge="builder-${from}:builder-${to}"]`;
  const ends = selector => page.$eval(selector, p => [0, p.getTotalLength()].map(length => {
    const { x, y } = p.getPointAtLength(length);
    return [x, y];
  }));
  it('drags a mixed builder marquee from either a card or text box without splitting the group', async function () {
    const { grid } = await familyFixture([[90, 70], [90, 240], [550, 240]], [[1, 2]]);
    await page.mouse.click(grid.x + 250, grid.y + 60, { button: 'right' });
    await page.click('::-p-aria(Add text box[role="menuitem"])');
    await page.keyboard.type('Together');
    await page.keyboard.press('Escape');
    await page.mouse.move(grid.x + 35, grid.y + 30);
    await page.mouse.down();
    await page.mouse.move(grid.x + 465, grid.y + 300, { steps: 4 });
    await page.mouse.up();
    const items = () => page.$$eval('#workspace .selected', els =>
      els.map(el => [el.offsetLeft, el.offsetTop]).sort((a, b) => a[1] - b[1]));
    const initial = await items(), fixed = (await familyCards())[3];
    chai.expect(initial).to.have.length(3);
    const line = '.graph-hit[data-oc-from="builder-1"]';
    const endpoints = await ends(line);
    for (const [selector, dx, dy, totalX, totalY] of [
      ['#builder-2 .title', 65, 35, 65, 35], ['.oc-text-box', -25, 20, 40, 55]
    ]) {
      const { x, y } = await (await page.$(selector)).boundingBox();
      await page.mouse.move(x + 20, y + 10);
      await page.mouse.down();
      await page.mouse.move(x + 20 + dx, y + 10 + dy, { steps: 5 });
      await page.mouse.up();
      const shifted = points => points.map(([left, top]) => [left + totalX, top + totalY]);
      chai.expect(await items()).to.deep.equal(shifted(initial));
      chai.expect((await familyCards())[3]).to.deep.equal(fixed);
      chai.expect(await ends(line)).to.deep.equal(shifted(endpoints));
    }
  });

  it('commits Ctrl-selected SVG cards together and rejects a collision on the other card', async function () {
    await page.evaluate(() => {
      window.graph = new OrgChart(document.querySelector('#chart-container'), {
        graphDraggable: true, data: { nodes: [
          { id: 'a', name: 'A', graphPosition: { x: 25, y: 30 } },
          { id: 'b', name: 'B', graphPosition: { x: 25, y: 155 } },
          { id: 'c', name: 'C', graphPosition: { x: 320, y: 155 } }
        ], edges: [] }
      });
    });
    await page.keyboard.down('Control');
    await page.click('#a .title');
    await page.click('#b .title');
    await page.keyboard.up('Control');
    const { x, y } = await (await page.$('#a .title')).boundingBox();
    await page.mouse.move(x + 12, y + 10);
    await page.mouse.down();
    await page.mouse.move(x + 62, y + 10);
    await page.waitForFunction(() => document.querySelector('#b').offsetLeft === 75);
    await page.mouse.move(x + 307, y + 10);
    await page.mouse.up();
    chai.expect(await page.evaluate(() => graph.getGraph().nodes.map(n => n.graphPosition.x))).to.deep.equal([75, 75, 320]);
    chai.expect(await page.$$eval('.node.selected', cards => cards.map(el => el.offsetLeft))).to.deep.equal([75, 75]);
  });

  it('box-selects only builder nodes by intersection or containment, in either drag direction', async function () {
    const { grid, beforeEdges } = await familyFixture([[100, 60], [100, 230], [330, 230]], [[1, 2], [1, 3]]);
    const selected = () => page.$$eval('#workspace .node:is(.selected, .graph-selected)', list => list.map(el => el.id).sort());
    const move = ([x, y]) => page.mouse.move(grid.x + x, grid.y + y, { steps: 4 });
    const dragBox = async (start, end) => { await move(start); await page.mouse.down(); await move(end); };
    const boxStyle = () => page.$eval('.builder-selection-box', el => {
      const { width, height } = el.getBoundingClientRect();
      const { borderTopColor, backgroundColor } = getComputedStyle(el);
      const accent = getComputedStyle(document.querySelector('#builder-1 .builder-handle'), '::after').backgroundColor;
      return { width, height, border: borderTopColor, fill: backgroundColor, accent };
    });
    const start = [70, 140], end = [368, 300];
    const [[x, y], [, bottom]] = await ends(branch(1, 2));
    await page.mouse.click(grid.x + x, grid.y + (y + bottom) / 2);
    chai.expect(await page.$('.builder-selected-line')).not.to.equal(null);
    await dragBox(start, end);
    const green = await boxStyle();
    chai.expect(green.border).to.equal(green.accent);
    chai.expect([green.width, green.height]).to.deep.equal([298, 160]);
    chai.expect(await selected()).to.deep.equal(['builder-2', 'builder-3']);
    await page.mouse.up();
    chai.expect(await page.$('.builder-selection-box, .builder-selected-line')).to.equal(null);
    chai.expect(await selected()).to.deep.equal(['builder-2', 'builder-3']);
    await page.mouse.click(grid.x + 30, grid.y + 40);
    chai.expect(await selected()).to.deep.equal([]);
    await page.keyboard.press('Delete');
    chai.expect(await familyCards()).to.deep.equal(beforeEdges);
    await page.select('.demo-theme-picker select', 'red');
    await page.click('#builder-tools [value="contained"]');
    await dragBox(end, start);
    const red = await boxStyle();
    chai.expect(red.border).to.equal(red.accent).and.not.to.equal(green.border);
    chai.expect(red.fill).not.to.equal(green.fill);
    await page.mouse.up();
    chai.expect(await selected()).to.deep.equal(['builder-2']);
    await page.keyboard.press('Delete');
    chai.expect(Object.keys(await familyCards())).to.deep.equal(['1', '3']);
    chai.expect(await page.$$('#workspace path[data-from]')).to.have.length(1);
    // A box that crosses only a reporting line selects nothing and cannot delete it.
    await dragBox([65, 165], [310, 185]);
    await page.mouse.up();
    await page.keyboard.press('Delete');
    chai.expect(await selected()).to.deep.equal([]);
    chai.expect(await page.$$('#workspace path[data-from]')).to.have.length(1);
  });
  it('joins four builder reports on one non-selectable bus and previews the committed fork', async function () {
    const { place, grid } = await familyFixture([[240, 30], [20, 310], [220, 280], [440, 340], [650, 290]],
      [[1, 2], [1, 3], [1, 4]]);
    const manual = await familyCards();
    await page.hover('#builder-1 .title');
    const handle = await (await page.$('#builder-1 .builder-handle')).boundingBox();
    const to = await (await page.$('#builder-5')).boundingBox();
    await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
    await page.mouse.down();
    await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 6 });
    const preview = await page.$eval('.builder-guide', p => Array.from({ length: 60 }, (_, i) => {
      const { x, y } = p.getPointAtLength(p.getTotalLength() * i / 59);
      return [x, y];
    }));
    await page.mouse.up();
    chai.expect(await familyCards()).to.deep.equal(manual);
    const painted = await page.evaluate(points => {
      const strokes = [...document.querySelectorAll('.builder-bus, .builder-branch[data-edge="builder-1:builder-5"]')];
      return points.every(([x, y]) => strokes.some(p => p.isPointInStroke(new DOMPoint(x, y))));
    }, preview);
    chai.expect(painted).to.equal(true);
    chai.expect(await page.$$('.builder-bus')).to.have.length(1);
    const drops = await Promise.all([2, 3, 4, 5].map(i => ends(branch(1, i))));
    chai.expect(new Set(drops.map(([[, y]]) => y)).size).to.equal(1);
    drops.forEach(([[x], end], i) => {
      chai.expect(end).to.deep.equal(manual[i + 2]);
      chai.expect(x).to.equal(end[0]);
    });
    // Drop an unrelated card across the trunk; it must not be pierced by a shared bus.
    await place(manual[1][0] - 25, manual[1][1] + 85);
    chai.expect(await page.$('#builder-6')).not.to.equal(null);
    chai.expect(await page.$('.builder-bus')).to.equal(null);
    await page.click('#builder-6 .title');
    await page.keyboard.press('Delete');
    chai.expect(await page.$$('.builder-bus')).to.have.length(1);
    await page.click('#tidy-layout');
    const tidy = await familyCards();
    chai.expect(tidy[1][0]).to.be.closeTo((tidy[2][0] + tidy[5][0]) / 2, 1);
    chai.expect(new Set([2, 3, 4, 5].map(i => tidy[i][1])).size).to.equal(1);
    chai.expect(tidy[3][0] - tidy[2][0]).to.equal(tidy[5][0] - tidy[4][0]);
    const [[x, bar], [, end]] = await ends(branch(1, 2));
    const click = (cx, cy, count = 1) => page.mouse.click(grid.x + cx, grid.y + cy, { count });
    await click(x, (bar + end) / 2);
    chai.expect(await page.$('.builder-selected-line')).not.to.equal(null);
    await click((x + tidy[3][0]) / 2, bar);
    await page.keyboard.press('Delete');
    chai.expect(await page.$$('.builder-branch')).to.have.length(4);
    await click(x, (bar + end) / 2, 2);
    await page.type('#line-actions [name="annotation"]', 'first report');
    await page.click('#line-actions [type="submit"]');
    chai.expect(await page.$eval('.builder-line-note', n => n.dataset.edge)).to.equal('builder-1:builder-2');
    await page.click('.builder-line-note', { button: 'right' });
    await page.click('.oc-context-menu button:last-child');
    chai.expect(await page.$('.builder-line-note')).to.equal(null);
    chai.expect(await page.$$('.builder-branch')).to.have.length(3);
    chai.expect(await familyCards()).to.deep.equal(tidy);
  });

  it('keeps the existing builder fork when a new report sits behind a sibling', async function () {
    const { place, grid } = await familyFixture([[240, 32], [72, 254], [323, 274], [558, 244]],
      [[1, 2], [1, 3], [1, 4]]);
    const fork = () => page.$$eval('.builder-bus, .builder-branch:not([data-edge="builder-1:builder-5"])',
      paths => paths.map(p => p.getAttribute('d')));
    const original = await fork();
    chai.expect(original).to.have.length(4);
    await place(96, 423);
    const positions = await familyCards();
    await page.hover('#builder-1 .title');
    await page.click('#builder-1 .builder-handle');
    await page.click('#builder-5 .title');
    chai.expect(await fork()).to.deep.equal(original);
    chai.expect(await familyCards()).to.deep.equal(positions);
    const [tap, end] = await ends(branch(1, 5));
    chai.expect(tap[1]).to.equal((await ends(branch(1, 2)))[0][1]);
    chai.expect(end).to.deep.equal(positions[5]);
    const besideSibling = await page.$eval(branch(1, 5), p => {
      const { offsetLeft: x, offsetTop: y, offsetWidth: w, offsetHeight: h } = document.querySelector('#builder-2');
      const points = Array.from({ length: Math.ceil(p.getTotalLength()) }, (_, i) => p.getPointAtLength(i))
        .filter(q => q.y >= y && q.y <= y + h);
      return points.length && points.every(q => q.x <= x - 6 || q.x >= x + w + 6);
    });
    chai.expect(besideSibling).to.equal(true);
    await page.mouse.click(grid.x + tap[0], grid.y + positions[2][1]);
    chai.expect(await page.$eval('.builder-selected-line', p => p.dataset.edge)).to.equal('builder-1:builder-5');
  });

  it('keeps seven manual builder cards still and tidies shared reports between independent managers', async function () {
    const positions = [[45, 160], [255, 160], [45, 306], [255, 306], [465, 306], [255, 28], [465, 160]];
    const { beforeEdges } = await familyFixture(positions, [[6, 1], [6, 2], [6, 7], [1, 3], [1, 4], [2, 5], [7, 5]]);
    chai.expect(await familyCards()).to.deep.equal(beforeEdges);
    chai.expect(await page.$$('.builder-bus')).to.have.length(2);
    const [a, b] = await ends(branch(7, 5));
    chai.expect(a[0]).to.equal(b[0]);
    chai.expect((await ends(branch(2, 5)))[1][0]).to.be.lessThan(b[0]);
    await page.click('#tidy-layout');
    const tidy = await familyCards();
    chai.expect(await page.$$('.builder-bus')).to.have.length(2);
    for (const [center, left, right] of [[6, 1, 7], [1, 3, 4], [5, 2, 7]]) {
      chai.expect(tidy[right][0]).to.be.greaterThan(tidy[left][0]);
      chai.expect(tidy[center][0]).to.be.closeTo((tidy[left][0] + tidy[right][0]) / 2, 1);
    }
    const arrivals = await Promise.all([2, 7].map(i => ends(branch(i, 5))));
    chai.expect(arrivals[0][1][0]).to.be.lessThan(tidy[5][0]);
    chai.expect(arrivals[1][1][0]).to.be.greaterThan(tidy[5][0]);
    await page.click('#tidy-layout');
    chai.expect(await familyCards()).to.deep.equal(tidy);
  });

  it('reroutes an unrelated SVG edge around a card before the pointer is released', async function () {
    await page.goto(pathToFileURL(path.join(repositoryRoot, 'demo/live-svg-routing.html')).href);
    const setup = await page.evaluate(() => {
      window.dragSnapshot = () => {
        const svg = document.querySelector('.graph-lines');
        return {
          transform: svg.getScreenCTM().toString(),
          cards: Object.fromEntries([...document.querySelectorAll('.graph-stage .node')].map(card =>
            [card.id, [card.offsetLeft, card.offsetTop, card.offsetWidth, card.offsetHeight]])),
          paths: [...svg.querySelectorAll('path')].map(path => path.getAttribute('d'))
        };
      };
      const start = document.querySelector('#park').getBoundingClientRect();
      const end = document.querySelector('.routing-target').getBoundingClientRect();
      return { x: start.x + start.width / 2, y: start.y + start.height / 2,
        endX: end.x + end.width / 2, endY: end.y + end.height / 2 };
    });
    const original = await page.evaluate(() => window.dragSnapshot());
    await page.mouse.move(setup.x, setup.y);
    await page.mouse.down();
    await page.mouse.move(setup.endX, setup.endY);
    await page.waitForFunction(d => window.dragSnapshot().paths[0] !== d, { timeout: 5000 }, original.paths[0]);
    const preview = await page.evaluate(() => {
      const result = window.dragSnapshot();
      const line = document.querySelector('.graph-lines [data-from="a"]');
      const [x, y, w, h] = result.cards.park;
      result.samples = Array.from({ length: Math.ceil(line.getTotalLength()) }, (_, i) => line.getPointAtLength(i))
        .some(p => p.x > x && p.x < x + w && p.y > y && p.y < y + h);
      return result;
    });
    chai.expect(preview.samples).to.equal(false);
    chai.expect(preview.paths[0]).to.match(/^M [\d ]+(?: [HVM] [\d ]+)+$/);
    chai.expect(preview.paths[1]).to.equal(original.paths[1]);
    chai.expect(preview.transform).to.equal(original.transform);
    for (const id of ['a', 'b', 'c', 'd']) chai.expect(preview.cards[id]).to.deep.equal(original.cards[id]);
    const ancestor = await page.$('#a');
    const { x, y, width, height } = await ancestor.boundingBox();
    await page.mouse.move(x + width / 2, y + height / 2);
    await page.waitForSelector('.graph-drop-blocked');
    chai.expect((await page.evaluate(() => window.dragSnapshot())).cards.park).to.deep.equal(preview.cards.park);
    await page.mouse.up();
    const reloaded = await page.evaluate(() => {
      const saved = chart.getGraph();
      const position = saved.nodes.find(node => node.id === 'park').graphPosition;
      chart.init({ data: JSON.parse(JSON.stringify(saved)) });
      return { ...window.dragSnapshot(), position, edges: saved.edges };
    });
    chai.expect(reloaded.position).to.deep.equal({ x: preview.cards.park[0], y: preview.cards.park[1] });
    chai.expect(reloaded.cards).to.deep.equal(preview.cards);
    chai.expect(reloaded.paths).to.deep.equal(preview.paths);
    chai.expect(reloaded.edges).to.deep.equal([{ from: 'a', to: 'b' }, { from: 'c', to: 'd', kind: 'backup' }]);
  });

  it('previews a touch drag on a zoomed SVG chart and restores it on touch cancellation', async function () {
    await page.setViewport({ width: 900, height: 800, hasTouch: true });
    await page.goto(pathToFileURL(path.join(repositoryRoot, 'demo/live-svg-routing.html')).href);
    const position = () => page.$eval('#park', el => [el.offsetLeft, el.offsetTop]);
    const before = await position();
    const start = await page.$eval('.routing-target', el => {
      const r = el.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    });
    await page.mouse.move(start.x, start.y);
    await page.mouse.wheel({ deltaY: 100 });
    await page.waitForFunction(() => document.querySelector('.graph-lines').getScreenCTM().a !== 1);
    const { card, target, original } = await page.evaluate(() => {
      const center = selector => {
        const { x, y, width, height } = document.querySelector(selector).getBoundingClientRect();
        return { x: Math.round(x + width / 2), y: Math.round(y + height / 2) };
      };
      return { card: center('#park'), target: center('.routing-target'),
        original: document.querySelector('[data-from="a"]').getAttribute('d') };
    });
    const client = await page.createCDPSession();
    try {
      await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [card] });
      await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [target] });
      await page.waitForFunction(d => document.querySelector('[data-from="a"]').getAttribute('d') !== d, {}, original);
      chai.expect(await position()).to.not.deep.equal(before);
      await client.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
      await page.waitForFunction(() => !document.querySelector('.graph-dragging'));
      chai.expect(await position()).to.deep.equal(before);
      chai.expect(await page.$eval('[data-from="a"]', el => el.getAttribute('d'))).to.equal(original);
      chai.expect(await page.evaluate(() => chart.getGraph().nodes.find(node => node.id === 'park').graphPosition))
        .to.deep.equal({ x: before[0], y: before[1] });
    } finally {
      await client.detach();
    }
  });

  it('moves an SVG card with its styled endpoints and note, then undoes, reloads and prints the placement', async function () {
    await page.goto(pathToFileURL(path.join(repositoryRoot, 'demo/review/relationship-editor.html')).href);
    await page.select('#placement', 'manual');
    await page.select('#relationship', 'X:Z');
    await page.click('#open-properties');
    await page.select('#line-shape', 'curve');
    await page.select('#line-end-marker', 'triangle');
    await page.type('#line-annotation', 'Coverage note');
    await page.click('#apply-properties');
    const position = () => page.$eval('#working #Z', card => [card.offsetLeft, card.offsetTop]);
    const before = await position();
    const card = await page.$('#working #Z');
    await card.scrollIntoView();
    const rect = await card.boundingBox();
    const x = rect.x + rect.width / 2, y = rect.y + rect.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 54, y - 5);
    await page.waitForFunction(([x, y]) => {
      const card = document.querySelector('#working #Z');
      const path = document.querySelector('#working [data-decoration-for="X:Z"]');
      if (!path) return false;
      const end = path.getPointAtLength(path.getTotalLength());
      return card.offsetLeft === x + 54 && card.offsetTop === y - 5 &&
        end.y === card.offsetTop && end.x >= card.offsetLeft && end.x <= card.offsetLeft + card.offsetWidth &&
        document.querySelector('#working svg').textContent.includes('Coverage note');
    }, { timeout: 5000 }, before);
    await page.mouse.up();
    const moved = await position();
    await page.click('#undo');
    chai.expect(await position()).to.deep.equal(before);
    await page.click('#redo');
    chai.expect(await position()).to.deep.equal(moved);
    await page.click('#save');
    const saved = await page.$eval('#json', field => JSON.parse(field.value));
    chai.expect(saved.nodes.find(node => node.id === 'Z').graphPosition).to.deep.equal({ x: moved[0], y: moved[1] });
    chai.expect(saved.edges.find(edge => edge.from === 'X' && edge.to === 'Z').appearance).to.include({ shape: 'curve', endMarker: 'triangle' });
    await page.click('#load');
    chai.expect(await position()).to.deep.equal(moved);
    await page.click('#preview-print');
    const sheets = await page.$$eval('#print-sheets .lab-sheet', list => list.map(el => el.querySelector('svg').textContent));
    chai.expect(sheets).to.have.length(1);
    chai.expect(sheets[0]).to.include('Coverage note');
  });

  it('takes the selected service proposal into a printable cross-referenced booklet without a file round trip', async function () {
    await page.goto(pathToFileURL(path.join(repositoryRoot, 'demo/service-coverage.html')).href);
    await page.select('#transfer-service', 'service-Expenses');
    await page.click('#backups'); // Display filters must not drop backup assignments from the draft.
    const targetPromise = browser.waitForTarget(t => t.opener() === page.target() && t.url().endsWith('#service-transfer'));
    await page.click('#review-transfer');
    const reviewer = await (await targetPromise).page();
    try {
      await reviewer.waitForSelector('.book-sheet');
      await reviewer.emulateMediaType('print');
      const result = await reviewer.evaluate(() => {
        const sheets = [...document.querySelectorAll('.book-sheet')];
        const service = sheets.find(s => s.querySelector('h3').textContent.startsWith('Expenses ['));
        return { count: sheets.length, sources: service.innerText, rows: [...service.querySelectorAll('tbody tr')].map(tr => {
          const link = tr.querySelector('a');
          const target = document.querySelector(link.hash);
          const ref = tr.querySelector('span').textContent;
          const back = [...target.querySelectorAll('tbody tr')].find(row => row.querySelector('span').textContent === ref);
          return [tr.cells[1].textContent, tr.cells[3].textContent, back.querySelector('a').hash === '#' + service.id];
        }) };
      });
      chai.expect(result.sources).to.include('Proposed service coverage');
      chai.expect(result.rows).to.have.deep.members([['IT [team-IT]', 'Backup → Owner', true],
        ['Payroll [team-Payroll]', 'Owner → Backup', true]]);
      const pdf = Buffer.from(await reviewer.pdf({ preferCSSPageSize: true })).toString('latin1');
      chai.expect(pdf.match(/\/Type\s*\/Page\b/g)).to.have.length(result.count);
      chai.expect(pdf.match(/\/Subtype\s*\/Link\b/g)).to.have.length(12);
    } finally { await reviewer.close(); }
  });

  it('excludes unrelated units from the team printout and restores that scope after an oversized booklet row', async function () {
    await page.goto(pathToFileURL(path.join(repositoryRoot, 'demo/review/snapshots.html')).href);
    await page.evaluate(() => {
      const nodes = [{ id: 'm', name: 'Design' }, { id: 's', name: 'Studio' }, { id: 'x', name: 'Unrelated payroll group' }];
      const data = { nodes, edges: [{ from: 'm', to: 's', kind: 'Delivery' }, { from: 'm', to: 'x', kind: 'Long printed duty. '.repeat(700) }] };
      for (const id of ['before', 'after']) {
        const dt = new DataTransfer();
        dt.items.add(new File([JSON.stringify(data)], id + '.json'));
        document.getElementById(id).files = dt.files;
      }
      document.getElementById('files').requestSubmit();
    });
    await page.waitForSelector('#report:not([hidden])');
    await page.select('#scope', 's');
    await page.click('#book-open');
    chai.expect(await page.$eval('#message', el => el.textContent)).to.include('too large for an A4 sheet');
    chai.expect(await page.$eval('#sheets', el => el.childElementCount)).to.equal(0);
    await page.emulateMediaType('print');
    const printed = () => page.evaluate(() => document.body.innerText);
    chai.expect(await printed()).to.include('Studio [s]').and.include('Delivery').and.not.include('Unrelated payroll group');
    const teamPdf = Buffer.from(await page.pdf({ preferCSSPageSize: true })).toString('latin1');
    chai.expect(teamPdf.match(/\/Type\s*\/Page\b/g)).to.have.length(1);
    await page.emulateMediaType('screen');
    await page.select('#scope', '');
    await page.emulateMediaType('print');
    chai.expect(await printed()).to.include('Unrelated payroll group');
  });

  it('prints one physical A4 page per review sheet with reciprocal references across continuations', async function () {
    await page.goto(pathToFileURL(path.join(repositoryRoot, 'demo/review/snapshots.html')).href);
    await page.evaluate(() => {
      const nodes = Array.from({ length: 10 }, (_, n) => ({ id: String(n), name: `Unit ${n}` }));
      const data = { nodes, edges: nodes.slice(1).map(n => ({
        from: '0', to: n.id, kind: 'Responsible for service planning and delivery. '.repeat(10)
      })) };
      for (const id of ['before', 'after']) {
        const dt = new DataTransfer();
        dt.items.add(new File([JSON.stringify(data)], `${id}.json`, { type: 'application/json' }));
        document.getElementById(id).files = dt.files;
      }
      document.getElementById('files').requestSubmit();
    });
    await page.waitForSelector('#report:not([hidden])');
    await page.click('#book-open');
    await page.waitForSelector('.book-sheet');
    await page.emulateMediaType('print');
    const book = await page.evaluate(() => {
      const sheets = [...document.querySelectorAll('.book-sheet')];
      const ends = new Map();
      for (const [i, sheet] of sheets.entries()) {
        for (const row of sheet.querySelectorAll('tbody tr')) {
          const label = row.querySelector('span').textContent, link = row.querySelector('a');
          if (!ends.has(label)) ends.set(label, []);
          ends.get(label).push({ sheet: i + 1, target: Number(link.textContent.slice(3)), hash: link.hash });
        }
      }
      return { pages: sheets.length, refs: [...ends.values()], fits: sheets.every(s => s.scrollHeight <= s.clientHeight) };
    });
    chai.expect(book.pages).to.be.greaterThan(10);
    chai.expect(book.fits).to.equal(true);
    chai.expect(book.refs).to.have.length(9);
    for (const pair of book.refs) {
      chai.expect(pair).to.have.length(2);
      for (const [a, b] of [pair, [...pair].reverse()]) {
        chai.expect(a.target).to.equal(b.sheet);
        chai.expect(a.hash).to.equal(`#review-sheet-${b.sheet}`);
      }
    }
    const pdf = Buffer.from(await page.pdf({ preferCSSPageSize: true, displayHeaderFooter: false })).toString('latin1');
    chai.expect(pdf.match(/\/Type\s*\/Page\b/g)).to.have.length(book.pages);
    chai.expect(pdf).to.match(/\/MediaBox\s*\[0 0 59[45]\.\d+ 84[12]\.\d+\]/);
  });

  it('shadows the original card face without moving rows, icon or controls', async function () {
    const measurements = await page.evaluate(dirs => dirs.flatMap(direction => {
      const oc = new OrgChart('#chart-container', { direction, nodeContent: 'role',
        data: { name: 'Root', role: 'Manager', children: [{ name: 'Child' }] } });
      const node = oc.chart.querySelector('.node');
      const measure = () => {
        const card = node.getBoundingClientRect();
        const title = node.querySelector('.title').getBoundingClientRect();
        const content = node.querySelector('.content').getBoundingClientRect();
        const face = node.querySelector('.node-surface').getBoundingClientRect();
        const icon = node.querySelector('.parentNodeSymbol').getBoundingClientRect();
        return { direction, gaps: [face.left - card.left - 5, face.top - card.top - 5,
          title.left - face.left, title.top - face.top, face.right - title.right,
          content.left - face.left, face.right - content.right, face.bottom - content.bottom,
          content.top - title.bottom, title.height - 20, content.height - 20,
          icon.left - title.left, icon.top - title.top] };
      };
      const results = [measure()];
      results[0].gaps.push(node.querySelector('.node-surface').getBoundingClientRect().width - 130);
      if (direction === 't2b') {
        node.style.width = '200px';
        results.push(measure());
      }
      oc.destroy();
      return results;
    }), directions);
    for (const { direction, gaps } of measurements) {
      for (const gap of gaps) chai.expect(gap, direction).to.be.closeTo(0, 0.05);
    }
  });

  it('leaves three paper cells outside every visible card without an opt-in frame', async function () {
    for (const demo of ['bottom2top', 'left2right', 'right2left', 'vertical-level', 'multi-parent']) {
      await page.goto(pathToFileURL(path.join(repositoryRoot, 'demo', `${demo}.html`)).href);
      const gaps = await page.$eval('.orgchart', chart => {
        const paper = chart.getBoundingClientRect();
        return [...chart.querySelectorAll('.node-surface')].map(e => e.getBoundingClientRect()).filter(r => r.width)
          .flatMap(r => [r.left - paper.left, paper.right - r.right, r.top - paper.top, paper.bottom - r.bottom]);
      });
      chai.expect(gaps, demo).not.to.be.empty;
      chai.expect(Math.min(...gaps), demo).to.be.at.least(60);
    }
  });

  it('keeps the expanded paper size and horizontally centers the tree after resizing or folding', async function () {
    await page.goto(pathToFileURL(path.join(repositoryRoot, 'demo', 'local-datasource.html')).href);
    const measure = () => page.evaluate(() => {
      const frame = document.querySelector('#chart-container');
      const paper = frame.querySelector('.orgchart').getBoundingClientRect();
      const faces = [...frame.querySelectorAll('.node-surface')].map(e => e.getBoundingClientRect()).filter(r => r.width);
      const bounds = frame.getBoundingClientRect();
      return { paper: [paper.width, paper.height], inner: [
        Math.min(...faces.map(r => r.left)) - paper.left, paper.right - Math.max(...faces.map(r => r.right)),
        Math.min(...faces.map(r => r.top)) - paper.top, paper.bottom - Math.max(...faces.map(r => r.bottom))
      ], outer: [paper.left - bounds.left, bounds.right - paper.right, paper.top - bounds.top, bounds.bottom - paper.bottom],
      scroll: frame.scrollWidth - frame.clientWidth };
    });
    const expanded = await measure();
    const check = ({ paper, inner }) => {
      chai.expect(paper).to.deep.equal(expanded.paper);
      chai.expect(Math.min(...inner)).to.be.at.least(60);
      chai.expect(inner[0]).to.be.closeTo(inner[1], 0.1);
      chai.expect(inner[2]).to.be.closeTo(expanded.inner[2], 0.1);
    };
    for (const size of expanded.paper) chai.expect(size / 20).to.be.closeTo(Math.round(size / 20), 0.001);
    chai.expect(expanded.outer[0]).to.be.closeTo(expanded.outer[1], 0.1);
    check(expanded);
    await page.setViewport({ width: 389, height: 650 });
    const narrow = await measure();
    check(narrow);
    chai.expect(narrow.scroll).to.be.greaterThan(0);
    const reachable = await page.$eval('#chart-container', frame => {
      frame.scrollLeft = frame.scrollWidth;
      const right = frame.getBoundingClientRect().left + frame.clientLeft + frame.clientWidth;
      return [...frame.querySelectorAll('.node-surface')].every(e => e.getBoundingClientRect().right <= right);
    });
    chai.expect(reachable).to.equal(true);
    await page.hover('.node > .title');
    await page.click('.node > .bottomEdge');
    await page.waitForFunction(() => [...document.querySelectorAll('.node-surface')].filter(e => e.offsetWidth).length === 1);
    const collapsed = await measure();
    check(collapsed);
    chai.expect(collapsed.scroll).to.equal(narrow.scroll);
    await page.hover('.node > .title');
    await page.click('.node > .bottomEdge');
    await page.waitForFunction(() => [...document.querySelectorAll('.node-surface')].filter(e => e.offsetWidth).length > 1);
    await page.setViewport({ width: 1280, height: 800 });
    await page.waitForFunction(() => !document.querySelector('.orgchart .sliding'));
    check(await measure());
  });

  it('distinguishes hover and persistent pointer selection without a ring in every palette', async function () {
    const appearance = selector => page.$eval(selector, node => {
      const style = selector => getComputedStyle(node.querySelector(selector));
      const face = style('.node-surface');
      return { fill: style('.title').backgroundColor, text: style('.title').color,
        contentFill: style('.content').backgroundColor, contentText: style('.content').color,
        shadow: face.boxShadow, outline: getComputedStyle(node).outlineStyle };
    });
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    await page.evaluate(() => {
      new OrgChart('#chart-container', { nodeContent: 'role',
        data: { id: 'root', name: 'Lao Lao', role: 'Director', children: [
          { id: 'branch', name: 'Hei Hei', role: 'Manager', children: [{ id: 'leaf', name: 'Dan Dan', role: 'Engineer' }] }
        ] } });
    });
    for (const theme of ['green', 'red', 'blue']) {
      await page.evaluate(value => { document.documentElement.dataset.ocTheme = value; }, theme);
      for (const card of ['#root', '#branch', '#leaf']) {
        const rest = await appearance(card);
        chai.expect(rest.fill, theme).to.equal('rgb(255, 255, 255)');
        await page.hover(`${card} > .title`);
        const hover = await appearance(card);
        await page.mouse.down();
        const pressed = await appearance(card);
        await page.mouse.up();
        await page.mouse.move(0, 0);
        const selected = await appearance(card);
        chai.expect(pressed.fill, theme).to.equal(selected.fill);
        chai.expect(hover.fill, theme).not.to.equal(rest.fill);
        chai.expect(luminance(selected.fill), theme).to.be.below(luminance(hover.fill));
        for (const state of [rest, hover, pressed, selected]) {
          for (const ink of [state.text, state.contentText]) {
            chai.expect((luminance(state.fill) + 0.05) / (luminance(ink) + 0.05)).to.be.at.least(4.5);
          }
          chai.expect(state.contentFill).to.equal(state.fill);
          chai.expect(state.outline).to.equal('none');
          chai.expect(state.shadow).not.to.include('0px 0px 0px 1px');
        }
        await page.click('.orgchart', { offset: { x: 1, y: 1 } });
        chai.expect((await appearance(card)).fill).to.equal(rest.fill);
      }
    }
  });

  it('darkens each hovered arrow and collapse button in every palette', async function () {
    await page.evaluate(() => new OrgChart('#chart-container', { verticalLevel: 3, nodeContent: 'role',
      data: { name: 'Root', children: [{ name: 'Left' }, { id: 'manager', name: 'Manager', children: [
        { id: 'lead', name: 'Lead', children: [{ name: 'Engineer' }] }
      ] }, { name: 'Right' }] } }).chart.id);
    for (const theme of ['green', 'red', 'blue']) {
      await page.evaluate(value => { document.documentElement.dataset.ocTheme = value; }, theme);
      for (const control of ['topEdge', 'bottomEdge', 'leftEdge', 'rightEdge', 'toggleBtn']) {
        const node = control === 'toggleBtn' ? '#lead' : '#manager';
        const selector = `${node} > .${control}`;
        const color = () => page.$eval(selector, el => el.classList.contains('edge')
          ? getComputedStyle(el, '::before').borderTopColor : getComputedStyle(el).backgroundColor);
        await page.hover(`${node} > .title`);
        const idle = await color();
        await page.hover(selector);
        const hovered = await color();
        chai.expect((luminance(idle) + 0.05) / (luminance(hovered) + 0.05), `${theme} ${control}`).to.be.at.least(2.5);
      }
    }
  });

  it('keeps graph routes clear of cards and remaining cards still when shared paths close', async function () {
    const result = await page.evaluate(() => {
      // The first two ranks contain K3,3: no ordering can remove every crossing.
      const upper = ['a', 'b', 'c'], middle = ['x', 'y', 'z'];
      const data = {
        nodes: [...upper, ...middle, 'shared'].map(id => ({ id, name: id })),
        edges: [...upper.flatMap(from => middle.map(to => ({ from, to }))),
          ...['x', 'z', 'b'].map(from => ({ from, to: 'shared' }))]
      };
      const oc = new OrgChart('#chart-container', { data });
      const boxes = Array.from(oc.chart.querySelectorAll('.node'), card => ({
        id: card.id, left: card.offsetLeft, top: card.offsetTop,
        right: card.offsetLeft + card.offsetWidth, bottom: card.offsetTop + card.offsetHeight
      }));
      const lines = [...oc.chart.querySelectorAll('path[d]')];
      const hits = [];
      for (const p of lines) {
        for (let i = 1; i < p.getTotalLength(); i += 3) {
          const point = p.getPointAtLength(i);
          if (boxes.some(r => point.x > r.left && point.x < r.right && point.y > r.top && point.y < r.bottom)) {
            hits.push([p.dataset.from, p.dataset.to]); break;
          }
        }
      }
      const crossRank = lines.find(p => p.dataset.from === 'b' && p.dataset.to === 'shared');
      const { x, width } = crossRank.getBBox();
      const inside = x >= Math.min(...boxes.map(r => r.left)) && x + width <= Math.max(...boxes.map(r => r.right));
      const gapAtCrossing = lines.some(p => p.getAttribute('d').includes(' M '));
      oc.hideChildren(document.getElementById('b'));
      const shifted = boxes.filter(r => {
        const card = document.getElementById(r.id);
        return r.left !== card.offsetLeft || r.top !== card.offsetTop;
      });
      return { inside, gapAtCrossing, hits, shifted };
    });
    chai.expect(result).to.deep.equal({ inside: true, gapAtCrossing: true, hits: [], shifted: [] });
  });

  it('picks an SVG relationship with the mouse and creates a new one with the keyboard in the routing lab', async function () {
    await page.goto(pathToFileURL(path.join(repositoryRoot, 'demo/review/relationship-editor.html')).href);
    const pickablePoint = (reverse = false) => page.evaluate(reverse => {
      const path = document.querySelector('#working [data-decoration-for="A:X"]') ??
        document.querySelector('#working path[data-from="A"][data-to="X"]');
      path.closest('.lab-chart').scrollIntoView();
      const length = path.getTotalLength();
      for (let step = 4; step < length - 4; step += 4) {
        const distance = reverse ? length - step : step;
        const { x, y } = path.getPointAtLength(distance).matrixTransform(path.getScreenCTM());
        const target = document.elementFromPoint(x, y);
        if (!target?.matches('.graph-hit')) continue;
        const local = new DOMPoint(x, y).matrixTransform(target.getScreenCTM().inverse());
        const matches = [...document.querySelectorAll('#working .graph-hit')].filter(hit => hit.isPointInStroke(local));
        if (matches.length === 1 && target.getAttribute('d') === path.getAttribute('d')) return { x, y };
      }
      return null;
    }, reverse);
    const point = await pickablePoint();
    chai.expect(point).to.not.equal(null);
    await page.mouse.click(point.x, point.y);
    chai.expect(await page.$eval('#relationship', el => el.value)).to.equal('A:X');
    chai.expect(await page.$eval('#working .lab-selected', el => el.dataset.to)).to.equal('X');
    const crossing = await page.evaluate(() => {
      const hits = [...document.querySelectorAll('#working .graph-hit')];
      for (const hit of hits) {
        const matrix = hit.getScreenCTM();
        for (let distance = 5; distance < hit.getTotalLength() - 5; distance += 3) {
          const local = hit.getPointAtLength(distance);
          const { x, y } = local.matrixTransform(matrix);
          if (!document.elementFromPoint(x, y)?.matches('.graph-hit')) continue;
          const count = hits.filter(candidate => candidate.isPointInStroke(local)).length;
          if (count > 1) return { x, y, count };
        }
      }
      return null;
    });
    chai.expect(crossing).to.not.equal(null);
    await page.mouse.click(crossing.x, crossing.y);
    chai.expect(await page.$$eval('#candidates button', buttons => buttons.length)).to.equal(crossing.count);
    chai.expect(await page.$eval('#relationship', el => el.value)).to.equal('A:X');
    await page.keyboard.press('Escape');
    chai.expect(await page.$eval('#candidates', el => el.hidden)).to.equal(true);
    await page.click('#connect');
    await page.focus('#working .node[id="A"]');
    await page.keyboard.press('Enter');
    await page.focus('#working .node[id="Y"]');
    await page.keyboard.press('Enter');
    chai.expect(await page.$eval('#relationship', el => el.value)).to.equal('A:Y');
    chai.expect(await page.$eval('#connect', el => el.getAttribute('aria-pressed'))).to.equal('false');
    await page.reload();
    await page.$eval('#working', el => el.scrollIntoView());
    const openFromLine = async () => {
      await page.mouse.click(point.x, point.y, { button: 'right' });
      await page.waitForSelector('#line-menu:popover-open #properties-form');
    };
    for (const dismiss of [
      () => page.click('#properties-cancel'),
      () => page.keyboard.press('Escape'),
      () => page.mouse.click(2, 2)
    ]) {
      await openFromLine();
      await page.select('#line-pattern', 'dotted');
      await page.type('#line-annotation', 'Unsaved');
      await dismiss();
      await page.waitForSelector('#line-menu:popover-open', { hidden: true });
      chai.expect(await page.$eval('#undo', el => el.disabled)).to.equal(true);
      chai.expect(await page.$('#working .lab-annotation')).to.equal(null);
    }
    await openFromLine();
    chai.expect(await page.$eval('#line-pattern', el => el.value)).to.equal('');
    chai.expect(await page.$eval('#line-annotation', el => el.value)).to.equal('');
    chai.expect(await page.$eval('#properties-title', el => el.textContent)).to.equal('Line properties: A → X');
    await page.select('#line-shape', 'curve');
    await page.select('#line-pattern', 'dotted');
    await page.select('#line-start-marker', 'arrow');
    await page.select('#line-end-marker', 'triangle');
    await page.click('#line-default-color');
    await page.$eval('#line-color', el => { el.value = '#175ca4'; });
    await page.type('#line-width', '5.5');
    await page.type('#line-annotation', 'Interim <coverage>');
    await page.click('#properties-form button:not([type])');
    const edge = '#working path[data-from="A"][data-to="X"]';
    const style = () => page.$eval(edge, raw => {
      const el = raw.closest('svg').querySelector('[data-decoration-for="A:X"]') ?? raw;
      return {
      pattern: el.getAttribute('stroke-dasharray'), width: getComputedStyle(el).strokeWidth,
      color: getComputedStyle(el).stroke, curve: /\bC\b/.test(el.getAttribute('d')), duty: el.dataset.kind
      };
    });
    const custom = { pattern: '1 4', width: '5.5px', color: 'rgb(23, 92, 164)', curve: true, duty: 'Owner' };
    chai.expect(await style()).to.deep.equal(custom);
    const markers = () => page.$$eval('#working [data-endpoint]', symbols => symbols.map(symbol => [
      symbol.dataset.endpoint, symbol.dataset.marker, symbol.getAttribute('transform').match(/rotate\(([^)]+)\)/)[1]
    ]));
    chai.expect(await markers()).to.deep.equal([['start', 'arrow', '-90'], ['end', 'triangle', '90']]);
    chai.expect(await page.$eval('#working .lab-annotation', el => el.textContent)).to.equal('Interim <coverage>');
    const later = await pickablePoint(true);
    chai.expect(later).not.to.equal(null);
    await page.mouse.click(later.x, later.y, { button: 'right' });
    await page.waitForSelector('#line-menu:popover-open #properties-form');
    await page.type('#line-annotation', 'Review in June');
    await page.click('#properties-form button:not([type])');
    const notes = () => page.$$eval('#working .lab-annotation', items => items.map(el => [el.textContent, el.getAttribute('x'), el.getAttribute('y')]));
    const onChart = await notes();
    chai.expect(onChart.map(item => item[0])).to.deep.equal(['Interim <coverage>', 'Review in June']);
    chai.expect(onChart[0].slice(1)).not.to.deep.equal(onChart[1].slice(1));
    await page.click('#save');
    const serialized = await page.$eval('#json', el => el.value);
    const { annotations, ...properties } = JSON.parse(serialized).edges.find(item => item.from === 'A' && item.to === 'X').appearance;
    chai.expect(properties).to.deep.equal({
      shape: 'curve', pattern: 'dotted', color: '#175ca4', width: 5.5,
      startMarker: 'arrow', endMarker: 'triangle'
    });
    chai.expect(annotations[0].position).to.be.below(0.35);
    chai.expect(annotations[1].position).to.be.above(0.65);
    await page.click('#undo');
    chai.expect(await notes()).to.deep.equal(onChart.slice(0, 1));
    await page.click('#undo');
    chai.expect((await style()).curve).to.equal(false);
    chai.expect(await markers()).to.be.empty;
    await page.click('#redo');
    chai.expect(await style()).to.deep.equal(custom);
    await page.click('#redo');
    chai.expect(await notes()).to.deep.equal(onChart);
    await page.reload();
    await page.$eval('#json', (el, json) => { el.value = json; }, serialized);
    await page.click('#load');
    chai.expect(await style()).to.deep.equal(custom);
    chai.expect(await markers()).to.have.length(2);
    await page.select('#relationship', 'A:X');
    await page.focus('#open-properties');
    await page.keyboard.press('Enter');
    chai.expect(await page.$$eval('#line-annotations input', fields => fields.map(el => el.value)))
      .to.deep.equal(['Interim <coverage>', 'Review in June']);
    await page.click('#line-annotations button');
    await page.click('#properties-form button:not([type])');
    chai.expect(await notes()).to.deep.equal(onChart.slice(1));
    await page.click('#undo');
    chai.expect(await notes()).to.deep.equal(onChart);
    await page.click('#open-properties');
    await page.keyboard.press('Escape');
    await page.click('#preview-print');
    chai.expect(await page.$$eval('#print-sheets .lab-annotation', items => items.map(el => el.textContent)))
      .to.deep.equal(['Interim <coverage>', 'Review in June']);
    chai.expect(await page.$('#print-sheets path[stroke="#175ca4"][stroke-width="5.5"][stroke-dasharray="1 4"]')).not.to.equal(null);
    chai.expect(await page.$$eval('#print-sheets [data-endpoint]', symbols => symbols.map(item => [
      item.closest('.lab-sheet').id, item.dataset.endpoint, item.dataset.marker
    ]))).to.deep.equal([['map-page-1', 'start', 'arrow'], ['map-page-2', 'end', 'triangle']]);
    await page.$eval('#json', (el, json) => {
      const data = JSON.parse(json);
      data.edges[0].appearance.annotations[0].position = 2;
      el.value = JSON.stringify(data);
    }, serialized);
    await page.click('#load');
    chai.expect(await page.$eval('#status', el => el.textContent)).to.include('Invalid line appearance');
    chai.expect(await style()).to.deep.equal(custom);
    chai.expect(await markers()).to.have.length(2);
    await page.$eval('#json', (el, json) => {
      const data = JSON.parse(json);
      delete data.edges[0].appearance.annotations;
      data.edges[0].appearance.annotation = 'Legacy annotation';
      el.value = JSON.stringify(data);
    }, serialized);
    await page.click('#load');
    chai.expect((await notes()).map(item => item[0])).to.deep.equal(['Legacy annotation']);
  });

  it('toggles lines with Ctrl and Meta and applies only checked properties in one undoable edit', async function () {
    await page.goto(pathToFileURL(path.join(repositoryRoot, 'demo/review/relationship-editor.html')).href);
    const selector = (from, to) => `#working path[data-from="${from}"][data-to="${to}"]`;
    const clickLine = async (from, to, modifier, button = 'left') => {
      const point = await page.$eval(selector(from, to), path => {
        path.closest('.lab-chart').scrollIntoView();
        const hits = [...document.querySelectorAll('#working .graph-hit')];
        const expected = hits.find(hit => hit.getAttribute('d') === path.getAttribute('d'));
        for (let distance = 4; distance < path.getTotalLength() - 4; distance += 2) {
          const local = path.getPointAtLength(distance);
          const { x, y } = local.matrixTransform(path.getScreenCTM());
          if (document.elementFromPoint(x, y) === expected && hits.filter(hit => hit.isPointInStroke(local)).length === 1) return { x, y };
        }
        return null;
      });
      chai.expect(point).not.to.equal(null);
      if (modifier) await page.keyboard.down(modifier);
      await page.mouse.click(point.x, point.y, { button });
      if (modifier) await page.keyboard.up(modifier);
    };
    const selection = () => page.$$eval('#working .lab-selected', paths => paths.map(path => `${path.dataset.from}:${path.dataset.to}`).sort());
    await clickLine('A', 'X');
    await page.click('#open-properties');
    await page.select('#line-pattern', 'dotted');
    await page.type('#line-annotation', 'Keep this note');
    await page.click('#apply-properties');
    await clickLine('B', 'X', 'Control');
    chai.expect(await selection()).to.deep.equal(['A:X', 'B:X']);
    await clickLine('B', 'X', 'Meta');
    chai.expect(await selection()).to.deep.equal(['A:X']);
    await clickLine('C', 'Y', 'Meta');
    chai.expect(await selection()).to.deep.equal(['A:X', 'C:Y']);
    await page.evaluate(() => {
      window.relationshipEditor.setLineMenu((container, context, { openProperties, close }) => {
        const form = document.createElement('form');
        const input = document.createElement('input');
        input.autofocus = true;
        const submit = document.createElement('button');
        submit.textContent = `Inspect ${context.selectedEdges.length} selected lines`;
        form.append(input, submit);
        form.addEventListener('submit', event => {
          event.preventDefault();
          window.inspected = context;
          window.inspectionText = input.value;
          context.edge.kind = 'Backup';
          close();
        });
        const properties = document.createElement('button');
        properties.textContent = 'Line properties';
        properties.addEventListener('click', openProperties);
        container.append(form, properties);
      });
    });
    const actions = () => page.$$eval('#line-menu button', buttons => buttons.map(button => button.textContent));
    await page.focus('#open-line-menu');
    await page.keyboard.press('Enter');
    chai.expect(await actions()).to.deep.equal(['Inspect 2 selected lines', 'Line properties']);
    await page.keyboard.type('Custom input');
    chai.expect(await page.$eval('#line-menu', el => el.matches(':popover-open'))).to.equal(true);
    await page.keyboard.press('Enter');
    chai.expect(await page.evaluate(() => window.inspectionText)).to.equal('Custom input');
    chai.expect(await page.$eval('#line-menu', el => el.matches(':popover-open'))).to.equal(false);
    const inspected = await page.evaluate(() => window.inspected);
    chai.expect(inspected.point).to.equal(null);
    chai.expect(inspected.selectedEdges.map(edge => `${edge.from}:${edge.to}`).sort()).to.deep.equal(['A:X', 'C:Y']);
    chai.expect(await page.$eval(selector('A', 'X'), path => path.dataset.kind)).to.equal('Owner');
    await page.evaluate(() => window.relationshipEditor.setLineMenu(container => {
      const details = document.createElement('details');
      const summary = document.createElement('summary');
      summary.textContent = 'Only custom';
      details.append(summary);
      container.append(details);
    }));
    await page.click('#open-line-menu');
    await page.click('#line-menu summary');
    chai.expect(await page.$eval('#line-menu details', el => el.open)).to.equal(true);
    chai.expect(await actions()).to.be.empty;
    await page.keyboard.press('Escape');
    await page.evaluate(() => window.relationshipEditor.setLineMenu(null));
    await clickLine('C', 'Y', undefined, 'right');
    await page.waitForSelector('#line-menu:popover-open #properties-form');
    chai.expect(await selection()).to.deep.equal(['A:X', 'C:Y']);
    chai.expect(await page.$eval('#properties-title', el => el.textContent)).to.include('2 selected lines');
    chai.expect(await page.$eval('#line-menu #apply-properties', el => el.textContent)).to.equal('Save');
    await page.keyboard.press('Delete');
    chai.expect(await selection()).to.deep.equal(['A:X', 'C:Y']);
    chai.expect(await page.$eval('#apply-properties', button => button.disabled)).to.equal(true);
    await page.click('#property-changes input[value="width"]');
    await page.type('#line-width', '5');
    await page.click('#apply-properties');
    const width = (from, to) => page.$eval(selector(from, to), path => path.style.strokeWidth);
    chai.expect(await width('A', 'X')).to.equal('5px');
    chai.expect(await width('C', 'Y')).to.equal('5px');
    chai.expect(await width('B', 'X')).to.equal('');
    chai.expect(await page.$eval(selector('A', 'X'), path => path.getAttribute('stroke-dasharray'))).to.equal('1 4');
    chai.expect(await page.$eval('#working .lab-annotation', el => el.textContent)).to.equal('Keep this note');
    await page.click('#undo');
    chai.expect(await width('A', 'X')).to.equal('');
    chai.expect(await width('C', 'Y')).to.equal('');
    await page.click('#redo');
    chai.expect(await width('A', 'X')).to.equal('5px');
    chai.expect(await width('C', 'Y')).to.equal('5px');
    await page.click('#save');
    await page.keyboard.press('Delete');
    chai.expect(await selection()).to.deep.equal(['A:X', 'C:Y']);
    await clickLine('B', 'X', undefined, 'right');
    chai.expect(await page.$eval('#properties-title', el => el.textContent)).to.equal('Line properties: B → X');
    chai.expect(await selection()).to.deep.equal(['B:X']);
    await page.keyboard.press('Escape');
    await clickLine('A', 'X');
    await clickLine('C', 'Y', 'Control');
    await page.keyboard.press('Delete');
    chai.expect(await selection()).to.be.empty;
    chai.expect(await page.$(selector('A', 'X'))).to.equal(null);
    chai.expect(await page.$(selector('C', 'Y'))).to.equal(null);
    chai.expect(await page.$(selector('B', 'X'))).not.to.equal(null);
    chai.expect(await page.$$eval('#working .node', cards => cards.length)).to.equal(6);
    chai.expect(await page.$('#working .lab-annotation')).to.equal(null);
    await page.click('#save');
    const snapshot = await page.$eval('#json', field => field.value);
    chai.expect(snapshot).not.to.include('Keep this note');
    chai.expect(JSON.parse(snapshot).edges.some(edge => edge.from === 'A' && edge.to === 'X')).to.equal(false);
    await page.click('#preview-print');
    chai.expect(await page.$('#print-sheets .lab-sheet')).not.to.equal(null);
    chai.expect(await page.$('#print-sheets .lab-annotation')).to.equal(null);
    await page.click('#undo');
    chai.expect(await selection()).to.deep.equal(['A:X', 'C:Y']);
    chai.expect(await page.$eval('#working .lab-annotation', el => el.textContent)).to.equal('Keep this note');
    await page.click('#remove');
    chai.expect(await page.$(selector('A', 'X'))).to.equal(null);
    chai.expect(await page.$(selector('C', 'Y'))).to.equal(null);
    chai.expect(await page.$('#working .lab-annotation')).to.equal(null);
  });

  it('deletes multiple selected SVG cards, their incident lines and notes in one undoable edit', async function () {
    await page.goto(pathToFileURL(path.join(repositoryRoot, 'demo/review/relationship-editor.html')).href);
    await page.select('#relationship', 'B:X');
    await page.click('#open-properties');
    await page.type('#line-annotation', 'Incident line note');
    await page.click('#apply-properties');
    const snapshot = async () => {
      await page.click('#save');
      return page.$eval('#json', field => JSON.parse(field.value));
    };
    const selection = () => page.$$eval('#working .lab-card-selected', cards => cards.map(card => card.id).sort());
    const before = await snapshot();
    await page.click('#working #B .title');
    await page.keyboard.down('Control');
    await page.click('#working #X .title');
    await page.keyboard.up('Control');
    await page.keyboard.down('Meta');
    await page.click('#working #Y .title');
    chai.expect(await selection()).to.deep.equal(['B', 'X', 'Y']);
    await page.click('#working #Y .title');
    await page.keyboard.up('Meta');
    chai.expect(await selection()).to.deep.equal(['B', 'X']);
    chai.expect(await page.$('#working .lab-selected')).to.equal(null);
    await page.focus('#json');
    await page.keyboard.press('Delete');
    chai.expect(await selection()).to.deep.equal(['B', 'X']);
    await page.focus('#working #X');
    await page.keyboard.press('Delete');
    const after = await snapshot();
    chai.expect(after.nodes.map(node => node.id)).to.deep.equal(['A', 'C', 'Y', 'Z']);
    chai.expect(after.edges).to.deep.equal(before.edges.filter(edge =>
      !['B', 'X'].includes(edge.from) && !['B', 'X'].includes(edge.to)));
    chai.expect(await page.$('#working #B, #working #X, #working [data-from="B"], #working [data-to="X"]')).to.equal(null);
    await page.click('#preview-print');
    chai.expect(await page.$eval('#print-sheets', el => el.textContent)).not.to.include('Incident line note');
    await page.click('#undo');
    chai.expect(await selection()).to.deep.equal(['B', 'X']);
    chai.expect(await snapshot()).to.deep.equal(before);
    chai.expect(await page.$eval('#working .graph-lines', el => el.textContent)).to.include('Incident line note');
    await page.click('#redo');
    chai.expect(await snapshot()).to.deep.equal(after);
    await page.click('#working #A .title');
    await page.keyboard.down('Control');
    for (const id of ['C', 'Y', 'Z']) await page.click(`#working #${id} .title`);
    await page.keyboard.up('Control');
    await page.keyboard.press('Delete');
    chai.expect(await page.$eval('#status', el => el.textContent)).to.equal('Keep at least one card.');
    chai.expect(await snapshot()).to.deep.equal(after);
  });

  it('previews a straight dash in empty space and an orthogonal dash over a valid cross-level target', async function () {
    await page.goto(pathToFileURL(path.join(repositoryRoot, 'demo', 'review', 'relationship-editor.html')).href);
    await page.click('#connect');
    const getPoints = () => page.evaluate(() => {
      document.querySelector('#working').scrollIntoView();
      return Object.fromEntries(['A', 'C', 'Y', 'Z'].map(id => {
        const { x, y, width, height } = document.querySelector(`#working #${id}`).getBoundingClientRect();
        return [id, { x: x + width / 2, y: y + height / 2, bottom: y + height }];
      }));
    });
    let points = await getPoints();
    const preview = '#working .lab-connect-preview';
    const edge = '#working path[data-from="C"][data-to="Z"]';
    await page.mouse.move(points.C.x, points.C.y);
    await page.mouse.down();
    await page.mouse.move(points.C.x, points.C.bottom + 5);
    chai.expect(await page.$eval(preview, path => path.getAttribute('d'))).to.match(/^M [^ML]+ L [^ML]+$/);
    await page.mouse.move(points.Y.x, points.Y.y); // Already connected.
    chai.expect(await page.$('#working .lab-connect-target')).to.equal(null);
    await page.mouse.move(points.Z.x, points.Z.y);
    await page.waitForSelector('#working #Z.lab-connect-target');
    const route = await page.$eval(preview, path => ({
      dash: path.getAttribute('stroke-dasharray'),
      segments: [...path.getAttribute('d').matchAll(/([ML]) ([\d.]+) ([\d.]+)/g)].map(([, cmd, x, y]) => [cmd, +x, +y]),
      intersectsCard: Array.from({ length: Math.floor(path.getTotalLength()) }, (_, i) => path.getPointAtLength(i))
        .some(({ x, y }) => [...document.querySelectorAll('#working .node')].some(card =>
          x > card.offsetLeft && x < card.offsetLeft + card.offsetWidth &&
          y > card.offsetTop && y < card.offsetTop + card.offsetHeight))
    }));
    chai.expect(route.dash).to.equal('4 3');
    chai.expect(route.intersectsCard).to.equal(false);
    chai.expect(route.segments.length).to.be.greaterThan(2);
    for (const [i, [cmd, x, y]] of route.segments.entries()) {
      if (cmd === 'L') chai.expect(x === route.segments[i - 1][1] || y === route.segments[i - 1][2]).to.equal(true);
    }
    chai.expect(await page.$(edge)).to.equal(null);
    await page.mouse.move(points.C.x, points.C.y);
    chai.expect(await page.$('#working .lab-connect-target')).to.equal(null);
    await page.mouse.up();
    chai.expect(await page.$(preview)).to.equal(null);
    chai.expect(await page.$(edge)).to.equal(null);
    await page.mouse.move(points.C.x, points.C.y);
    await page.mouse.down();
    await page.mouse.move(points.Z.x, points.Z.y);
    await page.waitForSelector('#working #Z.lab-connect-target');
    await page.keyboard.press('Escape');
    await page.mouse.up();
    chai.expect(await page.$(preview)).to.equal(null);
    chai.expect(await page.$(edge)).to.equal(null);
    await page.click('#connect');
    points = await getPoints();
    await page.mouse.move(points.C.x, points.C.y);
    await page.mouse.down();
    await page.mouse.move(points.Z.x, points.Z.y);
    await page.mouse.up();
    chai.expect(await page.$(preview)).to.equal(null);
    chai.expect(await page.$eval(edge, path => [path.dataset.kind, path.getAttribute('stroke-dasharray')]))
      .to.deep.equal(['Owner', null]);
    await page.click('#undo');
    chai.expect(await page.$(edge)).to.equal(null);
  });

  it('creates an upward reporting line in free layout and keeps its meaning when switching views', async function () {
    await page.goto(pathToFileURL(path.join(repositoryRoot, 'demo/review/relationship-editor.html')).href);
    await page.$eval('#json', field => {
      field.value = JSON.stringify({
        nodes: [{ id: 'A', graphPosition: { x: 0, y: 120 } }, { id: 'X', graphPosition: { x: 180, y: 120 } },
          { id: 'Z', graphPosition: { x: 180, y: 0 } }],
        edges: [{ from: 'A', to: 'X', kind: 'Owner' }, { from: 'X', to: 'Z', kind: 'Owner' }]
      });
    });
    await page.click('#load');
    const position = () => page.$$eval('#working .node', cards =>
      Object.fromEntries(cards.map(card => [card.id, [card.offsetLeft, card.offsetTop]])));
    const free = await position();
    chai.expect(free.Z[1]).to.be.lessThan(free.A[1]);
    await page.click('#connect');
    const [from, to] = await page.evaluate(() => {
      document.querySelector('#working').scrollIntoView();
      return ['A', 'Z'].map(id => {
        const { x, y, width, height } = document.querySelector(`#working #${id}`).getBoundingClientRect();
        return { x: x + width / 2, y: y + height / 2 };
      });
    });
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y);
    await page.waitForSelector('#working #Z.lab-connect-target');
    await page.mouse.up();
    await page.waitForSelector('#working [data-direction-for="A:Z"]');
    chai.expect(await position()).to.deep.equal(free);
    await page.click('#open-properties');
    await page.select('#line-end-marker', 'circle');
    await page.click('#apply-properties');
    chai.expect(await page.$('#working [data-direction-for="A:Z"]')).not.to.equal(null);
    chai.expect(await page.$('#working [data-endpoint="end"][data-marker="circle"]')).not.to.equal(null);
    await page.click('#preview-print');
    chai.expect(await page.$eval('#print-sheets', el => el.textContent)).to.include('position does not indicate rank');
    chai.expect(await page.$$('#print-sheets .lab-direction')).to.have.length(3);
    await page.select('#placement', 'auto');
    const layered = await position();
    chai.expect(layered.A[1]).to.be.lessThan(layered.X[1]);
    chai.expect(layered.X[1]).to.be.lessThan(layered.Z[1]);
    const card = await page.$('#working #Z');
    await card.scrollIntoView();
    const box = await card.boundingBox();
    const x = box.x + box.width / 2, y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 54, y - 25);
    await page.mouse.up();
    chai.expect((await position()).Z).to.deep.equal([layered.Z[0] + 54, layered.Z[1]]);
    await page.select('#placement', 'manual');
    chai.expect(await position()).to.deep.equal(free);
  });

  it('retains existing routes during a dragged connection and prints three linked vector A4 sheets', async function () {
    await page.goto(pathToFileURL(path.join(repositoryRoot, 'demo', 'review', 'relationship-editor.html')).href);
    await page.select('#placement', 'stable');
    await page.click('#connect');
    const [from, to] = await page.evaluate(() => {
      document.querySelector('#working').scrollIntoView();
      return ['A', 'Y'].map(id => {
        const { x, y, width, height } = document.querySelector(`#working .node[id="${id}"]`).getBoundingClientRect();
        return { x: x + width / 2, y: y + height / 2 };
      });
    });
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 8 });
    await page.mouse.up();
    chai.expect(await page.$eval('#impact', el => el.textContent)).to.equal(
      'Moved cards: 0. Changed existing paths: 0. Added: 1. Removed: 0.'
    );
    const intrusions = await page.evaluate(() => {
      const cards = [...document.querySelectorAll('#working .node')].map(card => [
        card.offsetLeft, card.offsetTop, card.offsetLeft + card.offsetWidth, card.offsetTop + card.offsetHeight
      ]);
      const path = document.querySelector('#working path[data-from="A"][data-to="Y"]');
      for (let distance = 1; distance < path.getTotalLength(); distance += 1) {
        const { x, y } = path.getPointAtLength(distance);
        if (cards.some(([left, top, right, bottom]) => x > left && x < right && y > top && y < bottom)) return true;
      }
      return false;
    });
    chai.expect(intrusions).to.equal(false);
    await page.click('#preview-print');
    const sheets = await page.$$eval('.lab-sheet', pages => pages.map(sheet => ({
      id: sheet.id,
      refs: [...sheet.querySelectorAll('a[data-ref]')].map(a => [a.dataset.ref, a.hash.slice(1)])
    })));
    chai.expect(sheets).to.have.length(3);
    chai.expect(sheets[0].refs).not.to.be.empty;
    for (const sheet of sheets) for (const [ref, target] of sheet.refs) {
      chai.expect(sheets.find(page => page.id === target).refs).to.deep.include([ref, sheet.id]);
    }
    await page.evaluate(() => { window.print = () => { window.printReady = document.body.classList.contains('print-routing-lab'); }; });
    await page.click('#print-map');
    chai.expect(await page.evaluate(() => window.printReady)).to.equal(true);
    await page.evaluate(() => document.body.classList.add('print-routing-lab'));
    const pdf = Buffer.from(await page.pdf({ preferCSSPageSize: true })).toString('latin1');
    chai.expect([...pdf.matchAll(/\/Type\s*\/Page\b/g)]).to.have.length(3);
    chai.expect([...pdf.matchAll(/\/Subtype\s*\/Link\b/g)]).to.have.length(sheets.flatMap(sheet => sheet.refs).length);
    chai.expect(pdf).not.to.match(/\/Subtype\s*\/Image\b/);
    const sizes = [...pdf.matchAll(/\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/g)];
    chai.expect(sizes).to.have.length(3);
    for (const [, width, height] of sizes) {
      chai.expect(Number(width)).to.be.closeTo(595.28, 1);
      chai.expect(Number(height)).to.be.closeTo(841.89, 1);
    }
  });

  it('exports actual graph connectors, including a cross-rank route, and omits collapsed routes', async function () {
    await page.addScriptTag({ path: require.resolve('html2canvas/dist/html2canvas.min.js') });
    await page.addScriptTag({ path: require.resolve('jspdf/dist/jspdf.umd.min.js') });
    const result = await page.evaluate(async () => {
      const oc = new OrgChart('#chart-container', { exportScale: 1, data: {
        nodes: ['root', 'manager', 'shared'].map(id => ({ id, name: id })),
        edges: [{ from: 'root', to: 'manager' }, { from: 'manager', to: 'shared' }, { from: 'root', to: 'shared' }]
      } });
      HTMLAnchorElement.prototype.click = function () {};
      oc.chart.style.setProperty('--oc-line-color', '#136af7');
      const routes = Array.from(oc.chart.querySelectorAll('path'));
      const bounds = oc.chart.getBoundingClientRect();
      const points = routes.map(path => {
        const p = path.getPointAtLength(path.getTotalLength() / 2).matrixTransform(path.getScreenCTM());
        return { x: p.x - bounds.left, y: p.y - bounds.top };
      });
      let pdfBytes;
      window.jsPDF = function (options) {
        const doc = new window.jspdf.jsPDF(options);
        doc.save = () => { pdfBytes = doc.output('arraybuffer').byteLength; };
        return doc;
      };
      const frames = [];
      for (const collapsed of [false, true]) {
        const manager = document.getElementById('manager');
        if (collapsed) oc.hideChildren(manager);
        else oc.showChildren(manager);
        const canvas = await oc.export('matrix', collapsed ? 'pdf' : 'png');
        const ctx = canvas.getContext('2d');
        frames.push(points.map(point => {
          const rgba = ctx.getImageData(point.x - 2, point.y - 2, 5, 5).data;
          return rgba.some((v, i) => i % 4 === 2 && v > 195 && rgba[i - 2] < 80);
        }));
      }
      return { frames, pdfBytes };
    });
    chai.expect(result.frames).to.deep.equal([[true, true, true], [true, true, false]]);
    chai.expect(result.pdfBytes).to.be.greaterThan(500);
  });

  it('keeps the minimap and sized HTML templates usable with typed graph edges', async function () {
    const result = await page.evaluate(() => {
      const oc = new OrgChart('#chart-container', { minimap: true, data: {
        nodes: ['a', 'b', 'x'].map(id => ({ id })), edges: [{ from: 'a', to: 'x' }, { from: 'b', to: 'x', kind: 'project' }]
      }, nodeTemplate: n => `<strong style="display:block;width:${n.id === 'x' ? 200 : 80}px">${n.id}</strong>` });
      const previewCount = () => {
        oc.updateMinimap(true);
        return document.querySelectorAll('.orgchart-minimap-node').length;
      };
      const node = id => oc.chart.querySelector('#' + id);
      const wider = node('x').offsetWidth - node('a').offsetWidth;
      const counts = [previewCount()];
      oc.hideChildren(node('a')); counts.push(previewCount());
      oc.hideChildren(node('b')); counts.push(previewCount());
      oc.showChildren(node('a')); counts.push(previewCount());
      oc.destroy();
      return { wider, counts, removed: !document.querySelector('.orgchart-minimap') };
    });
    chai.expect(result).to.deep.equal({ wider: 120, counts: [3, 3, 2, 3], removed: true });
  });

  it('keeps relationship dashes in PNG and in the image embedded in PDF', async function () {
    await page.addScriptTag({ path: require.resolve('html2canvas/dist/html2canvas.min.js') });
    await page.addScriptTag({ path: require.resolve('jspdf/dist/jspdf.umd.min.js') });
    const result = await page.evaluate(async () => {
      const oc = new OrgChart('#chart-container', { exportScale: 2,
        edgeTypes: { project: { lineStyle: 'dashed' } }, data: {
          nodes: ['a', 'b', 'x', 'y'].map(id => ({ id, name: id })),
          edges: [{ from: 'a', to: 'x' }, { from: 'b', to: 'y', kind: 'project' }]
        } });
      HTMLAnchorElement.prototype.click = function () {};
      let embedded, pdfBytes;
      window.jsPDF = function (options) {
        const doc = new window.jspdf.jsPDF(options), add = doc.addImage.bind(doc);
        doc.addImage = (image, ...args) => { embedded = image; return add(image, ...args); };
        doc.save = () => { pdfBytes = doc.output('arraybuffer').byteLength; };
        return doc;
      };
      oc.chart.style.setProperty('--oc-line-color', '#136af7');
      oc.showChildren(document.getElementById('b'));
      const readLines = canvas => {
        const bounds = oc.chart.getBoundingClientRect(), ctx = canvas.getContext('2d');
        const ink = Array.from(oc.chart.querySelectorAll('path'), path => {
          const samples = [];
          for (let d = 2; d < path.getTotalLength() - 2; d++) {
            const p = path.getPointAtLength(d).matrixTransform(path.getScreenCTM());
            const rgba = ctx.getImageData((p.x - bounds.left) * 2, (p.y - bounds.top) * 2, 1, 1).data;
            samples.push(rgba[0] < 80 && rgba[2] > 195);
          }
          return samples;
        });
        return { solid: ink[0].length > 0 && ink[0].every(Boolean), dashed: ink[1].includes(true) && ink[1].includes(false) };
      };
      const png = readLines(await oc.export('matrix', 'png'));
      const pdfCanvas = await oc.export('matrix', 'pdf');
      return { png, pdf: readLines(pdfCanvas), sameImage: embedded === pdfCanvas.toDataURL(), pdfBytes };
    });
    for (const lines of [result.png, result.pdf]) chai.expect(lines).to.deep.equal({ solid: true, dashed: true });
    chai.expect(result.sameImage).to.equal(true);
    chai.expect(result.pdfBytes).to.be.greaterThan(500);
  });

  for (const shape of ['five nodes spread over 72000px', '721 nodes in a narrow column']) {
    it('large export includes every node: ' + shape, async function () {
      await page.addScriptTag({ path: require.resolve('html2canvas/dist/html2canvas.min.js') });
      await page.addScriptTag({ path: require.resolve('jspdf/dist/jspdf.umd.min.js') });
      const result = await page.evaluate(async wide => {
        const chart = new OrgChart('#chart-container', {
          verticalLevel: wide ? undefined : 2,
          data: { name: 'Root', children: Array.from({ length: wide ? 4 : 720 }, (_, i) => ({ name: 'Node ' + i })) },
          createNode(node) { node.querySelector('.title').style.backgroundColor = 'rgb(19,177,73)'; }
        });
        if (wide) chart.chart.querySelector('.hierarchy > .nodes').style.columnGap = '24000px';
        const bounds = chart.chart.getBoundingClientRect();
        let url;
        HTMLAnchorElement.prototype.click = function () { url = this.href; };
        async function inspectImage(source, canvas) {
          const image = new Image();
          image.src = source;
          await image.decode();
          const copy = document.createElement('canvas');
          copy.width = image.naturalWidth;
          copy.height = image.naturalHeight;
          const ctx = copy.getContext('2d', { willReadFrequently: true });
          ctx.drawImage(image, 0, 0);
          const scale = wide ? copy.width / bounds.width : copy.height / bounds.height;
          const missing = Array.from(chart.chart.querySelectorAll('.title')).flatMap((title, index) => {
            const r = title.getBoundingClientRect();
            const pixel = ctx.getImageData((r.left - bounds.left + 20) * scale, (r.top - bounds.top + 10) * scale, 1, 1).data;
            return pixel[0] === 19 && pixel[1] === 177 && pixel[2] === 73 ? [] : [index];
          });
          return { sameImage: source === canvas.toDataURL(), missing, size: [copy.width, copy.height] };
        }
        const pngCanvas = await chart.export('large', 'png');
        const png = await inspectImage(url, pngCanvas);
        // jsPDF used to truncate oversized pages even when the PNG itself was valid.
        let pdf, embedded;
        window.jsPDF = function (options) {
          const doc = new window.jspdf.jsPDF(options);
          const add = doc.addImage.bind(doc);
          doc.addImage = function (png, format, x, y, w, h) {
            embedded = png;
            pdf = { fillsPage: x === 0 && y === 0 && Math.abs(w - doc.internal.pageSize.getWidth()) < 0.01
              && Math.abs(h - doc.internal.pageSize.getHeight()) < 0.01, aspect: w / h };
            return add(png, format, x, y, w, h);
          };
          doc.save = function () { pdf.bytes = doc.output('arraybuffer').byteLength; };
          return doc;
        };
        const pdfCanvas = await chart.export('large', 'pdf');
        pdf.image = await inspectImage(embedded, pdfCanvas);
        return { nodes: chart.chart.querySelectorAll('.node').length, width: bounds.width, height: bounds.height, png, pdf };
      }, shape.startsWith('five'));
      const wide = shape.startsWith('five');
      chai.expect(result.nodes).to.equal(wide ? 5 : 721);
      chai.expect(wide ? result.width : result.height).to.be.greaterThan(wide ? 72000 : 20000);
      if (!wide) chai.expect(result.width).to.be.lessThan(300);
      for (const image of [result.png, result.pdf.image]) {
        chai.expect(image.sameImage).to.equal(true);
        chai.expect(image.missing).to.deep.equal([]);
      }
      chai.expect(result.pdf.image.size).to.deep.equal(result.png.size);
      chai.expect(result.pdf.fillsPage).to.equal(true);
      chai.expect(result.pdf.aspect).to.be.closeTo(result.png.size[0] / result.png.size[1], 0.000001);
      chai.expect(result.pdf.bytes).to.be.greaterThan(500);
    });
  }

  it('sorts a collapsed subtree by mouse without changing its parent or losing export order', async function () {
    await page.evaluate(() => {
      window.oc = new OrgChart('#chart-container', { sortableSiblings: true, visibleLevel: 2, data: {
        id: 'root', name: 'Root', children: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' },
          { id: 'c', name: 'C', children: [{ id: 'leaf', name: 'Leaf' }] }]
      } });
      document.querySelector('.hierarchy > .nodes').style.columnGap = '24px';
    });
    const a = await (await page.$('#a')).boundingBox();
    const c = await (await page.$('#c')).boundingBox();
    await page.mouse.move(c.x + c.width / 2, c.y + c.height / 2);
    await page.mouse.down();
    await page.mouse.move(a.x + 5, a.y + a.height / 2, { steps: 15 });
    await page.waitForSelector('#a[data-oc-drop="left"]');
    await page.mouse.up();
    const result = await page.evaluate(() => ({
      hierarchy: oc.getHierarchy(true).children.map(n => n.id),
      flat: oc.getFlatDatasource().map(n => [n.id, n.parent_id]),
      collapsed: !!document.querySelector('#leaf').closest('.hidden'),
      clean: !oc.chart.querySelector('.allowedDrop, [data-oc-drop]')
    }));
    chai.expect(result).to.deep.equal({ hierarchy: ['c', 'a', 'b'], flat: [
      ['root', null], ['c', 'root'], ['leaf', 'c'], ['a', 'root'], ['b', 'root']
    ], collapsed: true, clean: true });
  });
  it('can enter, expand, collapse and leave a branch using only the keyboard', async function () {
    await page.evaluate(() => {
      new OrgChart('#chart-container', { visibleLevel: 1, data: {
        id: 'root', name: 'Root', children: [{ id: 'child', name: 'Child' }]
      } });
      document.body.insertAdjacentHTML('beforeend', '<button id="after">After the chart</button>');
    });
    await page.keyboard.press('Tab');
    chai.expect(await page.evaluate(() => document.activeElement.id)).to.equal('root');
    await page.keyboard.press('Tab');
    const control = '#root > .bottomEdge';
    chai.expect(await page.$eval(control, el => el === document.activeElement && el.getAttribute('aria-expanded'))).to.equal('false');
    await page.keyboard.press('Enter');
    await page.waitForFunction(sel => document.querySelector(sel).getAttribute('aria-expanded') === 'true'
      && !document.getElementById('child').closest('.hidden'), {}, control);
    await page.keyboard.press('Space');
    await page.waitForFunction(sel => document.querySelector(sel).getAttribute('aria-expanded') === 'false'
      && document.getElementById('child').closest('.hidden'), {}, control);
    chai.expect(await page.$eval(control, el => el === document.activeElement)).to.equal(true);
    await page.keyboard.press('Tab');
    chai.expect(await page.evaluate(() => document.activeElement.id)).to.equal('after');
    chai.expect(await page.$(control)).to.equal(null);
    await page.keyboard.down('Shift');
    await page.keyboard.press('Tab');
    await page.keyboard.up('Shift');
    chai.expect(await page.evaluate(() => document.activeElement.id)).to.equal('root');
  });

  it('navigates and toggles the top-down demo with one Tab stop for the chart', async function () {
    await page.goto(pathToFileURL(path.join(repositoryRoot, 'demo', 'keyboard-navigation.html')).href);
    const press = async (key, selector, reverse = false) => {
      if (reverse) await page.keyboard.down('Shift');
      try {
        await page.keyboard.press(key);
      } finally {
        if (reverse) await page.keyboard.up('Shift');
      }
      chai.expect(await page.$eval(selector, el => el === document.activeElement), key).to.equal(true);
    };
    const waitForReports = hidden => page.waitForFunction(hidden =>
      Boolean(document.querySelector('#platform').closest('.hidden')) === hidden
      && !document.querySelector('.orgchart .sliding'), {}, hidden);

    await press('Tab', '.demo-theme-picker select');
    await press('Tab', '#engineering');
    await press('ArrowDown', '#engineering');
    await press('Enter', '#engineering');
    await waitForReports(false);
    await press('ArrowDown', '#platform');
    await press('ArrowLeft', '#platform');
    await press('ArrowRight', '#product');
    await press('ArrowDown', '#product');
    await press('ArrowRight', '#product');
    await page.hover('#platform');
    await press('Tab', 'a[href="index.html"]');
    await press('Tab', '#product', true);
    await press('ArrowLeft', '#platform');
    await press('ArrowUp', '#engineering');
    await press('Space', '#engineering');
    await waitForReports(true);
    await press('ArrowDown', '#engineering');
    await press('Tab', '.demo-theme-picker select', true);

    await page.hover('#engineering');
    await page.click('#engineering > .bottomEdge');
    await waitForReports(false);
  });

  it('distinguishes a gap, a vetoed sibling edge and a reparenting drop at the center', async function () {
    const results = await page.evaluate(() => {
      const oc = new OrgChart('#chart-container', { draggable: true, sortableSiblings: true,
        dropCriteria: (_source, _parent, target) => target.id !== 'blocked',
        data: { id: 'root', name: 'Root', children: ['a', 'b', 'c', 'blocked'].map(id => ({ id, name: id })) }
      });
      const node = id => oc.chart.querySelector('#' + id);
      const siblings = node('a').parentElement.parentElement;
      siblings.style.columnGap = '12px';
      function dispatch(target, type, clientX, clientY) {
        target.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, clientX, clientY }));
      }
      const events = [];
      oc.chart.addEventListener('nodedrop.orgchart', e => events.push(e.detail.position || 'inside'));
      const source = node('c'), a = node('a'), b = node('b');
      oc.filterAllowedDropNodes(source);
      const ar = a.getBoundingClientRect(), br = b.getBoundingClientRect();
      const gap = (ar.right + br.left) / 2, y = ar.top + ar.height / 2;
      dispatch(siblings, 'dragover', gap, y);
      const gapMarker = !!siblings.querySelector('[data-oc-drop="left"], [data-oc-drop="right"]');
      dispatch(siblings, 'drop', gap, y);
      const afterGap = oc.getChildren(node('root')).map(n => n.id);
      oc.filterAllowedDropNodes(source);
      const blocked = node('blocked').getBoundingClientRect();
      dispatch(node('blocked'), 'drop', blocked.x + 3, y);
      oc.chart.addEventListener('nodedrop.orgchart', e => e.preventDefault(), { once: true });
      dispatch(a, 'drop', ar.left + 2, y);
      const afterVeto = oc.getChildren(node('root')).map(n => n.id);
      dispatch(a, 'dragover', ar.left + ar.width / 2, y);
      const center = a.dataset.ocDrop;
      dispatch(a, 'drop', ar.left + ar.width / 2, y);
      return { afterGap, afterVeto, center, events, parent: oc.getParent(source).id, gapMarker };
    });
    chai.expect(results.gapMarker).to.equal(true);
    chai.expect(results.afterGap).to.deep.equal(['a', 'c', 'b', 'blocked']);
    chai.expect(results.afterVeto).to.deep.equal(results.afterGap);
    chai.expect(results.events).to.have.length(3);
    chai.expect(results.center).to.equal('inside');
    chai.expect(results.parent).to.equal('a');
  });

  describe('family datasource compatibility', function () {
    [1280, 390].forEach(function (width) {
      it('source review regressions preserve custom geometry, clipping and reduced-motion controls at width ' + width, async function () {
        await page.setViewport({ width: width, height: 844 });
        await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
        const result = await page.evaluate(async function () {
          const container = document.getElementById('chart-container');
          const chart = new OrgChart(container, { nodeContent: 'title', minimap: true, data: [[
            { id: 'root', name: 'Root', title: 'Root role', children: [[{ id: 'child', name: 'Child', title: 'Long content '.repeat(40) }]] },
            { id: 'partner', name: 'Partner', title: 'Partner role' }
          ]] });
          chart.chart.style.setProperty('--oc-node-width', '200px');
          chart.chart.style.setProperty('--oc-row-height', '28px');
          chart.chart.style.setProperty('--oc-node-padding', '3px');
          chart.chart.style.setProperty('--oc-line-color', 'rgb(20, 120, 80)');
          const root = chart.chart.querySelector('#root');
          const child = chart.chart.querySelector('#child');
          const titleBackground = getComputedStyle(root.querySelector('.title')).backgroundColor;
          root.dispatchEvent(new MouseEvent('mouseenter'));
          root.querySelector(':scope > .bottomEdge').click();
          await Promise.resolve();
          const collapsed = !!child.closest('.hidden');
          root.querySelector(':scope > .bottomEdge').click();
          await Promise.resolve();
          await new Promise(function (resolve) { requestAnimationFrame(function () { requestAnimationFrame(resolve); }); });
          const content = child.querySelector('.content');
          const title = root.querySelector('.title');
          const result = {
            collapsed: collapsed, restored: !child.closest('.hidden') && !child.classList.contains('sliding'),
            titleWidth: title.offsetWidth, rowHeight: title.offsetHeight,
            titleBackground,
            connectorColor: getComputedStyle(root.parentElement, '::after').borderTopColor,
            connectorTop: getComputedStyle(root.parentElement, '::after').top,
            clipped: getComputedStyle(content).overflow === 'hidden' && content.scrollWidth > content.clientWidth,
            previewNodes: container.querySelectorAll('.orgchart-minimap-node').length
          };
          chart.destroy();
          return result;
        });
        chai.expect(result).to.deep.equal({ collapsed: true, restored: true, titleWidth: 200, rowHeight: 28,
          titleBackground: 'rgb(255, 255, 255)', connectorColor: 'rgb(20, 120, 80)', connectorTop: '32px', clipped: true, previewNodes: 3 });
      });

      it('source review regressions keep touch previews compact and cancel them at width ' + width, async function () {
        await page.setViewport({ width: width, height: 844 });
        const result = await page.evaluate(async function () {
          const chart = new OrgChart(document.getElementById('chart-container'), { compact: true, draggable: true,
            data: { id: 'root', name: 'Root', children: Array.from({ length: 100 }, function (unused, index) {
              return { id: 'child-' + index, name: 'Child' };
            }) } });
          const root = chart.chart.querySelector('#root');
          chart.backToLooseHandler({ compactNode: root });
          const rect = root.getBoundingClientRect();
          const event = { touches: [{ clientX: rect.left + 10, clientY: rect.top + 10 }] };
          chart.touchDragImage = chart.createDragImage(event, root);
          const image = chart.touchDragImage;
          chart.moveDragImage({ touches: [{ clientX: 90, clientY: 110 }] }, image);
          chart.moveDragImage({ touches: [{ clientX: 100, clientY: 120 }] }, image);
          await new Promise(requestAnimationFrame);
          const result = { descendants: image.querySelectorAll('.node, .nodes').length, width: image.offsetWidth,
            position: image.style.position, transform: image.style.transform };
          root.dispatchEvent(new Event('touchcancel', { bubbles: true }));
          result.removed = !image.isConnected && chart.touchDragFrame === null;
          chart.destroy();
          return result;
        });
        chai.expect(result).to.deep.equal({ descendants: 0, width: 140, position: 'fixed', transform: 'translate(90px, 110px)', removed: true });
      });
    });

    async function mountFamilyChart(configuration) {
      await page.evaluate(function (settings) {
        const nodeId = settings.nodeId || 'key';
        const person = function (identifier, children) {
          const data = { [nodeId]: identifier, name: identifier };
          if (children) {
            data.children = children;
          }
          return data;
        };
        window.compatFamilyChart = new OrgChart(document.getElementById('chart-container'), {
          data: [[
            person('parent-one', [
              [person('child-one'), person('child-partner')],
              [person('child-two', [[person('grandchild')]])]
            ]),
            person('parent-two', settings.bothParents ? [[person('second-child')]] : undefined)
          ]],
          nodeId: nodeId,
          compact: !!settings.compact,
          visibleLevel: settings.visibleLevel === undefined ? 3 : settings.visibleLevel,
          direction: settings.direction || 't2b',
          draggable: true,
          pan: true,
          zoom: true,
          minimap: true,
          verticalLevel: settings.verticalLevel
        });
      }, configuration || {});
    }

    ['id', 'key'].forEach(function (nodeId) {
      [false, true].forEach(function (compact) {
        it('family couple renders both partners with nodeId=' + nodeId + ' and compact=' + compact, async function () {
          const result = await page.evaluate(function (settings) {
            const chart = new OrgChart(document.getElementById('chart-container'), {
              data: [[
                { [settings.nodeId]: 'partner-one', name: 'Partner one' },
                { [settings.nodeId]: 'partner-two', name: 'Partner two' }
              ]],
              nodeId: settings.nodeId,
              compact: settings.compact,
              draggable: true
            });
            return Array.from(chart.chart.querySelectorAll('.node')).map(function (node) {
              return { id: node.id, draggable: node.draggable };
            });
          }, { nodeId: nodeId, compact: compact });
          chai.expect(result).to.deep.equal([
            { id: 'partner-one', draggable: true },
            { id: 'partner-two', draggable: true }
          ]);
        });
      });
    });

    it('family descendants have actual parents and complete grouped hierarchy', async function () {
      await mountFamilyChart();
      const result = await page.evaluate(function () {
        const chart = window.compatFamilyChart;
        const parent = chart.chart.querySelector('#parent-one');
        const child = chart.chart.querySelector('#child-one');
        const grandchild = chart.chart.querySelector('#grandchild');
        return {
          nodes: chart.chart.querySelectorAll('.node').length,
          parent: chart.getParent(child).id,
          grandparent: chart.getParent(grandchild).id,
          children: chart.getChildren(parent).map(function (node) { return node.id; }),
          hierarchy: chart.getHierarchy()
        };
      });
      chai.expect(result.nodes).to.equal(6);
      chai.expect(result.parent).to.equal('parent-one');
      chai.expect(result.grandparent).to.equal('child-two');
      chai.expect(result.children).to.deep.equal(['child-one', 'child-partner', 'child-two']);
      chai.expect(result.hierarchy).to.deep.equal([[
        { id: 'parent-one', children: [[{ id: 'child-one' }, { id: 'child-partner' }], [{ id: 'child-two', children: [[{ id: 'grandchild' }]] }]] },
        { id: 'parent-two' }
      ]]);
    });

    [false, true].forEach(function (compact) {
      it('family depth limits and expand controls work with compact=' + compact, async function () {
        await mountFamilyChart({ compact: compact, visibleLevel: 1 });
        const result = await page.evaluate(async function () {
          const chart = window.compatFamilyChart;
          const parent = chart.chart.querySelector('#parent-one');
          const child = chart.chart.querySelector('#child-one');
          const grandchild = chart.chart.querySelector('#grandchild');
          const initiallyHidden = child.getClientRects().length === 0 || getComputedStyle(child).opacity === '0';
          parent.dispatchEvent(new MouseEvent('mouseenter'));
          const button = parent.querySelector(':scope > .bottomEdge, :scope > .toggleBtn, :scope > .backToLooseSymbol');
          if (button) {
            button.click();
            await Promise.all(child.getAnimations().map(function (animation) { return animation.finished; }));
          }
          return {
            initiallyHidden: initiallyHidden,
            hasButton: !!button,
            childVisible: child.getClientRects().length > 0 && getComputedStyle(child).opacity !== '0',
            allChildrenVisible: chart.getChildren(parent).every(function (node) { return node.getClientRects().length > 0 && getComputedStyle(node).opacity !== '0'; }),
            grandchildHidden: grandchild.getClientRects().length === 0 || getComputedStyle(grandchild).opacity === '0'
          };
        });
        chai.expect(result).to.deep.equal({ initiallyHidden: true, hasButton: true, childVisible: true, allChildrenVisible: true, grandchildHidden: true });
      });
    });

    [false, true].forEach(function (compact) {
      it('family parents expand only their own child container with compact=' + compact, async function () {
        await mountFamilyChart({ bothParents: true, visibleLevel: 1, compact: compact });
        const result = await page.evaluate(async function () {
          const chart = window.compatFamilyChart;
          const parent = chart.chart.querySelector('#parent-two');
          const ownChild = chart.chart.querySelector('#second-child');
          parent.dispatchEvent(new MouseEvent('mouseenter'));
          parent.querySelector(':scope > .bottomEdge, :scope > .backToLooseSymbol').click();
          await Promise.all(ownChild.getAnimations().map(function (animation) { return animation.finished; }));
          return {
            ownVisible: ownChild.getClientRects().length > 0 && getComputedStyle(ownChild).opacity !== '0',
            otherHidden: chart.chart.querySelector('#child-one').getClientRects().length === 0
          };
        });
        chai.expect(result).to.deep.equal({ ownVisible: true, otherHidden: true });
      });
    });

    [1280, 390].forEach(function (width) {
      it('family spouses share child controls with keyboard support at width ' + width, async function () {
        await page.setViewport({ width: width, height: 800 });
        await mountFamilyChart();
        await page.hover('#parent-two');
        await page.focus('#parent-two > .bottomEdge');
        await page.keyboard.press('Enter');
        await page.waitForFunction(function () {
          return !!document.getElementById('child-one').closest('.hidden');
        });
        const collapsed = await page.evaluate(function () {
          return {
            bothParentsVisible: ['parent-one', 'parent-two'].every(function (id) {
              return !document.getElementById(id).closest('.hidden');
            }),
            peerArrow: document.querySelector('#parent-two > .bottomEdge').classList.contains(window.compatFamilyChart.options.icons.collapseToDown)
          };
        });
        chai.expect(collapsed).to.deep.equal({ bothParentsVisible: true, peerArrow: true });

        await page.hover('#parent-one');
        await page.click('#parent-one > .bottomEdge');
        await page.waitForFunction(function () {
          const child = document.getElementById('child-one');
          return !child.closest('.hidden') && !child.classList.contains('sliding');
        });
        await page.hover('#parent-two');
        const restored = await page.evaluate(function () {
          const chart = window.compatFamilyChart;
          return {
            peerArrow: document.querySelector('#parent-two > .bottomEdge').classList.contains(chart.options.icons.expandToUp),
            childOwner: chart.getParent(document.getElementById('child-one')).id,
            peerChildren: chart.getChildren(document.getElementById('parent-two')).length,
            nodeCount: chart.chart.querySelectorAll('.node').length
          };
        });
        chai.expect(restored).to.deep.equal({ peerArrow: true, childOwner: 'parent-one', peerChildren: 0, nodeCount: 6 });
      });
    });

    ['children', 'siblings'].forEach(function (relation) {
      it('family spouse connector animation follows nodes when toggling ' + relation, async function () {
        await mountFamilyChart();
        await page.hover('#child-one');
        const result = await page.evaluate(async function (relatedNodes) {
          const chart = window.compatFamilyChart;
          const node = chart.chart.querySelector('#child-one');
          const family = node.closest('.hierarchy');
          const selectedNode = chart.chart.querySelector(relatedNodes === 'children' ? '#parent-one' : '#child-two');
          selectedNode.dispatchEvent(new MouseEvent('mouseenter'));
          const button = selectedNode.querySelector(relatedNodes === 'children' ? ':scope > .bottomEdge' : ':scope > .leftEdge');
          const sampleTransition = async function () {
            getComputedStyle(node).opacity;
            getComputedStyle(family, '::after').opacity;
            const connectorAnimations = family.getAnimations({ subtree: true }).filter(function (animation) {
              return animation.effect.target === family;
            });
            const animations = node.getAnimations().concat(connectorAnimations);
            const sampleTime = node.getAnimations()[0].effect.getComputedTiming().duration / 2;
            animations.forEach(function (animation) {
              animation.pause();
              animation.currentTime = sampleTime;
            });
            const nodeStyle = getComputedStyle(node);
            const connectorStyle = getComputedStyle(family, '::after');
            const sample = {
              nodeOpacity: Number(nodeStyle.opacity),
              connectorOpacity: Number(connectorStyle.opacity),
              nodeTransform: nodeStyle.transform,
              connectorTransform: connectorStyle.transform
            };
            const completed = new Promise(function (resolve) {
              node.addEventListener('transitionend', resolve, { once: true });
            });
            animations.forEach(function (animation) { animation.finish(); });
            await completed;
            return sample;
          };

          getComputedStyle(family, '::after').opacity;
          button.click();
          const hiding = await sampleTransition();
          const hidden = !!node.closest('.hidden');
          button.click();
          const showing = await sampleTransition();
          return {
            hiding: hiding,
            hidden: hidden,
            showing: showing,
            visible: !node.closest('.hidden'),
            finalOpacity: getComputedStyle(family, '::after').opacity
          };
        }, relation);

        [result.hiding, result.showing].forEach(function (sample) {
          chai.expect(sample.nodeOpacity).to.be.greaterThan(0).and.lessThan(1);
          chai.expect(sample.connectorOpacity).to.be.closeTo(sample.nodeOpacity, 0.001);
          chai.expect(sample.connectorTransform).to.equal(sample.nodeTransform);
        });
        chai.expect(result.hidden).to.equal(true);
        chai.expect(result.visible).to.equal(true);
        chai.expect(result.finalOpacity).to.equal('1');
      });
    });

    it('family sibling queries include all nodes with the same chart parent', async function () {
      await mountFamilyChart();
      const siblings = await page.evaluate(function () {
        const chart = window.compatFamilyChart;
        return chart.getSiblings(chart.chart.querySelector('#child-one')).map(function (node) { return node.id; }).sort();
      });
      chai.expect(siblings).to.deep.equal(['child-partner', 'child-two']);
    });

    [false, true].forEach(function (compact) {
      it('family addChildren and removeNodes retain other group members with compact=' + compact, async function () {
        await mountFamilyChart({ compact: compact });
        const result = await page.evaluate(function () {
          const chart = window.compatFamilyChart;
          chart.addChildren(chart.chart.querySelector('#parent-one'), [{ key: 'added-one', name: 'Added one' }]);
          chart.addChildren(chart.chart.querySelector('#parent-two'), [{ key: 'added-two', name: 'Added two' }]);
          chart.removeNodes(chart.chart.querySelector('#child-one'));
          return {
            firstParent: chart.getParent(chart.chart.querySelector('#added-one')).id,
            secondParent: chart.getParent(chart.chart.querySelector('#added-two')).id,
            partnerParent: chart.getParent(chart.chart.querySelector('#child-partner')).id,
            count: chart.chart.querySelectorAll('.node').length,
            hierarchy: chart.getHierarchy()
          };
        });
        chai.expect(result.firstParent).to.equal('parent-one');
        chai.expect(result.secondParent).to.equal('parent-two');
        chai.expect(result.partnerParent).to.equal('parent-one');
        chai.expect(result.count).to.equal(7);
        chai.expect(result.hierarchy).to.be.an('array');
      });

      it('family addSiblings and addParent reparent only the selected member with compact=' + compact, async function () {
        await mountFamilyChart({ compact: compact });
        const result = await page.evaluate(function () {
          const chart = window.compatFamilyChart;
          chart.addSiblings(chart.chart.querySelector('#child-one'), [{ key: 'added-sibling', name: 'Added sibling' }]);
          chart.addParent(chart.chart.querySelector('#child-one'), { key: 'added-parent', name: 'Added parent' });
          return {
            childParent: chart.getParent(chart.chart.querySelector('#child-one')).id,
            parentParent: chart.getParent(chart.chart.querySelector('#added-parent')).id,
            partnerParent: chart.getParent(chart.chart.querySelector('#child-partner')).id,
            siblingParent: chart.getParent(chart.chart.querySelector('#added-sibling')).id,
            count: chart.chart.querySelectorAll('.node').length,
            hierarchy: chart.getHierarchy()
          };
        });
        chai.expect(result).to.include({ childParent: 'added-parent', parentParent: 'parent-one', partnerParent: 'parent-one', siblingParent: 'parent-one', count: 8 });
        chai.expect(result.hierarchy).to.be.an('array');
      });
    });
  });

  describe('extended browser workflows across datasource types', function () {
    this.timeout(120000);
    ['json', 'ul', 'family', 'hybrid', 'compact-data'].forEach(function (sourceType) {
      directions.forEach(function (direction) {
        it(sourceType + ' / ' + direction + ' / all 128 switch masks', async function () {
          await page.addStyleTag({ content: '.orgchart .node { transition: none !important; }' });
          const completed = await page.evaluate(async function (settings) {
            const switches = ['pan', 'zoom', 'minimap', 'draggable', 'compact', 'toggleSiblingsResp', 'exportButton'];
            const assert = function (condition, message, mask) {
              if (!condition) {
                throw new Error(settings.sourceType + ' / ' + settings.direction + ' / mask ' + mask + ': ' + message);
              }
            };
            const makePerson = function (id, children) {
              const person = { id: id, key: 'key-' + id, name: id, label: 'Label ' + id };
              if (children) {
                person.children = children;
              }
              return person;
            };
            const makeList = function (data) {
              const list = document.createElement('ul');
              const item = document.createElement('li');
              ['id', 'key', 'label'].forEach(function (key) { item.dataset[key] = data[key]; });
              item.appendChild(document.createTextNode(data.name));
              if (data.children) {
                const children = document.createElement('ul');
                data.children.forEach(function (child) { children.appendChild(makeList(child).firstElementChild); });
                item.appendChild(children);
              }
              list.appendChild(item);
              return list;
            };
            const basis = function (element) {
              const matrix = new DOMMatrix(getComputedStyle(element).transform);
              const scale = Math.hypot(matrix.m11, matrix.m12, matrix.m13);
              return [matrix.m11, matrix.m12, matrix.m21, matrix.m22].map(function (value) { return Math.round(value / scale * 1000000); }).join(',');
            };
            const finish = function (chart) {
              Array.from(chart.chart.querySelectorAll('.sliding')).forEach(function (node) {
                node.dispatchEvent(new Event('transitionend', { bubbles: true }));
              });
            };
            const expand = function (chart, node) {
              if (node.classList.contains('compact')) {
                chart.backToLooseHandler({ compactNode: node });
              } else if (!chart.getNodeState(node, 'children').visible) {
                chart.showChildren(node);
                finish(chart);
              }
            };
            let total = 0;
            for (let mask = 0; mask < 128; mask += 1) {
              document.body.innerHTML = '<div id="chart-host"><div id="chart-container"></div></div>';
              const root = makePerson('root', [makePerson('first'), makePerson('middle', [makePerson('grandchild')]), makePerson('last')]);
              let data = root;
              let expectedCount = 5;
              if (settings.sourceType === 'family') {
                root.children[1].children = root.children[1].children.map(function (person) { return [person]; });
                root.children = root.children.map(function (person) { return [person]; });
                root.children[0].push(makePerson('first-partner'));
                data = [[root, makePerson('root-partner')]];
                expectedCount = 7;
              } else if (settings.sourceType === 'ul') {
                data = makeList(root);
              } else if (settings.sourceType === 'hybrid') {
                root.hybrid = true;
              } else if (settings.sourceType === 'compact-data') {
                root.compact = true;
              }
              const options = {
                data: data, direction: settings.direction, visibleLevel: mask % 3 + 1,
                nodeId: mask % 2 ? 'key' : 'id', nodeTitle: mask % 2 ? 'label' : 'name',
                nodeContent: 'name', icons: { parentNode: 'oci-plus-square' },
                exportFilename: 'Workflow', exportScale: 2, exportFileextension: mask % 2 ? 'pdf' : 'png',
                createNode: function (node) { node.dataset.custom = 'true'; }
              };
              switches.forEach(function (key, index) { options[key] = !!(mask & (1 << index)); });
              const container = document.getElementById('chart-container');
              const chart = new OrgChart(container, options);
              const nodeFor = function (id) { return chart.chart.querySelector('[id="' + (options.nodeId === 'key' ? 'key-' : '') + id + '"]'); };
              const rootNode = nodeFor('root');
              const originalBasis = basis(chart.chart);
              assert(chart.chart.querySelectorAll('.node').length === expectedCount, 'initial nodes missing', mask);
              expand(chart, rootNode);
              const source = nodeFor('first');
              const target = nodeFor('middle');
              assert(source.getClientRects().length > 0 && getComputedStyle(source).opacity !== '0', 'source cannot expand', mask);
              if (options.zoom) {
                const rect = container.getBoundingClientRect();
                container.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: -100, clientX: rect.left + 80, clientY: rect.top + 80 }));
                assert(basis(chart.chart) === originalBasis, 'zoom changed direction', mask);
              }
              if (options.minimap) {
                const minimap = container.querySelector('.orgchart-minimap');
                const before = new DOMMatrix(getComputedStyle(chart.chart).transform);
                const scale = Math.hypot(before.m11, before.m12, before.m13);
                const rect = minimap.getBoundingClientRect();
                minimap.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: -100, clientX: rect.left + 5, clientY: rect.top + 5 }));
                const after = new DOMMatrix(getComputedStyle(chart.chart).transform);
                assert(Math.abs(Math.hypot(after.m11, after.m12, after.m13) - scale * 1.2) < 0.000001, 'minimap wheel repeated', mask);
                assert(basis(chart.chart) === originalBasis, 'minimap changed direction', mask);
              }
              if (options.pan) {
                chart.chart.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, clientX: 100, clientY: 100 }));
                chart.chart.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: 120, clientY: 110 }));
                document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
                assert(basis(chart.chart) === originalBasis, 'pan changed direction', mask);
              }
              if (options.draggable) {
                chart.filterAllowedDropNodes(source);
                assert(target.classList.contains('allowedDrop'), 'valid target excluded', mask);
                await chart.dropHandler({ dropZone: target });
                assert(chart.getParent(nodeFor('first')).id === nodeFor('middle').id, 'wrong drop parent', mask);
                assert(nodeFor('first').getClientRects().length > 0 && getComputedStyle(nodeFor('first')).opacity !== '0', 'drop target stayed collapsed', mask);
                if (settings.sourceType === 'family') {
                  assert(chart.getParent(nodeFor('first-partner')).id === nodeFor('middle').id, 'drag split the family group', mask);
                }
                chart.setOptions('chartClass', 'workflow-chart secondary');
                assert(chart.getParent(nodeFor('first')).id === nodeFor('middle').id, 'reconfiguration lost drop', mask);
                if (settings.sourceType === 'family') {
                  assert(chart.getParent(nodeFor('first-partner')).id === nodeFor('middle').id, 'reconfiguration split the family group', mask);
                }
              }
              assert(chart.chart.querySelectorAll('.node').length === expectedCount, 'nodes lost after workflow', mask);
              assert(chart.chart.querySelectorAll('[data-custom=true]').length === expectedCount, 'createNode lost', mask);
              if (options.exportButton) {
                let exported = false;
                window.html2canvas = function () { return Promise.resolve({ width: 640, height: 320 }); };
                chart.exportPNG = chart.exportPDF = function (canvas, filename) { exported = filename === 'Workflow'; };
                chart.exportButtonElement.click();
                await chart.exportState.promise;
                assert(exported, 'export routing failed', mask);
              }
              chart.unbindPan();
              chart.unbindZoom();
              chart.detachMinimap();
              total += 1;
            }
            return total;
          }, { sourceType: sourceType, direction: direction });
          chai.expect(completed).to.equal(128);
        });
      });
    });
  });

  async function mountCompactChart(configuration) {
    await page.evaluate(function (settings) {
      const identifierField = settings.nodeId || 'id';
      const person = function (identifier, children) {
        const data = { [identifierField]: identifier, name: identifier };
        if (children) {
          data.children = children;
        }
        return data;
      };
      const data = person('root', [
        person('manager', Array.from({ length: 10 }, function (unused, index) {
          return person('child-' + index, settings.nested && index === 0 ? [person('grandchild')] : undefined);
        })),
        person('target', [person('target-child')]),
        person('other')
      ]);
      const options = {
        data: data,
        nodeId: identifierField,
        draggable: settings.mode !== 'literal',
        visibleLevel: settings.visibleLevel === undefined ? 3 : settings.visibleLevel,
        direction: settings.direction || 't2b',
        verticalLevel: settings.verticalLevel,
        pan: !!settings.navigation,
        zoom: !!settings.navigation,
        minimap: !!settings.navigation
      };
      if (settings.hybrid) {
        data.children[0].hybrid = true;
      }
      if (settings.mode === 'data') {
        data.children[0].compact = true;
      } else if (settings.mode === 'boolean' || settings.mode === 'literal') {
        options.compact = true;
        if (settings.mode === 'literal') {
          delete options.draggable;
          options.drag = true;
        }
      } else if (settings.mode === 'normal') {
        options.compact = false;
      } else {
        options.compact = function (nodeData) { return (nodeData.children || []).length >= 5; };
      }
      window.compatCompactChart = new OrgChart(document.getElementById('chart-container'), options);
    }, configuration || {});
  }

  async function expandCompactManager() {
    await page.evaluate(function () {
      const chart = window.compatCompactChart;
      const root = chart.chart.querySelector('#root');
      root.dispatchEvent(new MouseEvent('mouseenter'));
      if (!chart.getNodeState(root, 'children').visible) {
        root.querySelector(':scope > .bottomEdge').click();
      }
    });
    await page.waitForFunction(function () { return !window.compatCompactChart.chart.querySelector('.sliding'); });
    await page.evaluate(function () {
      window.compatCompactChart.chart.querySelector('#manager').dispatchEvent(new MouseEvent('mouseenter'));
      window.compatCompactChart.chart.querySelector('#manager > .backToLooseSymbol').click();
    });
  }

  describe('compact layout compatibility', function () {
    ['callback', 'data'].forEach(function (mode) {
      it('compact layout relations include every real child with ' + mode, async function () {
        await mountCompactChart({ mode: mode });
        const result = await page.evaluate(function () {
          const chart = window.compatCompactChart;
          const source = chart.chart.querySelector('#child-0');
          const manager = chart.chart.querySelector('#manager');
          const hierarchy = chart.getHierarchy();
          return {
            parent: chart.getParent(source).id,
            children: chart.getChildren(manager).map(function (node) { return node.id; }),
            siblings: chart.getSiblings(source).length,
            hierarchyChildren: (hierarchy.children[0].children || []).length
          };
        });
        chai.expect(result.parent).to.equal('manager');
        chai.expect(result.children).to.deep.equal(Array.from({ length: 10 }, function (unused, index) { return 'child-' + index; }));
        chai.expect(result.siblings).to.equal(9);
        chai.expect(result.hierarchyChildren).to.equal(10);
      });

      ['id', 'key'].forEach(function (nodeId) {
        it('compact layout drag moves only the selected child with ' + mode + ' and ' + nodeId, async function () {
          await mountCompactChart({ mode: mode, nodeId: nodeId });
          await expandCompactManager();
          const result = await page.evaluate(async function () {
            const chart = window.compatCompactChart;
            const source = chart.chart.querySelector('#child-0');
            const manager = chart.chart.querySelector('#manager');
            const target = chart.chart.querySelector('#target');
            const peer = chart.chart.querySelector('#child-1');
            let oldParent;
            chart.chart.addEventListener('nodedrop.orgchart', function (event) { oldParent = event.detail.dragZone.id; });
            source.dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer: new DataTransfer() }));
            const peerAllowed = peer.classList.contains('allowedDrop');
            await chart.dropHandler({ dropZone: target });
            const movedSource = chart.chart.querySelector('#child-0');
            const movedManager = chart.chart.querySelector('#manager');
            const movedTarget = chart.chart.querySelector('#target');
            return {
              oldParent: oldParent, peerAllowed: peerAllowed,
              sourceParent: chart.getParent(movedSource).id,
              managerParent: chart.getParent(movedManager).id,
              managerChildren: chart.getChildren(movedManager).length,
              targetChildren: chart.getChildren(movedTarget).map(function (node) { return node.id; }),
              sourceNestedInManager: movedManager.contains(movedSource)
            };
          });
          chai.expect(result.oldParent).to.equal('manager');
          chai.expect(result.peerAllowed).to.equal(true);
          chai.expect(result.sourceParent).to.equal('target');
          chai.expect(result.managerParent).to.equal('root');
          chai.expect(result.managerChildren).to.equal(9);
          chai.expect(result.targetChildren).to.deep.equal(['target-child', 'child-0']);
          chai.expect(result.sourceNestedInManager).to.equal(false);
        });
      });
    });

    [1, 2, 3].forEach(function (visibleLevel) {
      it('compact layout expands children after visibleLevel=' + visibleLevel, async function () {
        await mountCompactChart({ visibleLevel: visibleLevel });
        await expandCompactManager();
        const visible = await page.evaluate(function () {
          const source = window.compatCompactChart.chart.querySelector('#child-0');
          return source.getClientRects().length > 0 && getComputedStyle(source).opacity !== '0' && !source.classList.contains('slide-up');
        });
        chai.expect(visible).to.equal(true);
      });
    });

    it('compact layout supports literal visibleLevel=true, drag=true, compact=true', async function () {
      await mountCompactChart({ mode: 'literal', visibleLevel: true });
      const result = await page.evaluate(function () {
        const chart = window.compatCompactChart;
        chart.chart.querySelector('#root').dispatchEvent(new MouseEvent('mouseenter'));
        chart.chart.querySelector('#root > .backToLooseSymbol').click();
        chart.chart.querySelector('#manager').dispatchEvent(new MouseEvent('mouseenter'));
        chart.chart.querySelector('#manager > .backToLooseSymbol').click();
        const source = chart.chart.querySelector('#child-0');
        return { draggable: source.draggable, visible: getComputedStyle(source).opacity !== '0' && source.getClientRects().length > 0 };
      });
      chai.expect(result).to.deep.equal({ draggable: true, visible: true });
    });

    [
      { source: 'target-child', target: 'manager', expectedParent: 'manager', parent: 'target', remaining: 0 },
      { source: 'child-1', target: 'child-2', expectedParent: 'child-2', parent: 'manager', remaining: 9 },
      { source: 'child-0', target: 'target', expectedParent: 'target', parent: 'manager', remaining: 9, nested: true },
      { source: 'manager', target: 'target', expectedParent: 'target', parent: 'root', remaining: 2 }
    ].forEach(function (scenario) {
      it('compact layout moves ' + scenario.source + ' into ' + scenario.target + ' without losing descendants', async function () {
        await mountCompactChart({ nested: scenario.nested });
        await expandCompactManager();
        const result = await page.evaluate(async function (settings) {
          const chart = window.compatCompactChart;
          const source = chart.chart.querySelector('#' + settings.source);
          const target = chart.chart.querySelector('#' + settings.target);
          chart.filterAllowedDropNodes(source);
          const sourceAllowed = source.classList.contains('allowedDrop');
          const descendantsAllowed = Array.from(source.querySelectorAll('.node')).some(function (node) { return node.classList.contains('allowedDrop'); });
          await chart.dropHandler({ dropZone: target });
          const movedSource = chart.chart.querySelector('#' + settings.source);
          const parent = chart.chart.querySelector('#' + settings.parent);
          const grandchild = chart.chart.querySelector('#grandchild');
          return {
            parent: chart.getParent(movedSource).id,
            remaining: chart.getChildren(parent).length,
            grandchildParent: grandchild ? chart.getParent(grandchild).id : null,
            total: chart.chart.querySelectorAll('.node').length,
            sourceAllowed: sourceAllowed, descendantsAllowed: descendantsAllowed
          };
        }, scenario);
        chai.expect(result.parent).to.equal(scenario.expectedParent);
        chai.expect(result.remaining).to.equal(scenario.remaining);
        chai.expect(result.total).to.equal(scenario.nested ? 16 : 15);
        chai.expect(result.sourceAllowed).to.equal(false);
        chai.expect(result.descendantsAllowed).to.equal(false);
        if (scenario.nested) {
          chai.expect(result.grandchildParent).to.equal('child-0');
        }
      });
    });

    it('compact layout keeps the last child visible when the source manager becomes a leaf', async function () {
      await mountCompactChart();
      await expandCompactManager();
      const result = await page.evaluate(async function () {
        const chart = window.compatCompactChart;
        for (let index = 0; index < 10; index += 1) {
          const source = chart.chart.querySelector('#child-' + index);
          const target = chart.chart.querySelector('#target');
          chart.filterAllowedDropNodes(source);
          await chart.dropHandler({ dropZone: target });
        }
        const source = chart.chart.querySelector('#child-9');
        const manager = chart.chart.querySelector('#manager');
        return {
          total: chart.chart.querySelectorAll('.node').length,
          children: chart.getChildren(manager).length,
          targetChildren: chart.getChildren(chart.chart.querySelector('#target')).length,
          parent: chart.getParent(source).id,
          visible: getComputedStyle(source).opacity !== '0' && source.getClientRects().length > 0
        };
      });
      chai.expect(result).to.deep.equal({ total: 15, children: 0, targetChildren: 11, parent: 'target', visible: true });
    });

    it('compact layout preserves a prior normal-layout drop when enabled later', async function () {
      await mountCompactChart({ mode: 'normal' });
      const result = await page.evaluate(async function () {
        const chart = window.compatCompactChart;
        chart.filterAllowedDropNodes(chart.chart.querySelector('#child-0'));
        await chart.dropHandler({ dropZone: chart.chart.querySelector('#target') });
        chart.setOptions('compact', true);
        return { parent: chart.getParent(chart.chart.querySelector('#child-0')).id, total: chart.chart.querySelectorAll('.node').length };
      });
      chai.expect(result).to.deep.equal({ parent: 'target', total: 15 });
    });

    it('compact layout permits addChildren and removeNodes without changing sibling branches', async function () {
      await mountCompactChart();
      const result = await page.evaluate(function () {
        const chart = window.compatCompactChart;
        chart.addChildren(chart.chart.querySelector('#manager'), [{ id: 'added', name: 'Added' }]);
        const afterAdd = chart.getChildren(chart.chart.querySelector('#manager')).map(function (node) { return node.id; });
        chart.removeNodes(chart.chart.querySelector('#child-0'));
        const manager = chart.chart.querySelector('#manager');
        return {
          afterAdd: afterAdd,
          managerExists: !!manager,
          managerChildren: manager ? chart.getChildren(manager).length : 0,
          targetExists: !!chart.chart.querySelector('#target'),
          total: chart.chart.querySelectorAll('.node').length
        };
      });
      chai.expect(result.afterAdd).to.have.length(11);
      chai.expect(result.afterAdd).to.include('added');
      chai.expect(result.managerExists).to.equal(true);
      chai.expect(result.managerChildren).to.equal(10);
      chai.expect(result.targetExists).to.equal(true);
      chai.expect(result.total).to.equal(15);
    });

    it('compact layout can be disabled without leaving inherited compact flags', async function () {
      await mountCompactChart({ mode: 'boolean', nested: true });
      const result = await page.evaluate(function () {
        const chart = window.compatCompactChart;
        chart.setOptions('compact', false);
        return {
          compactNodes: chart.chart.querySelectorAll('.node.compact').length,
          parent: chart.getParent(chart.chart.querySelector('#child-0')).id,
          grandchildParent: chart.getParent(chart.chart.querySelector('#grandchild')).id,
          total: chart.chart.querySelectorAll('.node').length
        };
      });
      chai.expect(result).to.deep.equal({ compactNodes: 0, parent: 'manager', grandchildParent: 'child-0', total: 16 });
    });

    directions.forEach(function (direction) {
      [2, 3].forEach(function (verticalLevel) {
        it('compact layout + verticalLevel=' + verticalLevel + ' + direction=' + direction + ' supports drag and expansion', async function () {
          await mountCompactChart({ mode: 'boolean', direction: direction, verticalLevel: verticalLevel, visibleLevel: 1, navigation: true });
          const result = await page.evaluate(async function () {
            const chart = window.compatCompactChart;
            const root = chart.chart.querySelector('#root');
            const manager = chart.chart.querySelector('#manager');
            const child = chart.chart.querySelector('#child-0');
            root.dispatchEvent(new MouseEvent('mouseenter'));
            const rootButton = root.querySelector(':scope > .backToLooseSymbol, :scope > .bottomEdge, :scope > .toggleBtn');
            rootButton.click();
            manager.dispatchEvent(new Event('transitionend', { bubbles: true }));
            manager.dispatchEvent(new MouseEvent('mouseenter'));
            const managerButton = manager.querySelector(':scope > .backToLooseSymbol, :scope > .bottomEdge, :scope > .toggleBtn');
            managerButton.click();
            child.dispatchEvent(new Event('transitionend', { bubbles: true }));
            await Promise.all(child.getAnimations().map(function (animation) { return animation.finished; }));
            const expanded = child.getClientRects().length > 0 && getComputedStyle(child).opacity !== '0';
            chart.filterAllowedDropNodes(child);
            await chart.dropHandler({ dropZone: chart.chart.querySelector('#target') });
            const movedChild = chart.chart.querySelector('#child-0');
            const movedManager = chart.chart.querySelector('#manager');
            return {
              expanded: expanded,
              parent: chart.getParent(movedChild).id,
              managerParent: chart.getParent(movedManager).id,
              total: chart.chart.querySelectorAll('.node').length,
              children: chart.getChildren(movedManager).length,
              direction: chart.options.direction,
              minimap: !!document.querySelector('.orgchart-minimap')
            };
          });
          chai.expect(result.expanded).to.equal(true);
          chai.expect(result.parent).to.equal('target');
          chai.expect(result.managerParent).to.equal('root');
          chai.expect(result.total).to.equal(15);
          chai.expect(result.children).to.equal(9);
          chai.expect(result.direction).to.equal(direction);
          chai.expect(result.minimap).to.equal(true);
        });
      });
    });

    it('compact layout + hybrid data uses matching child containers and toggle controls', async function () {
      await mountCompactChart({ mode: 'boolean', hybrid: true, visibleLevel: 2 });
      const result = await page.evaluate(async function () {
        const chart = window.compatCompactChart;
        chart.chart.querySelector('#root').dispatchEvent(new MouseEvent('mouseenter'));
        chart.chart.querySelector('#root > .backToLooseSymbol').click();
        const manager = chart.chart.querySelector('#manager');
        const source = chart.chart.querySelector('#child-0');
        manager.dispatchEvent(new MouseEvent('mouseenter'));
        const bottomEdge = manager.querySelector(':scope > .bottomEdge');
        const initiallyHidden = source.getClientRects().length === 0 || getComputedStyle(source).opacity === '0';
        bottomEdge.click();
        source.dispatchEvent(new Event('transitionend', { bubbles: true }));
        await Promise.all(source.getAnimations().map(function (animation) { return animation.finished; }));
        return {
          initiallyHidden: initiallyHidden,
          expanded: source.getClientRects().length > 0 && getComputedStyle(source).opacity !== '0',
          verticalContainer: manager.nextElementSibling.classList.contains('vertical'),
          children: chart.getChildren(manager).length
        };
      });
      chai.expect(result).to.deep.equal({ initiallyHidden: true, expanded: true, verticalContainer: true, children: 10 });
    });

    it('compact layout supports adding siblings and an intermediate parent', async function () {
      await mountCompactChart();
      const result = await page.evaluate(function () {
        const chart = window.compatCompactChart;
        chart.addSiblings(chart.chart.querySelector('#child-0'), [{ id: 'added-sibling', name: 'Sibling' }]);
        chart.addParent(chart.chart.querySelector('#child-0'), { id: 'added-parent', name: 'Parent' });
        const child = chart.chart.querySelector('#child-0');
        const addedParent = chart.chart.querySelector('#added-parent');
        return {
          childParent: chart.getParent(child).id,
          parentParent: chart.getParent(addedParent).id,
          addedSiblingParent: chart.getParent(chart.chart.querySelector('#added-sibling')).id,
          managerChildren: chart.getChildren(chart.chart.querySelector('#manager')).length,
          total: chart.chart.querySelectorAll('.node').length
        };
      });
      chai.expect(result).to.deep.equal({ childParent: 'added-parent', parentParent: 'manager', addedSiblingParent: 'manager', managerChildren: 11, total: 17 });
    });

    it('compact layout honors dropCriteria and cancelable drop events', async function () {
      await mountCompactChart();
      const result = await page.evaluate(async function () {
        const chart = window.compatCompactChart;
        let callbackParent;
        chart.options.dropCriteria = function (source, parent, target) {
          callbackParent = parent.id;
          return target.id === 'target';
        };
        const source = chart.chart.querySelector('#child-0');
        const target = chart.chart.querySelector('#target');
        chart.filterAllowedDropNodes(source);
        const allowed = Array.from(chart.chart.querySelectorAll('.allowedDrop')).map(function (node) { return node.id; });
        chart.chart.addEventListener('nodedrop.orgchart', function (event) { event.preventDefault(); }, { once: true });
        await chart.dropHandler({ dropZone: target });
        return { allowed: allowed, callbackParent: callbackParent, parent: chart.getParent(source).id, total: chart.chart.querySelectorAll('.node').length };
      });
      chai.expect(result).to.deep.equal({ allowed: ['target'], callbackParent: 'manager', parent: 'manager', total: 15 });
    });

    it('compact layout retains nodeTemplate, nodeContent, createNode and custom icons during rebuild', async function () {
      await mountCompactChart();
      const result = await page.evaluate(async function () {
        const chart = window.compatCompactChart;
        chart.setOptions({
          nodeContent: 'name',
          nodeTemplate: function (data) { return '<div class="title">' + data.name + '</div><div class="content">' + data.name + '</div>'; },
          createNode: function (node) { node.setAttribute('data-custom', 'true'); },
          icons: { parentNode: 'oci-plus-square' }
        });
        chart.filterAllowedDropNodes(chart.chart.querySelector('#child-0'));
        await chart.dropHandler({ dropZone: chart.chart.querySelector('#target') });
        const source = chart.chart.querySelector('#child-0');
        return {
          parent: chart.getParent(source).id,
          customNodes: chart.chart.querySelectorAll('[data-custom=true]').length,
          title: source.querySelector('.title').textContent,
          content: source.querySelector('.content').textContent,
          icon: chart.options.icons.parentNode,
          theme: chart.options.icons.theme
        };
      });
      chai.expect(result).to.deep.equal({ parent: 'target', customNodes: 15, title: 'child-0', content: 'child-0', icon: 'oci-plus-square', theme: 'oci' });
    });

    it('compact layout hides vertical descendants when the compact parent is closed', async function () {
      await mountCompactChart({ mode: 'boolean', verticalLevel: 3, visibleLevel: true });
      const result = await page.evaluate(function () {
        const chart = window.compatCompactChart;
        chart.chart.querySelector('#root').dispatchEvent(new MouseEvent('mouseenter'));
        chart.chart.querySelector('#root > .backToLooseSymbol').click();
        chart.chart.querySelector('#root > .backToCompactSymbol').click();
        return chart.chart.querySelector('#child-0').getClientRects().length;
      });
      chai.expect(result).to.equal(0);
    });

    it('compact layout + minimap refreshes after depth-limited children finish expanding', async function () {
      await mountCompactChart({ visibleLevel: 2, navigation: true });
      await expandCompactManager();
      await page.waitForFunction(function () {
        return Array.from(window.compatCompactChart.chart.querySelectorAll('.node')).every(function (node) {
          return node.getAnimations().length === 0;
        });
      });
      const result = await page.evaluate(async function () {
        const chart = window.compatCompactChart;
        await new Promise(function (resolve) { requestAnimationFrame(function () { requestAnimationFrame(resolve); }); });
        return {
          visible: Array.from(chart.chart.querySelectorAll('.node')).filter(function (node) {
            return node.getClientRects().length > 0 && getComputedStyle(node).opacity !== '0';
          }).length,
          preview: document.querySelectorAll('.orgchart-minimap-node').length
        };
      });
      chai.expect(result.preview).to.equal(result.visible);
    });
  });

  it('pan + zoom preserves fractional translations during the next drag', async function () {
    const result = await page.evaluate(function () {
      const chart = new OrgChart(document.getElementById('chart-container'), {
        data: { id: 'root', name: 'Root', children: [{ id: 'child', name: 'Child' }] },
        pan: true, zoom: true
      });
      chart.setChartScale(chart.chart, 1.2, { x: 50.25, y: 40.5 });
      const before = chart.chart.getBoundingClientRect();
      chart.chart.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, clientX: 100, clientY: 100 }));
      chart.chart.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: 130, clientY: 110 }));
      document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
      const after = chart.chart.getBoundingClientRect();
      return { deltaX: after.left - before.left, deltaY: after.top - before.top };
    });
    chai.expect(result.deltaX).to.be.closeTo(30, 0.0001);
    chai.expect(result.deltaY).to.be.closeTo(10, 0.0001);
  });

  it('zoom + draggable tolerates pinch gestures losing a finger and resets pinch state', async function () {
    const result = await page.evaluate(function () {
      const chart = new OrgChart(document.getElementById('chart-container'), {
        data: { id: 'root', name: 'Root', children: [{ id: 'child', name: 'Child' }] },
        zoom: true, pan: true, draggable: true, minimap: true
      });
      const touches = [{ clientX: 10, clientY: 10 }, { clientX: 110, clientY: 10 }];
      chart.zoomStartHandler({ orgChart: chart, touches: touches });
      chart.zoomingHandler({ orgChart: chart, touches: [touches[0]] });
      chart.zoomEndHandler({ orgChart: chart });
      chart.zoomStartHandler({ orgChart: chart, touches: touches });
      chart.zoomingHandler({ orgChart: chart, touches: [{ clientX: 10, clientY: 10 }, { clientX: 130, clientY: 10 }] });
      chart.zoomEndHandler({ orgChart: chart });
      const afterPinch = chart.chart.style.transform;
      chart.zoomStartHandler({ orgChart: chart, touches: touches });
      chart.zoomEndHandler({ orgChart: chart });
      return { afterPinch: afterPinch, afterNoMove: chart.chart.style.transform };
    });
    chai.expect(result.afterPinch).to.not.equal('');
    chai.expect(result.afterNoMove).to.equal(result.afterPinch);
  });

  ['id', 'key'].forEach(function (nodeId) {
    it('nodeId=' + nodeId + ' + draggable reparents hybrid data using the configured identifier', async function () {
      const result = await page.evaluate(async function (identifierField) {
        const chart = new OrgChart(document.getElementById('chart-container'), {
          data: {
            [identifierField]: 'root', name: 'Root', hybrid: true,
            children: [
              { [identifierField]: 'source', name: 'Source' },
              { [identifierField]: 'target', name: 'Target' }
            ]
          },
          nodeId: identifierField,
          draggable: true
        });
        const sourceNode = chart.chart.querySelector('#source');
        const targetNode = chart.chart.querySelector('#target');
        chart.filterAllowedDropNodes(sourceNode);
        try {
          await chart.dropHandler({ dropZone: targetNode });
          const movedNode = chart.chart.querySelector('#source');
          return { error: null, parent: chart.getParent(movedNode).id };
        } catch (error) {
          return { error: error.message, parent: chart.getParent(sourceNode).id };
        }
      }, nodeId);

      chai.expect(result.error, JSON.stringify(result)).to.equal(null);
      chai.expect(result.parent).to.equal('target');
    });
  });

  [1280, 390].forEach(function (viewportWidth) {
    it('pan + zoom + minimap handles one wheel event once at viewport ' + viewportWidth, async function () {
      await page.setViewport({ width: viewportWidth, height: 844 });
      const result = await page.evaluate(function () {
        const container = document.getElementById('chart-container');
        const chart = new OrgChart(container, {
          data: { id: 'root', name: 'Root', children: [{ id: 'child', name: 'Child' }] },
          pan: true, zoom: true, minimap: true
        });
        const minimap = container.querySelector('.orgchart-minimap');
        const minimapRect = minimap.getBoundingClientRect();
        minimap.dispatchEvent(new WheelEvent('wheel', {
          bubbles: true, cancelable: true, deltaY: -100,
          clientX: minimapRect.left + 10, clientY: minimapRect.top + 10
        }));
        return new DOMMatrix(getComputedStyle(chart.chart).transform).m11;
      });

      chai.expect(result).to.be.closeTo(1.2, 0.000001);
    });

    [1, 2].forEach(function (visibleLevel) {
      it('visibleLevel=' + visibleLevel + ' + minimap matches visible nodes at viewport ' + viewportWidth, async function () {
        await page.setViewport({ width: viewportWidth, height: 844 });
        const result = await page.evaluate(function (level) {
          const container = document.getElementById('chart-container');
          const chart = new OrgChart(container, {
            data: {
              id: 'root', name: 'Root', children: [
                { id: 'first', name: 'First' },
                { id: 'middle', name: 'Middle', children: [{ id: 'grandchild-one', name: 'One' }, { id: 'grandchild-two', name: 'Two' }] },
                { id: 'last', name: 'Last' }
              ]
            },
            visibleLevel: level, minimap: true
          });
          const visibleNodes = Array.from(chart.chart.querySelectorAll('.node')).filter(function (nodeElement) {
            return nodeElement.getClientRects().length > 0 && getComputedStyle(nodeElement).opacity !== '0';
          });
          return { visible: visibleNodes.length, minimap: container.querySelectorAll('.orgchart-minimap-node').length };
        }, visibleLevel);

        chai.expect(result.minimap, JSON.stringify(result)).to.equal(result.visible);
      });
    });
  });

  it('toggleSiblingsResp + minimap removes collapsed siblings from the preview', async function () {
    const result = await page.evaluate(async function () {
      const container = document.getElementById('chart-container');
      const chart = new OrgChart(container, {
        data: {
          id: 'root', name: 'Root', children: [
            { id: 'first', name: 'First' }, { id: 'middle', name: 'Middle' }, { id: 'last', name: 'Last' }
          ]
        },
        toggleSiblingsResp: true, minimap: true
      });
      chart.chart.querySelector('#middle').dispatchEvent(new MouseEvent('mouseenter'));
      chart.chart.querySelector('#middle .leftEdge').dispatchEvent(new MouseEvent('click', { bubbles: true }));
      chart.chart.querySelector('#first').dispatchEvent(new Event('transitionend', { bubbles: true }));
      await new Promise(function (resolve) { requestAnimationFrame(function () { requestAnimationFrame(resolve); }); });
      return {
        visible: Array.from(chart.chart.querySelectorAll('.node')).filter(function (nodeElement) { return nodeElement.getClientRects().length > 0; }).length,
        minimap: container.querySelectorAll('.orgchart-minimap-node').length
      };
    });

    chai.expect(result.minimap, JSON.stringify(result)).to.equal(result.visible);
  });

  it('pan + minimap keeps the viewport synchronized on the first movement', async function () {
    const result = await page.evaluate(async function () {
      const container = document.getElementById('chart-container');
      const chart = new OrgChart(container, {
        data: {
          id: 'root', name: 'Root',
          children: Array.from({ length: 10 }, function (unused, index) { return { id: 'child-' + index, name: 'Child ' + index }; })
        },
        pan: true, minimap: true
      });
      const viewport = container.querySelector('.orgchart-minimap-viewport');
      chart.chart.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, clientX: 100, clientY: 100 }));
      chart.chart.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: 70, clientY: 80 }));
      await new Promise(requestAnimationFrame);
      const after = viewport.style.transform;
      chart.updateMinimap();
      return { after: after, expected: viewport.style.transform, chartTransform: chart.chart.style.transform };
    });

    chai.expect(result.after, JSON.stringify(result)).to.equal(result.expected);
  });

  it('pan=false + minimap synchronizes the viewport after native scrolling', async function () {
    const result = await page.evaluate(async function () {
      const container = document.getElementById('chart-container');
      const chart = new OrgChart(container, {
        data: {
          id: 'root', name: 'Root',
          children: Array.from({ length: 10 }, function (unused, index) { return { id: 'child-' + index, name: 'Child ' + index }; })
        },
        pan: false, minimap: true
      });
      container.scrollLeft = 100;
      container.dispatchEvent(new Event('scroll'));
      await new Promise(requestAnimationFrame);
      const viewport = container.querySelector('.orgchart-minimap-viewport');
      const after = viewport.style.transform;
      chart.updateMinimap();
      return { scrollLeft: container.scrollLeft, after: after, expected: viewport.style.transform };
    });

    chai.expect(result.scrollLeft).to.equal(100);
    chai.expect(result.after, JSON.stringify(result)).to.equal(result.expected);
  });

  describe('actual PNG and PDF export pixels', function () {
    const configurations = ['json', 'ul', 'family'].flatMap(function (sourceType) {
      return directions.map(function (direction) { return { sourceType: sourceType, direction: direction }; });
    });
    configurations.forEach(function (settings) {
      const direction = settings.direction;
      [1, 2, 3].forEach(function (exportScale) {
        ['png', 'pdf'].forEach(function (extension) {
          it(settings.sourceType + ' / direction=' + direction + ' + exportScale=' + exportScale + ' + exportFileextension=' + extension + (exportScale === 3 ? ' + all options' : '') + ' exports every node', async function () {
            await page.addScriptTag({ path: path.join(repositoryRoot, 'node_modules/html2canvas/dist/html2canvas.min.js') });
            if (extension === 'pdf') {
              await page.addScriptTag({ path: path.join(repositoryRoot, 'node_modules/jspdf/dist/jspdf.umd.min.js') });
            }
            const result = await page.evaluate(async function (configuration) {
              const container = document.getElementById('chart-container');
              const root = {
                  id: 'root', key: 'key-root', name: 'Root', label: 'Root label', color: configuration.colors[0],
                  children: configuration.colors.slice(1).map(function (color, index) {
                    return { id: 'child-' + index, key: 'key-child-' + index, name: 'Child ' + index, label: 'Label ' + index, color: color };
                  })
              };
              let datasource = root;
              if (configuration.sourceType === 'family') {
                const partner = root.children.shift();
                const grandchild = root.children.pop();
                root.children[2].children = [[grandchild]];
                root.children = [[root.children[0], root.children[1]], [root.children[2]]];
                datasource = [[root, partner]];
              } else if (configuration.sourceType === 'ul') {
                const buildList = function (data) {
                  const list = document.createElement('ul');
                  const item = document.createElement('li');
                  Object.keys(data).filter(function (key) { return key !== 'children'; }).forEach(function (key) {
                    item.dataset[key] = Array.isArray(data[key]) ? JSON.stringify(data[key]) : data[key];
                  });
                  item.appendChild(document.createTextNode(data.name));
                  if (data.children) {
                    const children = document.createElement('ul');
                    data.children.forEach(function (child) { children.appendChild(buildList(child).firstElementChild); });
                    item.appendChild(children);
                  }
                  list.appendChild(item);
                  return list;
                };
                datasource = buildList(root);
              }
              const chart = new OrgChart(container, {
                data: datasource,
                compact: configuration.allOptions && configuration.sourceType === 'family',
                icons: Object.assign({}, new OrgChart().defaultOptions.icons, configuration.allOptions ? { parentNode: 'oci-plus-square', expandToUp: 'oci-chevron-down', collapseToDown: 'oci-chevron-up' } : {}),
                nodeTitle: configuration.allOptions ? 'label' : 'name',
                nodeId: configuration.allOptions ? 'key' : 'id',
                toggleSiblingsResp: configuration.allOptions,
                visibleLevel: configuration.allOptions ? 2 : 999,
                chartClass: configuration.allOptions ? 'compat-chart secondary-chart' : '',
                exportButton: configuration.allOptions,
                exportButtonName: 'Save Chart',
                draggable: configuration.allOptions,
                pan: configuration.allOptions,
                zoom: configuration.allOptions,
                minimap: configuration.allOptions,
                zoominLimit: configuration.allOptions ? 2.5 : 7,
                zoomoutLimit: configuration.allOptions ? 0.6 : 0.5,
                direction: configuration.direction,
                exportScale: configuration.exportScale,
                exportFileextension: configuration.extension,
                exportFilename: 'compatibility-export',
                createNode: function (nodeElement, data) {
                  const color = typeof data.color === 'string' ? JSON.parse(data.color) : data.color;
                  nodeElement.querySelector('.title').style.backgroundColor = 'rgb(' + color.join(',') + ')';
                }
              });
              if (configuration.sourceType === 'family') {
                Array.from(chart.chart.querySelectorAll('.node')).forEach(function (node) {
                  if (node.classList.contains('compact')) {
                    chart.backToLooseHandler({ compactNode: node });
                  }
                });
                await Promise.all(Array.from(chart.chart.querySelectorAll('.node')).flatMap(function (node) {
                  return node.getAnimations().map(function (animation) { return animation.finished; });
                }));
              }
              const isHorizontal = configuration.direction === 'l2r' || configuration.direction === 'r2l';
              const expectedWidth = (isHorizontal ? chart.chart.clientHeight : chart.chart.clientWidth) * configuration.exportScale;
              const expectedHeight = (isHorizontal ? chart.chart.clientWidth : chart.chart.clientHeight) * configuration.exportScale;
              if (configuration.allOptions) {
                chart.chart.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, clientX: 100, clientY: 100 }));
                chart.chart.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: 70, clientY: 80 }));
                document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
                const containerRect = container.getBoundingClientRect();
                container.dispatchEvent(new WheelEvent('wheel', {
                  bubbles: true, cancelable: true, deltaY: -100,
                  clientX: containerRect.left + 100, clientY: containerRect.top + 100
                }));
              }
              let pdf = null;
              if (configuration.extension === 'pdf') {
                window.jsPDF = function (options) {
                  const pdfDocument = new window.jspdf.jsPDF(options);
                  pdfDocument.save = function (filename) {
                    const bytes = new Uint8Array(pdfDocument.output('arraybuffer'));
                    pdf = {
                      filename: filename, length: bytes.length,
                      header: new TextDecoder().decode(bytes.slice(0, 5)),
                      width: pdfDocument.internal.pageSize.getWidth(), height: pdfDocument.internal.pageSize.getHeight()
                    };
                  };
                  return pdfDocument;
                };
              }
              const capture = await new Promise(function (resolve, reject) {
                const originalHtml2canvas = window.html2canvas;
                window.html2canvas = function (element, options) {
                  return originalHtml2canvas(element, options).catch(function (error) { reject(error); throw error; });
                };
                const originalExportPDF = chart.exportPDF;
                chart.exportPNG = function (canvas, filename) { resolve({ canvas: canvas, filename: filename + '.png' }); };
                chart.exportPDF = function (canvas, filename, scale) {
                  try {
                    originalExportPDF.call(chart, canvas, filename, scale);
                    resolve({ canvas: canvas, filename: pdf.filename });
                  } catch (error) {
                    reject(error);
                  }
                };
                if (configuration.allOptions) {
                  container.nextElementSibling.click();
                } else {
                  chart.export();
                }
              });
              await chart.exportState.promise;
              const pixelCounts = configuration.colors.map(function () { return 0; });
              const colorIndexes = new Map(configuration.colors.map(function (color, index) {
                return [color[0] * 65536 + color[1] * 256 + color[2], index];
              }));
              const pixels = capture.canvas.getContext('2d').getImageData(0, 0, capture.canvas.width, capture.canvas.height).data;
              for (let offset = 0; offset < pixels.length; offset += 4) {
                const index = colorIndexes.get(pixels[offset] * 65536 + pixels[offset + 1] * 256 + pixels[offset + 2]);
                if (index !== undefined) {
                  pixelCounts[index] += 1;
                }
              }
              return {
                width: capture.canvas.width, height: capture.canvas.height,
                expectedWidth: expectedWidth, expectedHeight: expectedHeight,
                filename: capture.filename, pixelCounts: pixelCounts, pdf: pdf,
                maskHidden: container.querySelector('.mask').classList.contains('hidden'),
                exporting: container.classList.contains('canvasContainer')
              };
            }, { sourceType: settings.sourceType, direction: direction, exportScale: exportScale, extension: extension, colors: markerColors, allOptions: exportScale === 3 });

            chai.expect(result.width).to.be.closeTo(result.expectedWidth, 1);
            chai.expect(result.height).to.be.closeTo(result.expectedHeight, 1);
            chai.expect(result.filename).to.equal('compatibility-export.' + extension);
            chai.expect(result.maskHidden).to.equal(true);
            chai.expect(result.exporting).to.equal(false);
            result.pixelCounts.forEach(function (pixelCount, index) {
              chai.expect(pixelCount, 'node ' + index + ': ' + JSON.stringify(result)).to.be.greaterThan(50 * exportScale * exportScale);
            });
            if (extension === 'pdf') {
              chai.expect(result.pdf.header).to.equal('%PDF-');
              chai.expect(result.pdf.length).to.be.greaterThan(500);
              chai.expect(result.pdf.width).to.be.closeTo(result.width / exportScale, 1);
              chai.expect(result.pdf.height).to.be.closeTo(result.height / exportScale, 1);
            }
          });
        });
      });
    });
  });

  directions.forEach(function (direction) {
    it('direction=' + direction + ' + pan preserves orientation and follows the pointer', async function () {
      const result = await page.evaluate(function (selectedDirection) {
        const chart = new OrgChart(document.getElementById('chart-container'), {
          data: { id: 'root', name: 'Root', children: [{ id: 'child', name: 'Child' }] },
          direction: selectedDirection, pan: true
        });
        const beforeMatrix = new DOMMatrix(getComputedStyle(chart.chart).transform);
        const beforeRect = chart.chart.getBoundingClientRect();
        chart.chart.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, clientX: 100, clientY: 100 }));
        chart.chart.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: 130, clientY: 110 }));
        document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
        const afterMatrix = new DOMMatrix(getComputedStyle(chart.chart).transform);
        const afterRect = chart.chart.getBoundingClientRect();
        return {
          before: [beforeMatrix.m11, beforeMatrix.m12, beforeMatrix.m21, beforeMatrix.m22],
          after: [afterMatrix.m11, afterMatrix.m12, afterMatrix.m21, afterMatrix.m22],
          deltaX: afterRect.left - beforeRect.left, deltaY: afterRect.top - beforeRect.top
        };
      }, direction);

      chai.expect(result.after).to.deep.equal(result.before);
      chai.expect(result.deltaX).to.be.closeTo(30, 0.001);
      chai.expect(result.deltaY).to.be.closeTo(10, 0.001);
    });

    [false, true].forEach(function (zoom) {
      it('direction=' + direction + ' + draggable + zoom=' + zoom + ' creates a visible ghost and reparents the node', async function () {
        const result = await page.evaluate(async function (configuration) {
          const container = document.getElementById('chart-container');
          const chart = new OrgChart(container, {
            data: { id: 'root', name: 'Root', children: [{ id: 'source', name: 'Source' }, { id: 'target', name: 'Target' }] },
            direction: configuration.direction, draggable: true, zoom: configuration.zoom
          });
          if (configuration.zoom) {
            const containerRect = container.getBoundingClientRect();
            container.dispatchEvent(new WheelEvent('wheel', {
              bubbles: true, cancelable: true, deltaY: -100,
              clientX: containerRect.left + 100, clientY: containerRect.top + 100
            }));
          }
          const sourceNode = chart.chart.querySelector('#source');
          sourceNode.dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer: new DataTransfer() }));
          const ghost = chart.chart.querySelector('.ghost-node rect');
          const ghostWidth = ghost ? Number(ghost.getAttribute('width')) : null;
          const ghostHeight = ghost ? Number(ghost.getAttribute('height')) : null;
          await chart.dropHandler({ dropZone: chart.chart.querySelector('#target') });
          chart.dragendHandler();
          return { ghostWidth: ghostWidth, ghostHeight: ghostHeight, parent: chart.getParent(sourceNode).id };
        }, { direction: direction, zoom: zoom });

        chai.expect(result.parent).to.equal('target');
        if (direction !== 't2b' || zoom) {
          chai.expect(result.ghostWidth, JSON.stringify(result)).to.be.greaterThan(0);
          chai.expect(result.ghostHeight, JSON.stringify(result)).to.be.greaterThan(0);
        }
      });
    });

    it('direction=' + direction + ' + zoom preserves rotation and reflection', async function () {
      const result = await page.evaluate(function (selectedDirection) {
        const container = document.getElementById('chart-container');
        const chart = new OrgChart(container, {
          data: {
            id: 'root', name: 'Root',
            children: [{ id: 'first', name: 'First' }, { id: 'last', name: 'Last' }]
          },
          direction: selectedDirection,
          zoom: true
        });
        const orientation = function () {
          const matrix = new DOMMatrix(getComputedStyle(chart.chart).transform);
          const scale = Math.hypot(matrix.m11, matrix.m12);
          return [matrix.m11, matrix.m12, matrix.m21, matrix.m22].map(function (value) {
            return Math.round(value / scale * 1000000) / 1000000;
          });
        };
        const before = orientation();
        const containerRect = container.getBoundingClientRect();
        container.dispatchEvent(new WheelEvent('wheel', {
          bubbles: true, cancelable: true, deltaY: -100,
          clientX: containerRect.left + 100, clientY: containerRect.top + 100
        }));
        return { before: before, after: orientation(), transform: chart.chart.style.transform };
      }, direction);

      chai.expect(result.after, JSON.stringify(result)).to.deep.equal(result.before);
    });

    it('direction=' + direction + ' + minimap preserves rotation during viewport drag', async function () {
      const result = await page.evaluate(function (selectedDirection) {
        const container = document.getElementById('chart-container');
        const chart = new OrgChart(container, {
          data: {
            id: 'root', name: 'Root',
            children: [{ id: 'first', name: 'First' }, { id: 'last', name: 'Last' }]
          },
          direction: selectedDirection,
          minimap: true
        });
        const orientation = function () {
          const matrix = new DOMMatrix(getComputedStyle(chart.chart).transform);
          const scale = Math.hypot(matrix.m11, matrix.m12);
          return [matrix.m11, matrix.m12, matrix.m21, matrix.m22].map(function (value) {
            return Math.round(value / scale * 1000000) / 1000000;
          });
        };
        const before = orientation();
        const viewport = container.querySelector('.orgchart-minimap-viewport');
        const viewportRect = viewport.getBoundingClientRect();
        viewport.dispatchEvent(new MouseEvent('mousedown', {
          bubbles: true, cancelable: true,
          clientX: viewportRect.left + 5, clientY: viewportRect.top + 5
        }));
        document.dispatchEvent(new MouseEvent('mousemove', {
          bubbles: true, clientX: viewportRect.left + 25, clientY: viewportRect.top + 15
        }));
        document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
        return { before: before, after: orientation(), transform: chart.chart.style.transform };
      }, direction);

      chai.expect(result.after, JSON.stringify(result)).to.deep.equal(result.before);
    });
  });
});