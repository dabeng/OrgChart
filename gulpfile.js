const gulp = require('gulp');
const { spawn, execFileSync } = require('node:child_process');
const fs = require('node:fs');
const browserSync = require('browser-sync').create();
const uglify = require('gulp-uglify');
const rename = require("gulp-rename");
const { ESLint } = require('eslint');
const sass = require('sass');
const cleanCSS = require('gulp-clean-css');
const cypress = require('cypress');
const jest = require('gulp-jest').default;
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
  srcFiles: 'src/**/*',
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

function compileStyles(done) {
  const chart = sass.compile('src/scss/orgchart.scss', { charset: false }).css + '\n';
  const demo = sass.compile('src/scss/style.scss', { charset: false }).css + '\n';
  fs.mkdirSync(paths.distCSSFolder, { recursive: true });
  fs.mkdirSync(paths.demoCSSFolder, { recursive: true });
  fs.writeFileSync(paths.compiledCSS, chart);
  fs.writeFileSync(paths.demoCSSFolder + '/orgchart.css', chart);
  fs.writeFileSync(paths.demoCSSFolder + '/style.css', demo);
  done();
}

gulp.task('compile', function (done) {
  tsc('tsconfig.json');
  fs.mkdirSync(paths.distJSFolder, { recursive: true });
  const compiled = fs.readFileSync('.build/orgchart.js', 'utf8');
  fs.writeFileSync(paths.compiledJS, '(function (module) {\n' + compiled +
    '\n})(typeof module === "object" && typeof module.exports === "object" ? module : { set exports(value) { window.OrgChart = value; } });\n');
  fs.writeFileSync('dist/js/orgchart.d.ts', fs.readFileSync('.build/orgchart.d.ts', 'utf8') + '\nexport as namespace OrgChart;\n');
  done();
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

function copyDemoScripts() {
  return gulp.src([
      paths.compiledJS,
      'node_modules/html2canvas/dist/html2canvas.min.js',
      'node_modules/jspdf/dist/jspdf.umd.min.js'
    ])
    .pipe(gulp.dest(paths.demoJSFolder));
}

gulp.task('compatibility-tests', gulp.series('type-tests', compileStyles, copyDemoScripts, function () {
  return runMocha(['test/compatibility/*.tests.js']);
}));

gulp.task('addAssets', gulp.series('integration-tests', compileStyles, copyDemoScripts));

gulp.task('visual-regression', function () {
  return gulp.src('test').pipe(jest({
    "testMatch": ['**/test/visual-regression/**/test.js']
  }));
});

gulp.task('e2e-tests', gulp.series('addAssets', function () {
  return cypress.run({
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
  return cypress.run({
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
  return cypress.run({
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
  const eslint = new ESLint({ overrideConfigFile: true, overrideConfig: { languageOptions: { sourceType: 'script' } } });
  const results = await eslint.lintFiles(paths.compiledJS);
  const report = (await eslint.loadFormatter('stylish')).format(results);
  if (report) process.stdout.write(report);
  if (results.some(result => result.errorCount)) throw new Error('JavaScript lint failed');
});

gulp.task('minifyJS', function () {
  return gulp.src(paths.compiledJS, { sourcemaps: true })
    .pipe(uglify())
    .pipe(rename('orgchart.min.js'))
    .pipe(gulp.dest(paths.distJSFolder, { sourcemaps: '.' }));
});

gulp.task('js', gulp.series('test', 'eslint', 'minifyJS'));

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

gulp.task('css', gulp.series('csslint', function () {
  return gulp.src(paths.compiledCSS)
    .pipe(cleanCSS())
    .pipe(rename('orgchart.min.css'))
    .pipe(gulp.dest(paths.distCSSFolder));
}));

gulp.task('build', gulp.series('js', 'css'));

gulp.task('reload', function (done) {
  browserSync.reload();
  done();
});

gulp.task('serve', gulp.series('build', function () {
  browserSync.init({
    server: {
      baseDir: paths.demo
    }
  });
  gulp.watch([paths.srcFiles, '!' + paths.srcSCSS], gulp.series('build'));
  gulp.watch(paths.srcSCSS, gulp.series('css'));
  gulp.watch(paths.demoFiles, gulp.series('reload'));
}));