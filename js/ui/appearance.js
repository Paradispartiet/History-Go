/* History Go shell appearance, independent of map styles and account data.
 * Set the opt-in preference before styles paint; a blocked storage API is safe. */
(function () {
  'use strict';
  const key = 'hg_appearance_v1';
  const root = document.documentElement;
  let paper = false;
  try { paper = localStorage.getItem(key) === 'paper'; } catch (_) {}
  const labels = {
    nb: ['Lys modus', 'Slå på lys modus', 'Slå av lys modus'],
    nn: ['Lys modus', 'Slå på lys modus', 'Slå av lys modus'],
    en: ['Light mode', 'Turn on light mode', 'Turn off light mode'],
    es: ['Modo claro', 'Activar modo claro', 'Desactivar modo claro'],
    pt: ['Modo claro', 'Ativar modo claro', 'Desativar modo claro'],
  };
  function sync() {
    const lang = (root.lang || 'nb').toLowerCase().split('-')[0];
    const words = labels[lang] || labels.en;
    document.querySelectorAll('[data-hg-appearance-toggle]').forEach(button => {
      if (!(button instanceof HTMLElement)) return;
      button.hidden = false; // Progressive enhancement; no inert UI before this script runs.
      button.setAttribute('aria-pressed', String(paper));
      button.setAttribute('aria-label', words[0]);
      button.title = words[paper ? 2 : 1];
    });
  }
  function apply(value) {
    paper = value;
    // No root mode attribute means the existing dark appearance is untouched.
    if (paper) root.setAttribute('data-hg-appearance', 'paper');
    else root.removeAttribute('data-hg-appearance');
    sync();
  }
  apply(paper);
  document.addEventListener('click', event => {
    const button = event.target instanceof Element ? event.target.closest('[data-hg-appearance-toggle]') : null;
    if (!button) return;
    apply(!paper);
    try { localStorage.setItem(key, paper ? 'paper' : 'dark'); } catch (_) {}
  }, true); // Header menu stops bubbling clicks; listen during capture.
  document.addEventListener('DOMContentLoaded', sync, { once: true });
  new MutationObserver(sync).observe(root, { attributes: true, attributeFilter: ['lang'] });
  window.addEventListener('storage', event => {
    if (event.key === key || event.key === null) apply(event.newValue === 'paper');
  });
}());
