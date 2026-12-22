import { DurableObject } from 'cloudflare:workers';
import type { Env } from './env';

/** One cloud save. The 16-character code that names it is the only way in. */
export class Vault extends DurableObject<Env> {
  async read(): Promise<unknown> {
    const text = await this.ctx.storage.get<string>('save');
    return text ? JSON.parse(text) : null;
  }
  async write(text: string) { await this.ctx.storage.put('save', text); }
}
