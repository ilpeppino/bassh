import AsyncStorage from '@react-native-async-storage/async-storage';

export type ThemeName = 'dark' | 'light' | 'solarized' | 'dracula';
export type CursorStyle = 'block' | 'bar' | 'underline';

export interface Settings {
  theme: ThemeName;
  fontSize: number;
  cursorStyle: CursorStyle;
  scrollback: number;
  wakeLock: boolean;
}

const KEY = '@bassh/settings';

const DEFAULTS: Settings = {
  theme: 'dark',
  fontSize: 14,
  cursorStyle: 'block',
  scrollback: 1000,
  wakeLock: true,
};

export async function getSettings(): Promise<Settings> {
  const raw = await AsyncStorage.getItem(KEY);
  return raw ? { ...DEFAULTS, ...(JSON.parse(raw) as Partial<Settings>) } : { ...DEFAULTS };
}

export async function saveSettings(settings: Settings): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify(settings));
}

export async function patchSettings(patch: Partial<Settings>): Promise<Settings> {
  const current = await getSettings();
  const next = { ...current, ...patch };
  await saveSettings(next);
  return next;
}
