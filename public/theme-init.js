// Applies the dark class before the app loads so the first paint uses the right theme. It is a
// file rather than an inline script, so the Content-Security-Policy in _headers can stay strict
(function () {
  try {
    const theme = localStorage.getItem('ev-charge-tracker-theme') || 'system';
    const isDark =
      theme === 'dark' ||
      (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    if (isDark) {
      document.documentElement.classList.add('dark');
    }
  } catch {}
})();
