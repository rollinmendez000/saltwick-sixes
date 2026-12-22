import { useSyncExternalStore } from 'react';
import { getInstallPrompt, install, onInstallChange } from '@/pwa';

const installed = () => matchMedia('(display-mode: standalone)').matches || 'standalone' in navigator && navigator.standalone === true;
const isApple = /iPhone|iPad/.test(navigator.userAgent) || (navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1);

/** Chrome and Edge offer an install button. Safari only has its Share menu, so there we explain it. */
export function InstallApp() {
  const prompt = useSyncExternalStore(onInstallChange, getInstallPrompt);
  if (installed() || window.top !== window.self || (!prompt && !isApple)) return null;
  return (
    <section>
      <h2>Keep it on your home screen</h2>
      <p>{prompt ? 'It opens full screen and works offline.' : 'Open the browser’s Share menu and choose Add to Home Screen. It opens full screen and works offline.'}</p>
      {prompt && <div className="options"><button onClick={() => void install()}>Install the game</button></div>}
    </section>
  );
}
