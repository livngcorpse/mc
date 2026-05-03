import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('electronAPI', {
  sendMessage: (channel: string, payload?: unknown) => {
    ipcRenderer.send(channel, payload)
  },
  onStatus: (callback: (value: string) => void) => {
    ipcRenderer.on('status-update', (_event, value: string) => callback(value))
  },
  storeGet: (key: string) => ipcRenderer.invoke('store-get', key),
  storeSet: (key: string, value: unknown) => ipcRenderer.invoke('store-set', key, value),
  chooseServerFolder: () => ipcRenderer.invoke('choose-server-folder'),
  chooseLocalFolder: () => ipcRenderer.invoke('choose-local-folder'),
  validateServerFolder: (folderPath: string) => ipcRenderer.invoke('validate-server-folder', folderPath),
  validateRcloneRemote: (remote: string) => ipcRenderer.invoke('validate-rclone-remote', remote),
  saveOnboarding: (key: string, value: unknown) => ipcRenderer.invoke('save-onboarding', key, value),
  loadOnboarding: () => ipcRenderer.invoke('load-onboarding'),
  isOnboarded: () => ipcRenderer.invoke('has-onboarded'),
  rcloneListRemotes: () => ipcRenderer.invoke('rclone-list-remotes'),
  rcloneTestConnection: (remoteName: string) => ipcRenderer.invoke('rclone-test-connection', remoteName),
  rcloneSyncToRemote: (options: any) => ipcRenderer.invoke('rclone-sync-to-remote', options),
  rcloneSyncFromRemote: (options: any) => ipcRenderer.invoke('rclone-sync-from-remote', options),
  rcloneCopyToRemote: (options: any) => ipcRenderer.invoke('rclone-copy-to-remote', options),
  rcloneCopyFromRemote: (options: any) => ipcRenderer.invoke('rclone-copy-from-remote', options),
  serverSetConfig: (config: any) => ipcRenderer.invoke('server-set-config', config),
  serverGetStatus: () => ipcRenderer.invoke('server-get-status'),
  serverStart: () => ipcRenderer.invoke('server-start'),
  serverStop: () => ipcRenderer.invoke('server-stop'),
  serverSendCommand: (command: string) => ipcRenderer.invoke('server-send-command', command),
  serverGetLogs: () => ipcRenderer.invoke('server-get-logs'),
  tunnelSetConfig: (config: any) => ipcRenderer.invoke('tunnel-set-config', config),
  tunnelGetStatus: () => ipcRenderer.invoke('tunnel-get-status'),
  tunnelStart: () => ipcRenderer.invoke('tunnel-start'),
  tunnelStop: () => ipcRenderer.invoke('tunnel-stop'),
  getAppLogs: () => ipcRenderer.invoke('get-app-logs'),
  clearAppLogs: () => ipcRenderer.invoke('clear-app-logs'),
  backupCreate: (options: any) => ipcRenderer.invoke('backup-create', options),
  backupRestore: (backupName: string, targetPath: string) => ipcRenderer.invoke('backup-restore', backupName, targetPath),
  backupList: () => ipcRenderer.invoke('backup-list'),
  backupDelete: (backupName: string) => ipcRenderer.invoke('backup-delete', backupName),
  checkPortAvailability: (port: number) => ipcRenderer.invoke('check-port-availability', port),
  metadataRead: (serverFolder: string) => ipcRenderer.invoke('metadata-read', serverFolder),
  metadataWrite: (serverFolder: string, metadata: any) => ipcRenderer.invoke('metadata-write', serverFolder, metadata)
})
