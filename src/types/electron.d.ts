export interface IValidationResult {
  valid: boolean
  errors: string[]
}

export interface IRemoteValidationResult {
  success: boolean
  message: string
}

export interface IRcloneResult {
  success: boolean
  remotes?: string[]
  connected?: boolean
  output?: string
  error?: string
}

export interface ISyncOptions {
  remotePath: string
  localPath: string
  dryRun?: boolean
  verbose?: boolean
}

export interface IServerConfig {
  jarPath?: string
  workingDirectory: string
  memory: string
  additionalArgs?: string[]
}

export interface IServerStatus {
  running: boolean
  pid?: number
  startTime?: Date
  lastLog?: string
}

export interface ITunnelConfig {
  port: number
  claimCode?: string
}

export interface ITunnelStatus {
  running: boolean
  url?: string
  port?: number
  pid?: number
}

export interface ILogEntry {
  timestamp: string
  level: 'info' | 'warn' | 'error'
  message: string
  context?: string
}

export interface IBackupOptions {
  sourcePath: string
  backupName?: string
  includeWorld?: boolean
  includePlugins?: boolean
  includeConfig?: boolean
}

export interface IElectronAPI {
  sendMessage: (channel: string, payload?: unknown) => void
  onStatus: (callback: (value: string) => void) => void
  storeGet: (key: string) => Promise<unknown>
  storeSet: (key: string, value: unknown) => Promise<boolean>
  chooseServerFolder: () => Promise<string | null>
  chooseLocalFolder: () => Promise<string | null>
  validateServerFolder: (folderPath: string) => Promise<IValidationResult>
  validateRcloneRemote: (remote: string) => Promise<IRemoteValidationResult>
  saveOnboarding: (key: string, value: unknown) => Promise<boolean>
  loadOnboarding: () => Promise<Record<string, unknown>>
  isOnboarded: () => Promise<boolean>
  rcloneListRemotes: () => Promise<IRcloneResult>
  rcloneTestConnection: (remoteName: string) => Promise<IRcloneResult>
  rcloneSyncToRemote: (options: ISyncOptions) => Promise<IRcloneResult>
  rcloneSyncFromRemote: (options: ISyncOptions) => Promise<IRcloneResult>
  rcloneCopyToRemote: (options: ISyncOptions) => Promise<IRcloneResult>
  rcloneCopyFromRemote: (options: ISyncOptions) => Promise<IRcloneResult>
  serverSetConfig: (config: IServerConfig) => Promise<boolean>
  serverGetStatus: () => Promise<IServerStatus>
  serverStart: () => Promise<{ success: boolean; error?: string }>
  serverStop: () => Promise<{ success: boolean; error?: string }>
  serverSendCommand: (command: string) => Promise<{ success: boolean; error?: string }>
  serverGetLogs: () => Promise<string[]>
  tunnelSetConfig: (config: ITunnelConfig) => Promise<boolean>
  tunnelGetStatus: () => Promise<ITunnelStatus>
  tunnelStart: () => Promise<{ success: boolean; error?: string }>
  tunnelStop: () => Promise<{ success: boolean; error?: string }>
  getAppLogs: () => Promise<ILogEntry[]>
  clearAppLogs: () => Promise<boolean>
  backupCreate: (options: IBackupOptions) => Promise<{ success: boolean; backupPath?: string; error?: string }>
  backupRestore: (backupName: string, targetPath: string) => Promise<{ success: boolean; error?: string }>
  backupList: () => Promise<string[]>
  backupDelete: (backupName: string) => Promise<{ success: boolean; error?: string }>
  checkPortAvailability: (port: number) => Promise<{ success: boolean; available?: boolean; error?: string }>
  metadataRead: (serverFolder: string) => Promise<{ success: boolean; metadata?: any; error?: string }>
  metadataWrite: (serverFolder: string, metadata: any) => Promise<{ success: boolean; metadata?: any; error?: string }>
}

declare global {
  interface Window {
    electronAPI?: IElectronAPI
  }
}
