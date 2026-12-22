import { readVault, writeVault } from '@/net/api';
import { browserStorage, type SaveStorage } from './save';

const KEY = 'saltwick-sixes-cloud';
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export const CODE_LENGTH = 16;
export const tidyCode = (text: string) => text.toUpperCase().replace(/[^A-Z2-7]/g, '');
export const showCode = (code: string) => code.match(/.{4}/g)?.join(' ') ?? code;
export const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(CODE_LENGTH)), (b) => LETTERS[b % 32]).join('');

/** The code is the only key to a cloud save, so it stays out of the save itself. */
export function getCloudCode() { try { return localStorage.getItem(KEY); } catch { return null; } }
export function setCloudCode(code: string | null) {
  try { if (code) localStorage.setItem(KEY, code); else localStorage.removeItem(KEY); } catch { /* no storage, no cloud */ }
}

/** Saves in the browser first and in the cloud a moment later. The newest copy wins. */
export function cloudStorage(code: string): SaveStorage {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return {
    async load() {
      const local = await browserStorage.load();
      try {
        const remote = await readVault(code);
        return remote && (remote.updatedAt ?? 0) > (local?.updatedAt ?? 0) ? remote : local;
      } catch { return local; } // offline: carry on with this device's copy
    },
    async store(data) {
      await browserStorage.store(data);
      clearTimeout(timer);
      timer = setTimeout(() => { writeVault(code, data).catch(() => { /* the next save tries again */ }); }, 2500);
    },
  };
}
