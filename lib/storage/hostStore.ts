import AsyncStorage from '@react-native-async-storage/async-storage';
import type { HostConfig } from '@/types/Host';

const HOSTS_KEY = '@bassh/hosts';

async function readAll(): Promise<HostConfig[]> {
  const raw = await AsyncStorage.getItem(HOSTS_KEY);
  return raw ? (JSON.parse(raw) as HostConfig[]) : [];
}

async function writeAll(hosts: HostConfig[]): Promise<void> {
  await AsyncStorage.setItem(HOSTS_KEY, JSON.stringify(hosts));
}

export async function getAllHosts(): Promise<HostConfig[]> {
  return readAll();
}

export async function getHost(id: string): Promise<HostConfig | null> {
  const hosts = await readAll();
  return hosts.find((h) => h.id === id) ?? null;
}

export async function saveHost(host: HostConfig): Promise<void> {
  const hosts = await readAll();
  const idx = hosts.findIndex((h) => h.id === host.id);
  if (idx >= 0) {
    hosts[idx] = host;
  } else {
    hosts.push(host);
  }
  await writeAll(hosts);
}

export async function deleteHost(id: string): Promise<void> {
  const hosts = await readAll();
  await writeAll(hosts.filter((h) => h.id !== id));
}

export async function touchHost(id: string): Promise<void> {
  const hosts = await readAll();
  const host = hosts.find((h) => h.id === id);
  if (host) {
    host.lastConnectedAt = Date.now();
    await writeAll(hosts);
  }
}
