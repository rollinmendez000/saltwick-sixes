import { expect, type Browser, type Page } from '@playwright/test';

/* The tests stop the game's own clock and step it by hand, so they run fast and never depend on frame rate. */
declare global {
  interface Window {
    saltwick: any; // the running engine, exposed by #debug
    go(frames: number, until?: () => boolean): void;
    playOn(frames: number): string;
  }
}

export async function open(page: Page, { save, hash = '' }: { save?: object; hash?: string } = {}) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  if (save) await page.addInitScript((s) => { if (!localStorage.getItem('saltwick-sixes')) localStorage.setItem('saltwick-sixes', JSON.stringify(s)); }, save);
  await page.addInitScript(() => { (window as { saltwickDebug?: boolean }).saltwickDebug = true; });
  await page.goto('/' + hash);
  await page.waitForFunction(() => window.saltwick);
  await page.evaluate(() => {
    window.saltwick.renderer.setAnimationLoop(null);
    window.go = (frames, until) => { for (let i = 0; i < frames && !until?.(); i++) window.saltwick.step(1 / 60); };
    /** A stand-in player that bats and bowls sensibly. Stops when a dialog needs an answer. */
    window.playOn = (frames) => {
      const m = window.saltwick.match;
      window.go(frames, () => {
        const { phase, clock } = m;
        if (m.batting && phase.name === 'flight' && !m.swing && phase.delivery.hitTime - clock < 0.03) {
          m.setInTheAir(Math.random() < 0.4);
          m.hitNow(Math.random() * 2 - 1);
        }
        if (!m.batting && phase.name === 'ready' && clock > 0) m.pressBowl();
        if (!m.batting && phase.name === 'runUp' && m.accuracy === null && clock > 0.33) m.pressBowl();
        if (phase.name === 'replay') m.nextStep();
        return phase.name === 'waiting';
      });
      return m.phase.name;
    };
  });
  return errors;
}

/** The game draws only when asked while its clock is stopped, so put its picture under the interface. */
export async function picture(page: Page, name: string) {
  if (!process.env.PICTURES) return;
  const url = await page.evaluate(() => { window.saltwick.render(); return document.querySelector('canvas')!.toDataURL('image/jpeg', 0.85); });
  await page.evaluate(async (src) => {
    const img = document.getElementById('shot') as HTMLImageElement ?? Object.assign(new Image(), { id: 'shot' });
    img.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none';
    document.querySelector('canvas')!.after(img);
    img.src = src;
    await img.decode();
  }, url);
  await page.waitForTimeout(450);
  await page.screenshot({ path: `${process.env.PICTURES}/${name}.jpg`, type: 'jpeg', quality: 80, scale: 'css' });
}
/** Waits until a match, or its next innings, has opened. A fixed delay is too short on slow machines. */
export const matchOpen = (page: Page) => page.waitForFunction(() => window.saltwick.match.phase.name !== 'waiting', undefined, { polling: 50 });
export const newPlayer = async (browser: Browser) => (await browser.newContext({ viewport: { width: 412, height: 800 }, hasTouch: true })).newPage();
export const VETERAN = { version: 1, coins: 500, bat: 0, beaten: 0, practised: true, metNell: true, balls: [], errands: [], muted: true };
export { expect };
