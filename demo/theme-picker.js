(() => {
  const header = document.querySelector('.demo-notes, .page-header');
  const label = document.createElement('label');
  label.className = 'demo-theme-picker';
  label.textContent = 'Theme:';
  const select = label.appendChild(document.createElement('select'));
  select.add(new Option('green', 'green', true, true));
  select.add(new Option('red', 'red'));
  select.add(new Option('blue', 'blue'));
  const heading = header.querySelector('h1');
  const row = document.createElement('div');
  row.className = 'demo-heading-row';
  heading.before(row);
  row.append(heading, label);

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = src;
      script.onload = resolve;
      script.onerror = () => {
        script.remove();
        reject(new Error(`Could not load ${src}`));
      };
      document.head.append(script);
    });
  }

  function addRendererPicker() {
    if (!window.demoChart && !window.getDemoChart) return;
    document.removeEventListener('init.orgchart', addRendererPicker, true);
    const controls = document.createElement('div');
    controls.className = 'demo-display-controls';
    row.append(controls);
    const group = document.createElement('fieldset');
    group.className = 'demo-renderer-picker';
    group.setAttribute('aria-labelledby', 'demo-renderer-label');
    group.innerHTML = `
      <strong id="demo-renderer-label">Render:</strong>
      <label><input type="radio" name="demo-renderer" value="dom" checked> DOM</label>
      <label><input type="radio" name="demo-renderer" value="canvas"> Canvas</label>`;
    const status = document.createElement('span');
    status.setAttribute('role', 'status');
    controls.append(label, group, status);
    group.addEventListener('change', async event => {
      const renderer = event.target.value;
      group.disabled = true;
      status.textContent = '';
      try {
        if (renderer === 'canvas') {
          if (!window.LeaferUI) await loadScript('js/web.min.js');
          if (!window.LeaferIN?.viewport) await loadScript('js/viewport.min.js');
        }
        const chart = window.getDemoChart ? window.getDemoChart() : window.demoChart;
        chart.setOptions({ renderer, connectorStyle: { width: 1 } });
      } catch (error) {
        group.querySelector(`[value="${renderer === 'dom' ? 'canvas' : 'dom'}"]`).checked = true;
        status.textContent = `Could not switch renderer: ${error.message}`;
      } finally {
        group.disabled = false;
      }
    });
  }
  // Ajax demos can create their chart after the header is ready.
  if (window.demoChart || window.getDemoChart) addRendererPicker();
  else document.addEventListener('init.orgchart', addRendererPicker, true);

  select.addEventListener('change', () => {
    document.documentElement.dataset.ocTheme = select.value;
    // Exports serialize the SVG itself, so keep its presentation attributes in sync too.
    for (const lines of document.querySelectorAll('.orgchart .graph-lines')) {
      const stroke = getComputedStyle(lines).getPropertyValue('--oc-line-color').trim();
      lines.querySelectorAll('path').forEach(path => path.setAttribute('stroke', stroke));
    }
    document.dispatchEvent(new Event('demo-theme-change'));
  });
})();
