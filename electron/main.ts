import { app, BrowserWindow, dialog, ipcMain } from 'electron'
import { join } from 'path'
import { readdir } from 'fs/promises'
import Store from 'electron-store'
import { RcloneService, type SyncOptions } from '../src/services/rclone'
import { MinecraftServerService } from '../src/services/minecraftServer'
import { PlayitService } from '../src/services/playit'
import { Logger } from '../src/services/logger'
import { BackupService, type BackupOptions } from '../src/services/backup'
import { firebaseService } from '../src/services/firebase'

const isDev = process.env.NODE_ENV !== 'production'
const store = new Store({ name: 'mc-host-manager' })
const rcloneService = new RcloneService()
const minecraftServer = new MinecraftServerService()
const playitService = new PlayitService()
const logger = new Logger()
const backupService = new BackupService()
let mainWindow: BrowserWindow | null = null

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 820,
    show: false,
    webPreferences: {
      preload: join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  })

  if (isDev) {
    mainWindow.loadURL('http://localhost:5173')
    mainWindow.webContents.openDevTools()
  } else {
    mainWindow.loadFile(join(__dirname, '../dist/index.html'))
  }

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show()
  })

  mainWindow.on('closed', () => {
    mainWindow = null
  })
}

async function validateServerFolder(folderPath: string) {
  const result = { valid: false, errors: [] as string[] }

  if (!folderPath) {
    result.errors.push('No folder selected.')
    return result
  }

  try {
    const entries = await readdir(folderPath, { withFileTypes: true })
    const hasJar = entries.some((entry) => entry.isFile() && entry.name.toLowerCase().endsWith('.jar'))
    const hasWorld = entries.some((entry) => entry.isDirectory() && entry.name.toLowerCase() === 'world')

    if (!hasJar) {
      result.errors.push('The selected folder does not contain a .jar file.')
    }
    if (!hasWorld) {
      result.errors.push('The selected folder does not contain a world/ directory.')
    }

    result.valid = result.errors.length === 0
  } catch (error) {
    result.errors.push('Unable to validate the folder. Please try again.')
  }

  return result
}

app.whenReady().then(() => {
  createMainWindow()
  if (isDev) {
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createMainWindow()
    })
  }
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

app.on('before-quit', async () => {
  await logger.info('App quitting: cleaning up resources...')

  // Stop server if running
  try {
    if (minecraftServer.getStatus().running) {
      await logger.info('Stopping Minecraft server...')
      await minecraftServer.stopServer()
      await logger.info('Minecraft server stopped')
    }
  } catch (error) {
    await logger.error(`Failed to stop server on quit: ${error}`)
  }

  // Stop tunnel if running
  try {
    if (playitService.getStatus().running) {
      await logger.info('Stopping tunnel...')
      await playitService.stopTunnel()
      await logger.info('Tunnel stopped')
    }
  } catch (error) {
    await logger.error(`Failed to stop tunnel on quit: ${error}`)
  }

  // Update Firebase status
  try {
    const settings = store.store as { teamId?: string; username?: string }
    if (settings.teamId && settings.username) {
      await logger.info('Updating Firebase status...')
      await firebaseService.stopHeartbeat(settings.teamId)
      await logger.info('Firebase status updated')
    }
  } catch (error) {
    await logger.error(`Failed to update Firebase on quit: ${error}`)
  }

  await logger.info('Cleanup complete.')
})

ipcMain.on('renderer-ready', (event) => {
  event.sender.send('status-update', 'Ready for Phase 2')
})

ipcMain.on('ping', (event) => {
  event.sender.send('status-update', 'Pong from main')
})

ipcMain.handle('store-get', (_event, key: string) => {
  return store.get(key)
})

ipcMain.handle('store-set', (_event, key: string, value: unknown) => {
  store.set(key, value)
  return true
})

ipcMain.handle('has-onboarded', () => {
  return Boolean(store.get('teamId'))
})

ipcMain.handle('choose-server-folder', async () => {
  const result = await dialog.showOpenDialog({
    title: 'Select Minecraft server folder',
    properties: ['openDirectory']
  })

  if (result.canceled || !result.filePaths.length) {
    return null
  }

  return result.filePaths[0]
})

ipcMain.handle('choose-local-folder', async () => {
  const result = await dialog.showOpenDialog({
    title: 'Select local sync folder',
    properties: ['openDirectory', 'createDirectory']
  })

  if (result.canceled || !result.filePaths.length) {
    return null
  }

  return result.filePaths[0]
})

ipcMain.handle('validate-server-folder', async (_event, folderPath: string) => {
  return validateServerFolder(folderPath)
})

