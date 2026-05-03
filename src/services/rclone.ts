import { exec } from 'child_process'
import { promisify } from 'util'
import { mkdir, writeFile } from 'fs/promises'
import { join } from 'path'

const execAsync = promisify(exec)

export interface RcloneConfig {
  remoteName: string
  remoteType: string // e.g., 'drive'
  clientId?: string
  clientSecret?: string
  token?: string
  // Add other config fields as needed
}

const RCLONE_FILTER_RULES = `+ world/**
+ plugins/**
+ config/**
+ *.properties
+ *.jar
- logs/**
- cache/**
- crash-reports/**
- *.log
- session.lock
- *.tmp
- *.temp
- *`

export interface SyncOptions {
  remotePath: string // e.g., 'remote:/minecraft-server'
  localPath: string
  dryRun?: boolean
  verbose?: boolean
}

export class RcloneService {
  private configPath?: string

  constructor(configPath?: string) {
    this.configPath = configPath
  }

  private async runCommand(command: string): Promise<{ stdout: string; stderr: string }> {
    const env = { ...process.env }
    if (this.configPath) {
      env.RCLONE_CONFIG = this.configPath
    }

    try {
      return await execAsync(command, { env })
    } catch (error: any) {
      throw new Error(`rclone command failed: ${error.message}`)
    }
  }

  async listRemotes(): Promise<string[]> {
    const { stdout } = await this.runCommand('rclone listremotes')
    return stdout.trim().split('\n').filter(line => line.trim())
  }

  async testConnection(remoteName: string): Promise<boolean> {
    try {
      await this.runCommand(`rclone ls ${remoteName}:`)
      return true
    } catch {
      return false
    }
  }

  private async ensureFilterFile(localPath: string): Promise<string> {
    await mkdir(localPath, { recursive: true })
    const filterPath = join(localPath, 'filters.txt')
    await writeFile(filterPath, RCLONE_FILTER_RULES, 'utf8')
    return filterPath
  }

  private buildBackupDir(remotePath: string): string {
    const remoteName = remotePath.split(':')[0]
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-')
    return `${remoteName}:backups/backup-${timestamp}`
  }

  async syncToRemote(options: SyncOptions): Promise<string> {
    const { remotePath, localPath, dryRun = false, verbose = false } = options
    const filterPath = await this.ensureFilterFile(localPath)
    const backupDir = this.buildBackupDir(remotePath)
    let command = `rclone sync "${localPath}" "${remotePath}" --filter-from "${filterPath}" --backup-dir "${backupDir}"`
    if (dryRun) command += ' --dry-run'
    if (verbose) command += ' --verbose'

    const result = await this.runCommand(command)
    return result.stdout + result.stderr
  }

  async syncFromRemote(options: SyncOptions): Promise<string> {
    const { remotePath, localPath, dryRun = false, verbose = false } = options
    const filterPath = await this.ensureFilterFile(localPath)
    let command = `rclone sync "${remotePath}" "${localPath}" --filter-from "${filterPath}"`
    if (dryRun) command += ' --dry-run'
    if (verbose) command += ' --verbose'

    const result = await this.runCommand(command)
    return result.stdout + result.stderr
  }

  async copyToRemote(options: SyncOptions): Promise<string> {
    const { remotePath, localPath, dryRun = false, verbose = false } = options
    let command = `rclone copy "${localPath}" "${remotePath}"`
    if (dryRun) command += ' --dry-run'
    if (verbose) command += ' --verbose'

    const result = await this.runCommand(command)
    return result.stdout + result.stderr
  }

  async copyFromRemote(options: SyncOptions): Promise<string> {
    const { remotePath, localPath, dryRun = false, verbose = false } = options
    let command = `rclone copy "${remotePath}" "${localPath}"`
    if (dryRun) command += ' --dry-run'
    if (verbose) command += ' --verbose'

    const result = await this.runCommand(command)
    return result.stdout + result.stderr
  }

  async createConfig(config: RcloneConfig): Promise<void> {
    // This is a simplified example. In practice, rclone config create requires interactive input.
    // For automation, you might need to use rclone config create with --config and pre-set values.
    // This is complex and may require storing config in a file or using rclone's non-interactive mode.

    // For now, assume config is managed externally or via rclone commands.
    // You could implement config creation by writing to the config file directly.

    throw new Error('Config creation not implemented. Please configure rclone manually.')
  }

  async getConfig(remoteName: string): Promise<RcloneConfig | null> {
    try {
      const { stdout } = await this.runCommand(`rclone config show ${remoteName}`)
      // Parse the output to extract config
      // This is simplistic; real parsing would be more complex
      const lines = stdout.split('\n')
      const config: any = { remoteName }
      for (const line of lines) {
        const [key, value] = line.split('=')
        if (key && value) {
          config[key.trim()] = value.trim()
        }
      }
      return config as RcloneConfig
    } catch {
      return null
    }
  }
}

export const rcloneService = new RcloneService()