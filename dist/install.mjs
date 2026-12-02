export function setUpInstall(options) {
  const install = options.querySelector('button');
  const instructions = options.querySelector('details');
  const offline = options.querySelector('[data-offline]');
  const update = options.querySelector('[data-update]');
  const standalone = matchMedia('(display-mode: standalone)');
  let prompt;
  let installed = standalone.matches || navigator.standalone === true;

  function showInstallOptions() {
    install.hidden = installed || !prompt;
    instructions.hidden = installed || Boolean(prompt);
  }

  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    prompt = event;
    showInstallOptions();
  });
  window.addEventListener('appinstalled', () => {
    installed = true;
    prompt = undefined;
    showInstallOptions();
  });
  install.addEventListener('click', async () => {
    const offer = prompt;
    if (!offer) return;
    install.disabled = true;
    try {
      const choice = await offer.prompt();
      if (choice?.outcome === 'accepted') installed = true;
    } catch {
      // The browser menu also offers installation.
    } finally {
      if (prompt === offer) prompt = undefined;
      install.disabled = false;
      showInstallOptions();
      if (document.activeElement === document.body && options.isConnected) {
        (installed ? document.getElementById('close-dialog') : instructions.querySelector('summary')).focus();
      }
    }
  });
  showInstallOptions();

  if (!('serviceWorker' in navigator)) return;

  async function registerOffline() {
    try {
      const worker = new URL('./sw.js', import.meta.url);
      const registration = await navigator.serviceWorker.register(worker, { updateViaCache: 'none' });
      const showUpdate = () => { update.hidden = !registration.waiting; };
      function watchInstall() {
        registration.installing?.addEventListener('statechange', showUpdate);
      }
      registration.addEventListener('updatefound', watchInstall);
      navigator.serviceWorker.addEventListener('controllerchange', showUpdate);
      watchInstall();
      showUpdate();
      await navigator.serviceWorker.ready;
      offline.hidden = false;

      window.setInterval(() => {
        if (!document.hidden && !registration.waiting) void registration.update().catch(() => {});
      }, 3_600_000);
    } catch {
      // The online clock still works if offline setup is unavailable.
    }
  }

  // Keep the first clock render ahead of any background downloads.
  if (document.readyState === 'complete') void registerOffline();
  else window.addEventListener('load', registerOffline, { once: true });
}
