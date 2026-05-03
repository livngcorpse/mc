"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const electron_1 = require("electron");
const path_1 = require("path");
const promises_1 = require("fs/promises");
const electron_store_1 = __importDefault(require("electron-store"));
const rclone_1 = require("../src/services/rclone");
const minecraftServer_1 = require("../src/services/minecraftServer");
const playit_1 = require("../src/services/playit");
const logger_1 = require("../src/services/logger");
const backup_1 = require("../src/services/backup");
const firebase_1 = require("../src/services/firebase");
const isDev = process.env.NODE_ENV !== 'production';
const store = new electron_store_1.default({ name: 'mc-host-manager' });
const rcloneService = new rclone_1.RcloneService();
const minecraftServer = new minecraftServer_1.MinecraftServerService();
const playitService = new playit_1.PlayitService();
const logger = new logger_1.Logger();
const backupService = new backup_1.BackupService();
let mainWindow = null;
function createMainWindow() {
    mainWindow = new electron_1.BrowserWindow({
        width: 1200,
        height: 820,
        show: false,
        webPreferences: {
            preload: (0, path_1.join)(__dirname, 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: false
        }
    });
    if (isDev) {
        mainWindow.loadURL('http://localhost:5173');
        mainWindow.webContents.openDevTools();
    }
    else {
        mainWindow.loadFile((0, path_1.join)(__dirname, '../dist/index.html'));
    }
    mainWindow.once('ready-to-show', () => {
        mainWindow?.show();
    });
    mainWindow.on('closed', () => {
        mainWindow = null;
    });
}
async function validateServerFolder(folderPath) {
    const result = { valid: false, errors: [] };
    if (!folderPath) {
        result.errors.push('No folder selected.');
        return result;
    }
    try {
        const entries = await (0, promises_1.readdir)(folderPath, { withFileTypes: true });
        const hasJar = entries.some((entry) => entry.isFile() && entry.name.toLowerCase().endsWith('.jar'));
        const hasWorld = entries.some((entry) => entry.isDirectory() && entry.name.toLowerCase() === 'world');
        if (!hasJar) {
            result.errors.push('The selected folder does not contain a .jar file.');
        }
        if (!hasWorld) {
            result.errors.push('The selected folder does not contain a world/ directory.');
        }
        result.valid = result.errors.length === 0;
    }
    catch (error) {
        result.errors.push('Unable to validate the folder. Please try again.');
    }
    return result;
}
electron_1.app.whenReady().then(() => {
    createMainWindow();
    if (isDev) {
        electron_1.app.on('activate', () => {
            if (electron_1.BrowserWindow.getAllWindows().length === 0)
                createMainWindow();
        });
    }
});
electron_1.app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
        electron_1.app.quit();
    }
});
electron_1.app.on('before-quit', async () => {
    await logger.info('App quitting: cleaning up resources...');
    // Stop server if running
    try {
        if (minecraftServer.getStatus().running) {
            await logger.info('Stopping Minecraft server...');
            await minecraftServer.stopServer();
            await logger.info('Minecraft server stopped');
        }
    }
    catch (error) {
        await logger.error(`Failed to stop server on quit: ${error}`);
    }
    // Stop tunnel if running
    try {
        if (playitService.getStatus().running) {
            await logger.info('Stopping tunnel...');
            await playitService.stopTunnel();
            await logger.info('Tunnel stopped');
        }
    }
    catch (error) {
        await logger.error(`Failed to stop tunnel on quit: ${error}`);
    }
    // Update Firebase status
    try {
        const settings = store.store;
        if (settings.teamId && settings.username) {
            await logger.info('Updating Firebase status...');
            await firebase_1.firebaseService.stopHeartbeat(settings.teamId);
            await logger.info('Firebase status updated');
        }
    }
    catch (error) {
        await logger.error(`Failed to update Firebase on quit: ${error}`);
    }
    await logger.info('Cleanup complete.');
});
electron_1.ipcMain.on('renderer-ready', (event) => {
    event.sender.send('status-update', 'Ready for Phase 2');
});
electron_1.ipcMain.on('ping', (event) => {
    event.sender.send('status-update', 'Pong from main');
});
electron_1.ipcMain.handle('store-get', (_event, key) => {
    return store.get(key);
});
electron_1.ipcMain.handle('store-set', (_event, key, value) => {
    store.set(key, value);
    return true;
});
electron_1.ipcMain.handle('has-onboarded', () => {
    return Boolean(store.get('teamId'));
});
electron_1.ipcMain.handle('choose-server-folder', async () => {
    const result = await electron_1.dialog.showOpenDialog({
        title: 'Select Minecraft server folder',
        properties: ['openDirectory']
    });
    if (result.canceled || !result.filePaths.length) {
        return null;
    }
    return result.filePaths[0];
});
electron_1.ipcMain.handle('choose-local-folder', async () => {
    const result = await electron_1.dialog.showOpenDialog({
        title: 'Select local sync folder',
        properties: ['openDirectory', 'createDirectory']
    });
    if (result.canceled || !result.filePaths.length) {
        return null;
    }
    return result.filePaths[0];
});
electron_1.ipcMain.handle('validate-server-folder', async (_event, folderPath) => {
    return validateServerFolder(folderPath);
});
electron_1.ipcMain.handle('validate-rclone-remote', async (_event, remote) => {
    const trimmed = String(remote || '').trim();
    if (!trimmed) {
        return { success: false, message: 'Please provide an rclone remote string such as google-drive:team-server' };
    }
    return { success: true, message: 'Rclone remote string looks valid for phase 2.' };
});
electron_1.ipcMain.handle('save-onboarding', (_event, key, value) => {
    store.set(key, value);
    return true;
});
electron_1.ipcMain.handle('load-onboarding', () => {
    return store.store;
});
electron_1.ipcMain.handle('rclone-list-remotes', async () => {
    try {
        const remotes = await rcloneService.listRemotes();
        return { success: true, remotes };
    }
    catch (error) {
        return { success: false, error: error.message };
    }
});
electron_1.ipcMain.handle('rclone-test-connection', async (_event, remoteName) => {
    try {
        const connected = await rcloneService.testConnection(remoteName);
        return { success: true, connected };
    }
    catch (error) {
        return { success: false, error: error.message };
    }
});
electron_1.ipcMain.handle('rclone-sync-to-remote', async (_event, options) => {
    try {
        const output = await rcloneService.syncToRemote(options);
        return { success: true, output };
    }
    catch (error) {
        return { success: false, error: error.message };
    }
});
electron_1.ipcMain.handle('rclone-sync-from-remote', async (_event, options) => {
    try {
        const output = await rcloneService.syncFromRemote(options);
        return { success: true, output };
    }
    catch (error) {
        return { success: false, error: error.message };
    }
});
electron_1.ipcMain.handle('rclone-copy-to-remote', async (_event, options) => {
    try {
        const output = await rcloneService.copyToRemote(options);
        return { success: true, output };
    }
    catch (error) {
        return { success: false, error: error.message };
    }
});
electron_1.ipcMain.handle('rclone-copy-from-remote', async (_event, options) => {
    try {
        const output = await rcloneService.copyFromRemote(options);
        return { success: true, output };
    }
    catch (error) {
        return { success: false, error: error.message };
    }
});
electron_1.ipcMain.handle('server-set-config', async (_event, config) => {
    // Find jar file if not provided
    if (!config.jarPath && config.workingDirectory) {
        try {
            const entries = await (0, promises_1.readdir)(config.workingDirectory, { withFileTypes: true });
            const jarEntry = entries.find(entry => entry.isFile() && entry.name.toLowerCase().endsWith('.jar'));
            if (jarEntry) {
                config.jarPath = (0, path_1.join)(config.workingDirectory, jarEntry.name);
            }
        }
        catch (error) {
            console.error('Failed to find jar file:', error);
        }
    }
    minecraftServer.setConfig(config);
    return true;
});
electron_1.ipcMain.handle('server-get-status', () => {
    return minecraftServer.getStatus();
});
electron_1.ipcMain.handle('server-start', async () => {
    try {
        await minecraftServer.startServer();
        return { success: true };
    }
    catch (error) {
        return { success: false, error: error.message };
    }
});
electron_1.ipcMain.handle('server-stop', async () => {
    try {
        await minecraftServer.stopServer();
        return { success: true };
    }
    catch (error) {
        return { success: false, error: error.message };
    }
});
electron_1.ipcMain.handle('server-send-command', (_event, command) => {
    try {
        minecraftServer.sendCommand(command);
        return { success: true };
    }
    catch (error) {
        return { success: false, error: error.message };
    }
});
electron_1.ipcMain.handle('server-get-logs', () => {
    return minecraftServer.getLogs();
});
electron_1.ipcMain.handle('tunnel-set-config', (_event, config) => {
    playitService.setConfig(config);
    return true;
});
electron_1.ipcMain.handle('tunnel-get-status', () => {
    return playitService.getStatus();
});
electron_1.ipcMain.handle('tunnel-start', async () => {
    try {
        await playitService.startTunnel();
        return { success: true };
    }
    catch (error) {
        return { success: false, error: error.message };
    }
});
electron_1.ipcMain.handle('tunnel-stop', async () => {
    try {
        await playitService.stopTunnel();
        return { success: true };
    }
    catch (error) {
        return { success: false, error: error.message };
    }
});
electron_1.ipcMain.handle('get-app-logs', () => {
    return logger.getLogs();
});
electron_1.ipcMain.handle('clear-app-logs', () => {
    logger.clearLogs();
    return true;
});
electron_1.ipcMain.handle('backup-create', async (_event, options) => {
    return backupService.createBackup(options);
});
electron_1.ipcMain.handle('backup-restore', async (_event, backupName, targetPath) => {
    return backupService.restoreBackup(backupName, targetPath);
});
electron_1.ipcMain.handle('backup-list', async () => {
    return backupService.listBackups();
});
electron_1.ipcMain.handle('backup-delete', async (_event, backupName) => {
    return backupService.deleteBackup(backupName);
});
