import type { Board } from './Board';
import type { Room } from './Room';
import type { Vault } from './Vault';

export interface Env {
  ROOMS: DurableObjectNamespace<Room>;
  BOARDS: DurableObjectNamespace<Board>;
  VAULTS: DurableObjectNamespace<Vault>;
  ALLOWED_ORIGINS: string;
}
