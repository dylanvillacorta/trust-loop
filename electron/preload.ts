import { contextBridge, ipcRenderer } from 'electron';
import { IPC_CHANNELS } from '../src/shared/ipcChannels';
import type { MatchRecord, TrustLoopApi, UserSettings } from '../src/shared/types';

const trustLoopApi: TrustLoopApi = {
  getUsers: () => ipcRenderer.invoke(IPC_CHANNELS.GET_USERS),
  getActiveUser: () => ipcRenderer.invoke(IPC_CHANNELS.GET_ACTIVE_USER),
  selectUser: (userId: string) => ipcRenderer.invoke(IPC_CHANNELS.SELECT_USER, userId),
  createUser: (name: string) => ipcRenderer.invoke(IPC_CHANNELS.CREATE_USER, name),
  deleteUser: (userId: string) => ipcRenderer.invoke(IPC_CHANNELS.DELETE_USER, userId),
  getSettings: () => ipcRenderer.invoke(IPC_CHANNELS.GET_SETTINGS),
  updateSettings: (patch: Partial<UserSettings>) =>
    ipcRenderer.invoke(IPC_CHANNELS.UPDATE_SETTINGS, patch),
  getMatches: () => ipcRenderer.invoke(IPC_CHANNELS.GET_MATCHES),
  saveCheckpoint: (match: MatchRecord) =>
    ipcRenderer.invoke(IPC_CHANNELS.SAVE_CHECKPOINT, match),
  discardMatch: () => ipcRenderer.invoke(IPC_CHANNELS.DISCARD_MATCH),
  getStoragePath: () => ipcRenderer.invoke(IPC_CHANNELS.GET_STORAGE_PATH),
};

contextBridge.exposeInMainWorld('trustLoopApi', trustLoopApi);
