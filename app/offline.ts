// The service worker, which keeps the app on the device, and the button that installs the app.

/** Chrome and Edge send this when the person can install the app. TypeScript does not know it. */
interface InstallPromptEvent extends Event {
  prompt(): Promise<unknown>;
}

const find = (id: string) => document.getElementById(id)!;

/** Shows the install button in the browsers that let a page open their install window. */
export function offerInstall(): void {
  const button = find('install');
  addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    button.hidden = false;
    button.onclick = () => {
      // The browser accepts each event only once. It sends a new one if the person can still install the app.
      button.hidden = true;
      void (event as InstallPromptEvent).prompt();
    };
  });
  addEventListener('appinstalled', () => (button.hidden = true));
}

/** Stores the app for use without a connection, and says so when it is ready. */
export async function keepOffline(): Promise<void> {
  // The development server has no service worker, and some private windows do not allow one.
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  try {
    await navigator.serviceWorker.register('/service-worker.js');
    await navigator.serviceWorker.ready;
    find('offline').hidden = false;
  } catch (error) {
    console.warn('The app will not open without a connection.', error);
  }
}
