import { requireNativeModule, EventEmitter } from 'expo-modules-core';

export type SSHEvents = {
  onData: (event: { connectionId: number; data: string }) => void;
  onDisconnect: (event: { connectionId: number; reason: string }) => void;
  onError: (event: { connectionId: number; message: string }) => void;
};

const BasshSSHNative = requireNativeModule('BasshSSH');

export const SSHEventEmitter = new EventEmitter<SSHEvents>(BasshSSHNative);

export default BasshSSHNative;
