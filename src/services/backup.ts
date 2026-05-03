import { join, dirname } from 'path'
import { mkdir, copyFile, readdir, stat, rm } from 'fs/promises'
import { existsSync } from 'fs'
import { app } from 'electron'

export interface BackupOptions {
  sourcePath: string
  backupName?: string
  includeWorld?: boolean
  includePlugins?: boolean
  includeConfig?: boolean
}

export class BackupService {
  private backupDir: string

  constructor() {
    this.backupDir = join(app.getPath('userData'), 'backups')
    this.ensureBackupDirectory()
  }

  private async ensureBackupDirectory() {
    try {
      await mkdir(this.backupDir, { recursive: true })
    } catch (error) {
      console.error('Failed to create backup directory:', error)
    }
  }

  async createBackup(options: BackupOptions): Promise<{ success: boolean; backupPath?: string; error?: string }> {
    try {
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-')
      const backupName = options.backupName || `backup-${timestamp}`
      const backupPath = join(this.backupDir, backupName)

      await mkdir(backupPath, { recursive: true })

      const sourcePath = options.sourcePath

      // Copy world data
      if (options.includeWorld) {
        const worldPath = join(sourcePath, 'world')
        if (existsSync(worldPath)) {
          await this.copyDirectory(worldPath, join(backupPath, 'world'))
        }
      }

      // Copy plugins
      if (options.includePlugins) {
        const pluginsPath = join(sourcePath, 'plugins')
        if (existsSync(pluginsPath)) {
          await this.copyDirectory(pluginsPath, join(backupPath, 'plugins'))
        }
      }

      // Copy config files
      if (options.includeConfig) {
        const configFiles = ['server.properties', 'bukkit.yml', 'spigot.yml', 'paper.yml', 'eula.txt']
        for (const file of configFiles) {
          const filePath = join(sourcePath, file)
          if (existsSync(filePath)) {
            await copyFile(filePath, join(backupPath, file))
          }
        }
      }

      return { success: true, backupPath }
    } catch (error: any) {
      return { success: false, error: error.message }
    }
  }

  async restoreBackup(backupName: string, targetPath: string): Promise<{ success: boolean; error?: string }> {
    try {
      const backupPath = join(this.backupDir, backupName)

      if (!existsSync(backupPath)) {
        return { success: false, error: 'Backup not found' }
      }

      // Copy world data
      const worldBackupPath = join(backupPath, 'world')
      if (existsSync(worldBackupPath)) {
        await this.copyDirectory(worldBackupPath, join(targetPath, 'world'))
      }

      // Copy plugins
      const pluginsBackupPath = join(backupPath, 'plugins')
      if (existsSync(pluginsBackupPath)) {
        await this.copyDirectory(pluginsBackupPath, join(targetPath, 'plugins'))
      }

      // Copy config files
      const configFiles = ['server.properties', 'bukkit.yml', 'spigot.yml', 'paper.yml', 'eula.txt']
      for (const file of configFiles) {
        const backupFilePath = join(backupPath, file)
        if (existsSync(backupFilePath)) {
          await copyFile(backupFilePath, join(targetPath, file))
        }
      }

      return { success: true }
    } catch (error: any) {
      return { success: false, error: error.message }
    }
  }

  async listBackups(): Promise<string[]> {
    try {
      if (!existsSync(this.backupDir)) {
        return []
      }
      const entries = await readdir(this.backupDir, { withFileTypes: true })
      return entries
        .filter(entry => entry.isDirectory())
        .map(entry => entry.name)
        .sort()
        .reverse() // Most recent first
    } catch (error) {
      console.error('Failed to list backups:', error)
      return []
    }
  }

  async deleteBackup(backupName: string): Promise<{ success: boolean; error?: string }> {
    try {
      const backupPath = join(this.backupDir, backupName)
      await rm(backupPath, { recursive: true, force: true })
      return { success: true }
    } catch (error: any) {
      return { success: false, error: error.message }
    }
  }

  private async copyDirectory(source: string, target: string): Promise<void> {
    await mkdir(target, { recursive: true })
    const entries = await readdir(source, { withFileTypes: true })

    for (const entry of entries) {
      const sourcePath = join(source, entry.name)
      const targetPath = join(target, entry.name)

      if (entry.isDirectory()) {
        await this.copyDirectory(sourcePath, targetPath)
      } else {
        await copyFile(sourcePath, targetPath)
      }
    }
  }
}

export const backupService = new BackupService()