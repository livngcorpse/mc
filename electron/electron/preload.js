"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const electron_1 = require("electron");
electron_1.contextBridge.exposeInMainWorld('electronAPI', {
    sendMessage: (channel, payload) => {
        electron_1.ipcRenderer.send(channel, payload);
    },
    onStatus: (callback) => {
        electron_1.ipcRenderer.on('status-update', (_event, value) => callback(value));
    },
    storeGet: (key) => electron_1.ipcRenderer.invoke('store-get', key),
    storeSet: (key, value) => electron_1.ipcRenderer.invoke('store-set', key, value),
    chooseServerFolder: () => electron_1.ipcRenderer.invoke('choose-server-folder'),
    chooseLocalFolder: () => electron_1.ipcRenderer.invoke('choose-local-folder'),
    validateServerFolder: (folderPath) => electron_1.ipcRenderer.invoke('validate-server-folder', folderPath),
    validateRcloneRemote: (remote) => electron_1.ipcRenderer.invoke('validate-rclone-remote', remote),
    saveOnboarding: (key, value) => electron_1.ipcRenderer.invoke('save-onboarding', key, value),
    loadOnboarding: () => electron_1.ipcRenderer.invoke('load-onboarding'),
    isOnboarded: () => electron_1.ipcRenderer.invoke('has-onboarded'),
    rcloneListRemotes: () => electron_1.ipcRenderer.invoke('rclone-list-remotes'),
    rcloneTestConnection: (remoteName) => electron_1.ipcRenderer.invoke('rclone-test-connection', remoteName),
    rcloneSyncToRemote: (options) => electron_1.ipcRenderer.invoke('rclone-sync-to-remote', options),
    rcloneSyncFromRemote: (options) => electron_1.ipcRenderer.invoke('rclone-sync-from-remote', options),
    rcloneCopyToRemote: (options) => electron_1.ipcRenderer.invoke('rclone-copy-to-remote', options),
    rcloneCopyFromRemote: (options) => electron_1.ipcRenderer.invoke('rclone-copy-from-remote', options),
    serverSetConfig: (config) => electron_1.ipcRenderer.invoke('server-set-config', config),
    serverGetStatus: () => electron_1.ipcRenderer.invoke('server-get-status'),
    serverStart: () => electron_1.ipcRenderer.invoke('server-start'),
    serverStop: () => electron_1.ipcRenderer.invoke('server-stop'),
    serverSendCommand: (command) => electron_1.ipcRenderer.invoke('server-send-command', command),
    serverGetLogs: () => electron_1.ipcRenderer.invoke('server-get-logs'),
    tunnelSetConfig: (config) => electron_1.ipcRenderer.invoke('tunnel-set-config', config),
    tunnelGetStatus: () => electron_1.ipcRenderer.invoke('tunnel-get-status'),
    tunnelStart: () => electron_1.ipcRenderer.invoke('tunnel-start'),
    tunnelStop: () => electron_1.ipcRenderer.invoke('tunnel-stop'),
    getAppLogs: () => electron_1.ipcRenderer.invoke('get-app-logs'),
    clearAppLogs: () => electron_1.ipcRenderer.invoke('clear-app-logs'),
    backupCreate: (options) => electron_1.ipcRenderer.invoke('backup-create', options),
    backupRestore: (backupName, targetPath) => electron_1.ipcRenderer.invoke('backup-restore', backupName, targetPath),
    backupList: () => electron_1.ipcRenderer.invoke('backup-list'),
    backupDelete: (backupName) => electron_1.ipcRenderer.invoke('backup-delete', backupName)
});
