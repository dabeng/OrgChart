(() => {
  const catalog = document.querySelector('#demo-list');
  const toggle = document.querySelector('#catalog-toggle');
  const viewer = document.querySelector('#viewer');
  const title = document.querySelector('#demo-title');
  const standalone = document.querySelector('#open-demo');
  const tabs = [...viewer.querySelectorAll('[role="tab"]')];
  const [demoTab, sourceTab] = tabs;
  const demoPanel = document.querySelector('#demo-panel');
  const sourcePanel = document.querySelector('#source-panel');
  const sourceStatus = document.querySelector('#source-status');
  const sourceCode = document.querySelector('#source-code');
  const sourceBlock = sourceCode.parentElement;
  const links = [...catalog.querySelectorAll('li > a')];
  const demos = new Map(links.map(link => [link.getAttribute('href').split('#')[0].slice(0, -5), link]));
  let current;
  let sourceRequest;

  async function loadSource() {
    if (sourceRequest || !sourceBlock.hidden) return;
    const request = new AbortController();
    sourceRequest = request;
    sourceStatus.textContent = 'Loading source…';
    try {
      const response = await fetch(current.href, { signal: request.signal });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const source = await response.text();
      if (request.signal.aborted) return;
      sourceCode.textContent = source;
      sourceBlock.hidden = false;
      sourceStatus.textContent = '';
    } catch (error) {
      if (!request.signal.aborted) {
        sourceStatus.textContent = `Could not load the source: ${error.message}. Switch tabs to try again.`;
      }
    } finally {
      if (sourceRequest === request) sourceRequest = undefined;
    }
  }

  function selectTab(selected) {
    for (const tab of tabs) {
      const active = tab === selected;
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
    }
    demoPanel.hidden = selected !== demoTab;
    sourcePanel.hidden = selected !== sourceTab;
    if (selected === sourceTab) loadSource();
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
    sourceRequest = undefined;
    sourceCode.textContent = '';
    sourceStatus.textContent = '';
    sourceBlock.hidden = true;
    sourceBlock.scrollTop = sourceBlock.scrollLeft = 0;
    const frame = document.createElement('iframe');
    frame.title = `${title.textContent} demo`;
    frame.src = link.href;
    demoPanel.replaceChildren(frame);
    selectTab(demoTab);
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
      if (getComputedStyle(toggle).display !== 'none') {
        toggle.setAttribute('aria-expanded', 'false');
        viewer.querySelector('[aria-selected="true"]').focus();
      }
    });
  }

  toggle.addEventListener('click', () => {
    toggle.setAttribute('aria-expanded', String(toggle.getAttribute('aria-expanded') === 'false'));
  });

  for (const tab of tabs) {
    tab.addEventListener('click', () => selectTab(tab));
    tab.addEventListener('keydown', event => {
      const next = {
        ArrowLeft: tabs.find(item => item !== tab),
        ArrowRight: tabs.find(item => item !== tab),
        Home: demoTab,
        End: sourceTab
      }[event.key];
      if (!next) return;
      event.preventDefault();
      selectTab(next);
      next.focus();
    });
  }

  window.addEventListener('popstate', showFromUrl);
  viewer.hidden = false;
  toggle.hidden = false;
  showFromUrl();
})();
