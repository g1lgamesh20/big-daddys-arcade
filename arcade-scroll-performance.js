/* Decorative effects only. No changes to scores, alerts, interaction or timing. */
(() => {
  'use strict';
  const root = document.documentElement;
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        entry.target.classList.toggle('arcade-fx-offscreen', !entry.isIntersecting);
      }
    }, { rootMargin: '100px 0px' });
    const selectors = '.top .dot, .hero .neon-frame, .hero .trace-path, .hero .tube, .hero .subtitle, #enter, #arcade-control-deck, #arcade-duel-entry, .legends-hub-enter, #arcade-showcase';
    document.querySelectorAll(selectors).forEach(element => observer.observe(element));
  }
  let idleTimer = 0;
  const idle = () => {
    clearTimeout(idleTimer);
    idleTimer = 0;
    root.classList.remove('arcade-scroll-active');
  };
  // Capture nested scrolling dialogs too. No layout measurements in this handler.
  document.addEventListener('scroll', () => {
    if (!idleTimer) root.classList.add('arcade-scroll-active');
    clearTimeout(idleTimer);
    idleTimer = setTimeout(idle, 160);
  }, { passive: true, capture: true });
  document.addEventListener('visibilitychange', idle);
  window.addEventListener('pagehide', idle);
})();
