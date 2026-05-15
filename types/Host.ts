export type AuthMethod =
  | { type: 'password' }
  | { type: 'key'; keyId: string };

export interface HostConfig {
  id: string;
  name: string;
  hostname: string;
  port: number;
  username: string;
  auth: AuthMethod;
  /** Optional command to run after shell opens (e.g. "tmux attach || tmux"). */
  startupCommand?: string;
  lastConnectedAt?: number;
}
