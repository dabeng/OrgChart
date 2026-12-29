(() => {
  const catalog = document.querySelector('#demo-list');
  const toggle = document.querySelector('#catalog-toggle');
  const sidebar = document.querySelector('#catalog');
  const narrowScreen = window.matchMedia('(max-width: 48rem)');
  const viewer = document.querySelector('#viewer');
  const title = document.querySelector('#demo-title');
  const standalone = document.querySelector('#open-demo');
  let preview = document.querySelector('#demo-preview');
  const tabList = document.querySelector('#source-tabs');
  const sourcePanels = document.querySelector('#source-panels');
  const root = new URL('./', location.href);
  const nonExampleScripts = new Set(['orgchart.js', 'theme-picker.js', 'browser-sync-client.js']);
  const links = [...catalog.querySelectorAll('li > a')];
  const demos = new Map(links.map(link => [link.getAttribute('href').split('#')[0].slice(0, -5), link]));
  let current;
  let sourceRequest;
  let files = new Map();

  async function loadSource(file, entry, signal) {
    if (entry.loading || !entry.block.hidden) return;
    entry.loading = true;
    entry.status.textContent = 'Loading source…';
    try {
      const response = await fetch(file, { signal });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const source = await response.text();
      if (signal.aborted) return;
      entry.code.textContent = source;
      if (window.Prism && entry.code.className) window.Prism.highlightElement(entry.code);
      entry.block.hidden = false;
      entry.status.textContent = '';
    } catch (error) {
      if (!signal.aborted) {
        entry.status.textContent = `Could not load the source: ${error.message}. Select the file tab to try again.`;
      }
    } finally {
      entry.loading = false;
    }
  }

  function selectFile(selected) {
    for (const [file, { tab, panel }] of files) {
      const active = file === selected;
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
      panel.hidden = !active;
    }
    loadSource(selected, files.get(selected), sourceRequest.signal);
  }

  function addFile(url) {
    url.hash = '';
    const file = url.href;
    if (files.has(file)) return;
    const index = files.size + 1;
    const tab = document.createElement('button');
    tab.type = 'button';
    tab.role = 'tab';
    tab.id = `source-tab-${index}`;
    tab.textContent = decodeURIComponent(url.pathname.split('/').pop());
    tab.setAttribute('aria-controls', `source-file-${index}`);
    tab.setAttribute('aria-selected', 'false');
    tab.tabIndex = -1;
    const panel = document.createElement('div');
    panel.id = `source-file-${index}`;
    panel.role = 'tabpanel';
    panel.setAttribute('aria-labelledby', tab.id);
    panel.tabIndex = 0;
    panel.hidden = true;
    const status = document.createElement('p');
    status.role = 'status';
    status.className = 'source-status';
    const block = document.createElement('pre');
    block.hidden = true;
    const code = block.appendChild(document.createElement('code'));
    const extension = url.pathname.split('.').pop().toLowerCase();
    if (['html', 'css', 'js', 'mjs'].includes(extension)) {
      code.className = `language-${extension === 'mjs' ? 'js' : extension}`;
    }
    panel.append(status, block);
    files.set(file, { tab, panel, status, block, code });
    tabList.append(tab);
    sourcePanels.append(panel);
    tab.addEventListener('click', () => selectFile(file));
    tab.addEventListener('keydown', event => {
      const paths = [...files.keys()];
      const position = paths.indexOf(file);
      const next = {
        ArrowLeft: paths.at(position - 1),
        ArrowRight: paths[(position + 1) % paths.length],
        Home: paths[0],
        End: paths.at(-1)
      }[event.key];
      if (!next) return;
      event.preventDefault();
      selectFile(next);
      files.get(next).tab.focus();
    });
    if (index === 1) selectFile(file);
  }

  function enhancePreview(frame, url, signal) {
    const doc = frame.contentDocument;
    if (signal.aborted || !doc?.body || doc.URL === 'about:blank') return;
    const selectedDemo = doc.URL === url.href;
    if (selectedDemo) doc.querySelector('.demo-notes h1, .page-header h1')?.classList.add('gallery-duplicate-title');
    const style = doc.createElement('style');
    style.textContent = `@media screen {
      html, body { height: auto; }
      body { display: flow-root; }
      .gallery-duplicate-title { display: none !important; }
      .demo-heading-row:has(> .gallery-duplicate-title) {
        float: right;
        margin-inline-start: 1rem;
      }
      :is(.demo-notes, .page-header):has(> .demo-heading-row > .gallery-duplicate-title) {
        display: flow-root;
      }
      #chart-container { display: block; width: auto; max-width: none; }
      body > .builder, body > .lab { max-width: none; margin-inline: .5rem; }
    }`;
    doc.head.append(style);
    const syncViewport = () => doc.documentElement.style.setProperty('--demo-viewport-height', `${window.innerHeight}px`);
    const fit = () => {
      frame.style.height = `${Math.ceil(doc.body.getBoundingClientRect().bottom + doc.documentElement.clientTop + 1)}px`;
    };
    syncViewport();
    window.addEventListener('resize', syncViewport, { signal });
    const observer = new ResizeObserver(fit);
    observer.observe(doc.body);
    signal.addEventListener('abort', () => observer.disconnect(), { once: true });
    fit();

    if (!selectedDemo) return;
    for (const resource of doc.querySelectorAll('script[src], link[rel="stylesheet"][href]')) {
      const url = new URL(resource.src || resource.href);
      if (url.origin !== root.origin || !url.pathname.startsWith(root.pathname)) continue;
      if (url.pathname.startsWith(`${root.pathname}vendor/`)) continue;
      if (resource.tagName === 'SCRIPT' && nonExampleScripts.has(url.pathname.split('/').pop())) continue;
      if (resource.tagName === 'LINK' && url.pathname.startsWith(`${root.pathname}css/`)) continue;
      addFile(url);
    }
  }

  function showDemo(link) {
    if (link === current) return;
    current?.removeAttribute('aria-current');
    current = link;
    link.setAttribute('aria-current', 'page');
    link.closest('details').open = true;
    title.textContent = link.textContent;
    standalone.href = link.href;
    sourceRequest?.abort();
    sourceRequest = new AbortController();
    files = new Map();
    tabList.replaceChildren();
    sourcePanels.replaceChildren();
    addFile(new URL(link.href));
    const frame = document.createElement('iframe');
    frame.id = preview.id;
    frame.title = `${title.textContent} demo`;
    const demoSignal = sourceRequest.signal;
    let frameRequest;
    demoSignal.addEventListener('abort', () => frameRequest?.abort(), { once: true });
    frame.addEventListener('load', () => {
      frameRequest?.abort();
      frameRequest = new AbortController();
      frame.style.removeProperty('height');
      if (!demoSignal.aborted) enhancePreview(frame, new URL(link.href), frameRequest.signal);
    });
    frame.src = link.href;
    preview.replaceWith(frame);
    preview = frame;
  }

  function showFromUrl() {
    const demo = new URL(location.href).searchParams.get('demo');
    showDemo(demos.get(demo) || links[0]);
  }

  for (const [slug, link] of demos) {
    link.addEventListener('click', event => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey ||
          event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      if (link !== current) {
        const url = new URL(location.href);
        url.searchParams.set('demo', slug);
        history.pushState(null, '', url);
        showDemo(link);
      }
      if (narrowScreen.matches) {
        setCatalogExpanded(false);
        title.focus();
      }
    });
  }

  function setCatalogExpanded(expanded) {
    sidebar.hidden = !expanded;
    toggle.setAttribute('aria-expanded', String(expanded));
    toggle.title = expanded ? 'Collapse demo catalog' : 'Expand demo catalog';
    toggle.setAttribute('aria-label', toggle.title);
  }

  toggle.addEventListener('click', () => setCatalogExpanded(sidebar.hidden));
  narrowScreen.addEventListener('change', () => setCatalogExpanded(!narrowScreen.matches));
  setCatalogExpanded(!narrowScreen.matches);

  window.addEventListener('popstate', showFromUrl);
  viewer.hidden = false;
  toggle.hidden = false;
  showFromUrl();
})();
