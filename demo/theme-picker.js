(() => {
  const header = document.querySelector('.demo-notes, .page-header');
  const label = document.createElement('label');
  label.className = 'demo-theme-picker';
  label.textContent = 'Theme';
  const select = label.appendChild(document.createElement('select'));
  select.add(new Option('green', 'green', true, true));
  select.add(new Option('red', 'red'));
  select.add(new Option('blue', 'blue'));
  const heading = header.querySelector('h1');
  const row = document.createElement('div');
  row.className = 'demo-heading-row';
  heading.before(row);
  row.append(heading, label);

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
