const gulp = require('gulp');
const { spawn, execFileSync } = require('node:child_process');
const { once } = require('node:events');
const fs = require('node:fs');
const browserSync = require('browser-sync').create();
const sass = require('sass');
const deletePaths = (patterns) => import('del').then(({ deleteAsync }) => deleteAsync(patterns));
const runMocha = (files) => new Promise(function (resolve, reject) {
  const mochaProcess = spawn(process.execPath, [
    require.resolve('mocha/bin/mocha.js'),
    '--reporter', 'spec'
  ].concat(files), { stdio: 'inherit' });

  mochaProcess.once('error', reject);
  mochaProcess.once('exit', function (exitCode) {
    if (exitCode === 0) {
      resolve();
    } else {
      reject(new Error('Tests failed with exit code ' + exitCode));
    }
  });
});
const paths = {
  src: 'src',
  srcTS: 'src/**/*.{ts,mts,mjs}',
  srcHTML: 'src/**/*.html',
  srcSCSS: 'src/scss/**/*.scss',
  compiledCSS: 'dist/css/orgchart.css',
  compiledJS: 'dist/js/orgchart.js',
  demo: 'demo',
  demoFiles: 'demo/**/*',
  demoHTML: 'demo/**/*.html',
  demoCSSFolder: 'demo/css',
  demoCSS: 'demo/**/*.css',
  demoJSFolder: 'demo/js',
  demoJS: 'demo/**/*.js',
  dist: 'dist',
  distIndex: 'dist/index.html',
  distCSS: 'dist/**/*.css',
  distCSSFolder: 'dist/css',
  distJS: 'dist/**/*.js',
  distJSFolder: 'dist/js'
};

const tsc = (project) => execFileSync(process.execPath, [require.resolve('typescript/bin/tsc'), '-p', project], { stdio: 'inherit' });

function writeDemoStyles() {
  const chart = sass.compile('src/scss/orgchart.scss', { charset: false }).css + '\n';
  const demo = sass.compile('src/scss/style.scss', { charset: false }).css + '\n';
  fs.mkdirSync(paths.demoCSSFolder, { recursive: true });
  fs.writeFileSync(paths.demoCSSFolder + '/orgchart.css', chart);
  fs.writeFileSync(paths.demoCSSFolder + '/style.css', demo);
  return chart;
}

function compileStyles(done) {
  const chart = writeDemoStyles();
  fs.mkdirSync(paths.distCSSFolder, { recursive: true });
  fs.writeFileSync(paths.compiledCSS, chart);
  done();
}

async function bundle(outfile, { esm = false, light = false, minify = false, dev = false } = {}) {
  const classic = '(function (module, __orgchartCommonJS) {';
  const publish = `})(typeof module === 'object' && module.exports ? module : {
    set exports(value) { window.OrgChart = value; }
  }, typeof module === 'object' && !!module.exports);`;
  await require('esbuild').build({
    entryPoints: [esm ? 'src/browser.mjs' : 'src/orgchart.ts'], outfile, bundle: true, target: 'es2020', minify,
    format: esm ? 'esm' : 'cjs', external: ['leafer-ui', '@leafer-in/viewport', 'html2canvas', 'jspdf'],
    sourcemap: dev ? 'inline' : 'linked',
    define: { ...(esm && { __orgchartCommonJS: 'false' }), ...((!esm || light) && { __orgchartLeafer: 'undefined' }) },
    banner: { js: !esm ? classic : light ? '' : "import * as __orgchartLeafer from 'leafer-ui'; import '@leafer-in/viewport';" },
    footer: { js: esm ? '' : publish }
  });
}

gulp.task('compile', async function () {
  tsc('tsconfig.json');
  await Promise.all([bundle(paths.compiledJS), bundle('dist/js/orgchart.mjs', { esm: true }),
    bundle('dist/js/light.mjs', { esm: true, light: true }),
    bundle('dist/js/orgchart.min.js', { minify: true })]);
  fs.writeFileSync('dist/js/orgchart.node.mjs', "export { default } from './orgchart.min.js';\n");
  fs.mkdirSync('dist/js/core', { recursive: true });
  fs.copyFileSync('.build/core/ReservedFields.d.ts', 'dist/js/core/ReservedFields.d.ts');
  fs.copyFileSync('src/light.d.mts', 'dist/js/light.d.mts');
  fs.writeFileSync('dist/js/orgchart.d.ts', fs.readFileSync('.build/orgchart.d.ts', 'utf8') + '\nexport as namespace OrgChart;\n');
});

