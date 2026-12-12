/* Runs early (render-blocking, tiny) so reveal animations don't flash.
   If the main app fails to boot, content is revealed after 2.5s. */
document.documentElement.classList.add('js');
window.setTimeout(function () {
  if (!document.documentElement.classList.contains('app-ready')) {
    document.documentElement.classList.remove('js');
  }
}, 2500);
