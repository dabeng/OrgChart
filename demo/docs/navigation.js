function syncSection() {
  const target = document.querySelector('article :target');
  for (const tree of document.querySelectorAll('.section-tree')) {
    tree.querySelector('[aria-current]')?.removeAttribute('aria-current');
    if (!target) continue;
    const link = tree.querySelector(`a[href="#${encodeURIComponent(target.id)}"]`);
    if (!link) continue;
    link.setAttribute('aria-current', 'location');
    for (let group = link.closest('details'); group && tree.contains(group); group = group.parentElement.closest('details')) {
      group.open = true;
    }

    const bounds = tree.getBoundingClientRect();
    const row = link.getBoundingClientRect();
    if (row.top < bounds.top) tree.scrollTop += row.top - bounds.top;
    else if (row.bottom > bounds.bottom) tree.scrollTop += row.bottom - bounds.bottom;
  }
}

window.addEventListener('hashchange', syncSection);
window.addEventListener('pageshow', syncSection);