gulp.task('type-tests', gulp.series('compile', function (done) {
  const consumer = '.build/type-consumer';
  const pkg = consumer + '/node_modules/orgchart';
  fs.cpSync('test/types', consumer, { recursive: true });
  fs.mkdirSync(pkg, { recursive: true });
  fs.copyFileSync('package.json', pkg + '/package.json');
  fs.cpSync(paths.distJSFolder, pkg + '/dist/js', { recursive: true });
  tsc(consumer);
  done();
}));

gulp.task('unit-tests', gulp.series('compile', function () {
  return runMocha(['test/unit/*.js']);
}));

gulp.task('integration-tests', gulp.series('unit-tests', function () {
  return runMocha(['test/integration/*.js']);
}));

const demoDependencies = [
  'node_modules/prismjs/prism.js',
  'node_modules/leafer-ui/dist/web.min.js',
  'node_modules/@leafer-in/viewport/dist/viewport.min.js',
  'node_modules/html2canvas/dist/html2canvas.min.js',
  'node_modules/jspdf/dist/jspdf.umd.min.js'
];
function copyDemoScripts() {
  return gulp.src([paths.compiledJS, paths.compiledJS + '.map', ...demoDependencies]).pipe(gulp.dest(paths.demoJSFolder));
}

gulp.task('compatibility-tests', gulp.series('type-tests', compileStyles, minifyStyles, copyDemoScripts, function () {
  return runMocha(['test/compatibility/*.tests.js']);
}));

gulp.task('addAssets', gulp.series('integration-tests', compileStyles, copyDemoScripts));

gulp.task('visual-regression', function () {
  const jest = require('gulp-jest').default;
  return gulp.src('test').pipe(jest({
    "testMatch": ['**/test/visual-regression/**/test.js']
  }));
});

gulp.task('e2e-tests', gulp.series('addAssets', function () {
  return require('cypress').run({
    spec: 'test/cypress/e2e/**/*.cy.js',
    browser: process.env.CYPRESS_BROWSER || 'chrome',
    config: { trashAssetsBeforeRuns: false }
  }).then(function (results) {
    if (results.status === 'failed' || results.totalFailed > 0) {
      throw new Error(results.message || 'E2E tests failed: ' + results.totalFailed);
    }
  });
}));

gulp.task('collapse-e2e-tests', gulp.series('addAssets', function () {
  return require('cypress').run({
    spec: 'test/cypress/e2e/demo-collapse.cy.js',
    browser: process.env.CYPRESS_BROWSER || 'chrome',
    reporter: 'dot',
    config: { trashAssetsBeforeRuns: false }
  }).then(function (results) {
    if (results.status === 'failed' || results.totalFailed > 0) {
      throw new Error(results.message || 'Collapse e2e tests failed: ' + results.totalFailed);
    }
  });
}));

gulp.task('family-tree-e2e-tests', gulp.series('addAssets', function () {
  return require('cypress').run({
    spec: 'test/cypress/e2e/family-tree.cy.js',
    reporter: 'dot',
    config: { trashAssetsBeforeRuns: false }
  }).then(function (results) {
    if (results.status === 'failed' || results.totalFailed > 0) {
      throw new Error(results.message || 'Family tree e2e tests failed: ' + results.totalFailed);
    }
  });
}));

gulp.task('test', gulp.series('compatibility-tests', 'e2e-tests'));

gulp.task('eslint', async function () {
  const { ESLint } = require('eslint');
  const eslint = new ESLint({ overrideConfigFile: true, overrideConfig: { languageOptions: { sourceType: 'script' } } });
  const results = await eslint.lintFiles(paths.compiledJS);
  const report = (await eslint.loadFormatter('stylish')).format(results);
  if (report) process.stdout.write(report);
  if (results.some(result => result.errorCount)) throw new Error('JavaScript lint failed');
});

