import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { build } from 'esbuild';

const require = createRequire(import.meta.url);
mkdirSync('.build', { recursive: true });
const directory = mkdtempSync(resolve('.build', 'packed-'));
try {
  const [archive] = JSON.parse(execFileSync(process.execPath, [
    process.env.npm_execpath, 'pack', '--json', '--ignore-scripts', '--pack-destination', directory
  ], { encoding: 'utf8' }));
  const pkg = join(directory, 'node_modules', 'orgchart');
  mkdirSync(pkg, { recursive: true });
  execFileSync('tar', ['-xzf', join(directory, archive.filename), '-C', pkg, '--strip-components=1']);
  cpSync('test/types', directory, { recursive: true });
  writeFileSync(join(directory, 'verify.mjs'), `
    import assert from 'node:assert/strict';
    import { createRequire } from 'node:module';
    import Chart from 'orgchart';
    import Light, { loadCanvas } from 'orgchart/light';
    const require = createRequire(import.meta.url);
    assert.equal(typeof Chart, 'function');
    assert.equal(Chart, require('orgchart'));
    assert.equal(Chart, require('orgchart/dist/js/orgchart.min'));
    assert.equal(typeof require('orgchart/dist/js/orgchart'), 'function');
    assert.equal(typeof Light, 'function');
    assert.equal(typeof loadCanvas, 'function');
    require.resolve('orgchart/style.css');
  `);
  execFileSync(process.execPath, ['verify.mjs'], { cwd: directory, stdio: 'inherit' });
  execFileSync(process.execPath, [require.resolve('typescript/bin/tsc'), '-p', directory], { stdio: 'inherit' });
  for (const entry of ['orgchart', 'orgchart/light']) {
    const result = await build({
      absWorkingDir: directory, outdir: 'out', write: false, bundle: true, splitting: true,
      format: 'esm', platform: 'browser', metafile: true,
      stdin: { resolveDir: directory, contents: `import 'orgchart/style.css'; export * from '${entry}'; export {default} from '${entry}';` }
    });
    const outputs = result.metafile.outputs;
    const main = Object.keys(outputs).find(key => outputs[key].entryPoint === '<stdin>');
    assert.ok(main && outputs[main].cssBundle, `Missing browser bundle: ${entry}`);
    const visited = new Set();
    function visit(key) {
      if (visited.has(key)) return;
      visited.add(key);
      for (const dep of outputs[key].imports) if (dep.kind !== 'dynamic-import') visit(dep.path);
    }
    visit(main);
    const eager = [...visited].flatMap(key => Object.keys(outputs[key].inputs));
    assert.equal(eager.some(key => key.includes('node_modules/leafer-ui/')), entry === 'orgchart');
    assert.ok(!eager.some(key => /node_modules\/(jspdf|html2canvas)\//.test(key)));
  }
  console.log(`${archive.filename}: Node, browser, light, CSS, legacy paths and consumer types passed`);
} finally {
  rmSync(directory, { recursive: true, force: true });
}