ipcMain.handle('validate-rclone-remote', async (_event, remote: string) => {
  const trimmed = String(remote || '').trim()
  if (!trimmed) {
    return { success: false, message: 'Please provide an rclone remote string such as google-drive:team-server' }
  }
  return { success: true, message: 'Rclone remote string looks valid for phase 2.' }
})

ipcMain.handle('save-onboarding', (_event, key: string, value: unknown) => {
  store.set(key, value)
  return true
})

ipcMain.handle('load-onboarding', () => {
  return store.store
})

ipcMain.handle('rclone-list-remotes', async () => {
  try {
    const remotes = await rcloneService.listRemotes()
    return { success: true, remotes }
  } catch (error: any) {
    return { success: false, error: error.message }
  }
})

ipcMain.handle('rclone-test-connection', async (_event, remoteName: string) => {
  try {
    const connected = await rcloneService.testConnection(remoteName)
    return { success: true, connected }
  } catch (error: any) {
    return { success: false, error: error.message }
  }
})

ipcMain.handle('rclone-sync-to-remote', async (_event, options: SyncOptions) => {
  try {
    const output = await rcloneService.syncToRemote(options)
    return { success: true, output }
  } catch (error: any) {
    return { success: false, error: error.message }
  }
})

ipcMain.handle('rclone-sync-from-remote', async (_event, options: SyncOptions) => {
  try {
    const output = await rcloneService.syncFromRemote(options)
    return { success: true, output }
  } catch (error: any) {
    return { success: false, error: error.message }
  }
})

ipcMain.handle('rclone-copy-to-remote', async (_event, options: SyncOptions) => {
  try {
    const output = await rcloneService.copyToRemote(options)
    return { success: true, output }
  } catch (error: any) {
    return { success: false, error: error.message }
  }
})

ipcMain.handle('rclone-copy-from-remote', async (_event, options: SyncOptions) => {
  try {
    const output = await rcloneService.copyFromRemote(options)
    return { success: true, output }
  } catch (error: any) {
    return { success: false, error: error.message }
  }
})

ipcMain.handle('server-set-config', async (_event, config: any) => {
  // Find jar file if not provided
  if (!config.jarPath && config.workingDirectory) {
    try {
      const entries = await readdir(config.workingDirectory, { withFileTypes: true })
      const jarEntry = entries.find(entry => entry.isFile() && entry.name.toLowerCase().endsWith('.jar'))
      if (jarEntry) {
        config.jarPath = join(config.workingDirectory, jarEntry.name)
      }
    } catch (error) {
      console.error('Failed to find jar file:', error)
    }
  }

  minecraftServer.setConfig(config)
  return true
})

ipcMain.handle('server-get-status', () => {
  return minecraftServer.getStatus()
})

ipcMain.handle('server-start', async () => {
  try {
    await minecraftServer.startServer()
    return { success: true }
  } catch (error: any) {
    return { success: false, error: error.message }
  }
})

ipcMain.handle('server-stop', async () => {
  try {
    await minecraftServer.stopServer()
    return { success: true }
  } catch (error: any) {
    return { success: false, error: error.message }
  }
})

ipcMain.handle('server-send-command', (_event, command: string) => {
  try {
    minecraftServer.sendCommand(command)
    return { success: true }
  } catch (error: any) {
    return { success: false, error: error.message }
  }
})

ipcMain.handle('server-get-logs', () => {
  return minecraftServer.getLogs()
})

ipcMain.handle('tunnel-set-config', (_event, config: any) => {
  playitService.setConfig(config)
  return true
})

ipcMain.handle('tunnel-get-status', () => {
  return playitService.getStatus()
})

ipcMain.handle('tunnel-start', async () => {
  try {
    await playitService.startTunnel()
    return { success: true }
  } catch (error: any) {
    return { success: false, error: error.message }
  }
})

ipcMain.handle('tunnel-stop', async () => {
  try {
    await playitService.stopTunnel()
    return { success: true }
  } catch (error: any) {
    return { success: false, error: error.message }
  }
})

ipcMain.handle('get-app-logs', () => {
  return logger.getLogs()
})

ipcMain.handle('clear-app-logs', () => {
  logger.clearLogs()
  return true
})

ipcMain.handle('backup-create', async (_event, options: BackupOptions) => {
  return backupService.createBackup(options)
})

ipcMain.handle('backup-restore', async (_event, backupName: string, targetPath: string) => {
  return backupService.restoreBackup(backupName, targetPath)
})

ipcMain.handle('backup-list', async () => {
  return backupService.listBackups()
})

ipcMain.handle('backup-delete', async (_event, backupName: string) => {
  return backupService.deleteBackup(backupName)
})