gulp.task('minifyJS', function () {
  return bundle('dist/js/orgchart.min.js', { minify: true });
});

gulp.task('js', gulp.series('test', 'eslint'));

gulp.task('cleanupCSS', function() {
  return deletePaths([paths.compiledCSS, paths.distCSSFolder + '/orgchart.min.css']);
});

gulp.task('csslint', gulp.series(compileStyles, async function lintStyles() {
  const { default: stylelint } = await import('stylelint');
  const result = await stylelint.lint({
    files: [paths.compiledCSS, paths.demoCSSFolder + '/style.css'],
    formatter: 'string',
    config: {
      rules: {
        'at-rule-no-unknown': true,
        'block-no-empty': true,
        'color-no-invalid-hex': true,
        'property-no-unknown': true,
        'selector-pseudo-class-no-unknown': true,
        'selector-pseudo-element-no-unknown': true,
        'unit-no-unknown': true
      }
    }
  });
  if (result.report) {
    process.stdout.write(result.report);
  }
  if (result.errored) {
    throw new Error('CSS lint failed');
  }
}));

function minifyStyles() {
  const cleanCSS = require('gulp-clean-css');
  const rename = require('gulp-rename');
  return gulp.src(paths.compiledCSS)
    .pipe(cleanCSS())
    .pipe(rename('orgchart.min.css'))
    .pipe(gulp.dest(paths.distCSSFolder));
}

gulp.task('css', gulp.series('csslint', minifyStyles));

gulp.task('build', gulp.series('js', 'css'));

gulp.task('reload', function (done) {
  browserSync.reload();
  done();
});

async function devScript() {
  await bundle(paths.demoJSFolder + '/orgchart.js', { dev: true });
}

async function devStyles() {
  writeDemoStyles();
}

function devDependencies() {
  return gulp.src(demoDependencies).pipe(gulp.dest(paths.demoJSFolder));
}

const docsSources = ['docs/README.md', 'docs/README.zh-cn.md', 'docs/README.zh-tw.md', 'scripts/build-docs.mjs'];
const docsOutputs = ['demo/docs/index.html', 'demo/docs/zh-cn/index.html', 'demo/docs/zh-tw/index.html'];

function devDocs() {
  return spawn(process.execPath, ['scripts/build-docs.mjs'], { stdio: 'inherit' });
}

function prepareDocs() {
  const latest = Math.max(...docsSources.map(file => fs.statSync(file).mtimeMs));
  if (docsOutputs.some(file => !fs.existsSync(file) || fs.statSync(file).mtimeMs < latest)) return devDocs();
  // Windows preserves the source timestamp when copying the cover.
  if (!fs.existsSync('demo/docs/cover.png') || fs.statSync('demo/docs/cover.png').mtimeMs < fs.statSync('cover.png').mtimeMs) {
    return fs.promises.copyFile('cover.png', 'demo/docs/cover.png');
  }
  return Promise.resolve();
}

gulp.task('serve', gulp.series(gulp.parallel(prepareDocs, devDependencies, devScript, devStyles), function serve() {
  browserSync.init({
    server: { baseDir: paths.demo },
    reloadDebounce: 80,
    open: process.env.BROWSER !== 'none'
  });
  function watch(files, task) {
    gulp.watch(files, { delay: 80 }, task).on('error', error => {
      console.error(error.message);
      browserSync.notify('Build failed. Check the terminal and save again.');
    });
  }
  watch(paths.srcTS, devScript);
  watch(paths.srcSCSS, devStyles);
  const inputs = [...docsSources, 'cover.png'];
  const snapshot = () => inputs.map(file => fs.readFileSync(file));
  let built = snapshot();
  watch(inputs, async function updateDocs() {
    const current = snapshot();
    if (current.every((content, i) => content.equals(built[i]))) return;
    const [code] = await once(devDocs(), 'close');
    if (code !== 0) throw new Error(`Documentation build exited with code ${code}`);
    built = current;
    browserSync.reload();
  });
  // Reload once per successful build, not once per generated locale and cover.
  watch([paths.demoFiles, ...docsOutputs.map(file => `!${file}`), '!demo/docs/cover.png'], gulp.series('reload'));
}));