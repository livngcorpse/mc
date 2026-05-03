"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.backupService = exports.BackupService = void 0;
const path_1 = require("path");
const promises_1 = require("fs/promises");
const fs_1 = require("fs");
const electron_1 = require("electron");
class BackupService {
    constructor() {
        this.backupDir = (0, path_1.join)(electron_1.app.getPath('userData'), 'backups');
        this.ensureBackupDirectory();
    }
    async ensureBackupDirectory() {
        try {
            await (0, promises_1.mkdir)(this.backupDir, { recursive: true });
        }
        catch (error) {
            console.error('Failed to create backup directory:', error);
        }
    }
    async createBackup(options) {
        try {
            const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
            const backupName = options.backupName || `backup-${timestamp}`;
            const backupPath = (0, path_1.join)(this.backupDir, backupName);
            await (0, promises_1.mkdir)(backupPath, { recursive: true });
            const sourcePath = options.sourcePath;
            // Copy world data
            if (options.includeWorld) {
                const worldPath = (0, path_1.join)(sourcePath, 'world');
                if ((0, fs_1.existsSync)(worldPath)) {
                    await this.copyDirectory(worldPath, (0, path_1.join)(backupPath, 'world'));
                }
            }
            // Copy plugins
            if (options.includePlugins) {
                const pluginsPath = (0, path_1.join)(sourcePath, 'plugins');
                if ((0, fs_1.existsSync)(pluginsPath)) {
                    await this.copyDirectory(pluginsPath, (0, path_1.join)(backupPath, 'plugins'));
                }
            }
            // Copy config files
            if (options.includeConfig) {
                const configFiles = ['server.properties', 'bukkit.yml', 'spigot.yml', 'paper.yml', 'eula.txt'];
                for (const file of configFiles) {
                    const filePath = (0, path_1.join)(sourcePath, file);
                    if ((0, fs_1.existsSync)(filePath)) {
                        await (0, promises_1.copyFile)(filePath, (0, path_1.join)(backupPath, file));
                    }
                }
            }
            return { success: true, backupPath };
        }
        catch (error) {
            return { success: false, error: error.message };
        }
    }
    async restoreBackup(backupName, targetPath) {
        try {
            const backupPath = (0, path_1.join)(this.backupDir, backupName);
            if (!(0, fs_1.existsSync)(backupPath)) {
                return { success: false, error: 'Backup not found' };
            }
            // Copy world data
            const worldBackupPath = (0, path_1.join)(backupPath, 'world');
            if ((0, fs_1.existsSync)(worldBackupPath)) {
                await this.copyDirectory(worldBackupPath, (0, path_1.join)(targetPath, 'world'));
            }
            // Copy plugins
            const pluginsBackupPath = (0, path_1.join)(backupPath, 'plugins');
            if ((0, fs_1.existsSync)(pluginsBackupPath)) {
                await this.copyDirectory(pluginsBackupPath, (0, path_1.join)(targetPath, 'plugins'));
            }
            // Copy config files
            const configFiles = ['server.properties', 'bukkit.yml', 'spigot.yml', 'paper.yml', 'eula.txt'];
            for (const file of configFiles) {
                const backupFilePath = (0, path_1.join)(backupPath, file);
                if ((0, fs_1.existsSync)(backupFilePath)) {
                    await (0, promises_1.copyFile)(backupFilePath, (0, path_1.join)(targetPath, file));
                }
            }
            return { success: true };
        }
        catch (error) {
            return { success: false, error: error.message };
        }
    }
    async listBackups() {
        try {
            if (!(0, fs_1.existsSync)(this.backupDir)) {
                return [];
            }
            const entries = await (0, promises_1.readdir)(this.backupDir, { withFileTypes: true });
            return entries
                .filter(entry => entry.isDirectory())
                .map(entry => entry.name)
                .sort()
                .reverse(); // Most recent first
        }
        catch (error) {
            console.error('Failed to list backups:', error);
            return [];
        }
    }
    async deleteBackup(backupName) {
        try {
            const backupPath = (0, path_1.join)(this.backupDir, backupName);
            await (0, promises_1.rm)(backupPath, { recursive: true, force: true });
            return { success: true };
        }
        catch (error) {
            return { success: false, error: error.message };
        }
    }
    async copyDirectory(source, target) {
        await (0, promises_1.mkdir)(target, { recursive: true });
        const entries = await (0, promises_1.readdir)(source, { withFileTypes: true });
        for (const entry of entries) {
            const sourcePath = (0, path_1.join)(source, entry.name);
            const targetPath = (0, path_1.join)(target, entry.name);
            if (entry.isDirectory()) {
                await this.copyDirectory(sourcePath, targetPath);
            }
            else {
                await (0, promises_1.copyFile)(sourcePath, targetPath);
            }
        }
    }
}
exports.BackupService = BackupService;
exports.backupService = new BackupService();
