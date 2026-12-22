interface InstallPrompt extends Event { prompt(): Promise<unknown> }

let waiting: InstallPrompt | null = null;
const listeners = new Set<() => void>();
const set = (p: InstallPrompt | null) => { waiting = p; listeners.forEach((l) => l()); };

export const getInstallPrompt = () => waiting;
export const onInstallChange = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
export async function install() {
  const p = waiting;
  set(null); // each prompt can be shown only once
  await p?.prompt();
}

/** Offline play. A new version waits until the game is closed, so it never interrupts a match. */
export function startPwa() {
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); set(e as InstallPrompt); });
  addEventListener('appinstalled', () => set(null));
  if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    addEventListener('load', () => { navigator.serviceWorker.register('./sw.js').catch(() => { /* blocked here: the game still works online */ }); });
  }
}
