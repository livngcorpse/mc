import { appendFile, mkdir } from 'fs/promises'
import { join } from 'path'
import { app } from 'electron'

export interface LogEntry {
  timestamp: string
  level: 'info' | 'warn' | 'error'
  message: string
  context?: string
}

export class Logger {
  private logFile: string
  private logs: LogEntry[] = []
  private maxLogs = 1000

  constructor() {
    const logDir = join(app.getPath('userData'), 'logs')
    this.logFile = join(logDir, 'app.log')
    this.ensureLogDirectory(logDir)
  }

  private async ensureLogDirectory(logDir: string) {
    try {
      await mkdir(logDir, { recursive: true })
    } catch (error) {
      console.error('Failed to create log directory:', error)
    }
  }

  async info(message: string, context?: string) {
    await this.log('info', message, context)
  }

  async warn(message: string, context?: string) {
    await this.log('warn', message, context)
  }

  async error(message: string, context?: string) {
    await this.log('error', message, context)
  }

  private async log(level: 'info' | 'warn' | 'error', message: string, context?: string) {
    const entry: LogEntry = {
      timestamp: new Date().toISOString(),
      level,
      message,
      context
    }

    // Add to memory logs
    this.logs.push(entry)
    if (this.logs.length > this.maxLogs) {
      this.logs.shift()
    }

    // Write to file
    try {
      const logLine = `[${entry.timestamp}] ${level.toUpperCase()}: ${entry.message}${entry.context ? ` (${entry.context})` : ''}\n`
      await appendFile(this.logFile, logLine)
    } catch (error) {
      console.error('Failed to write to log file:', error)
    }

    // Also log to console
    console.log(`[${level.toUpperCase()}] ${message}`)
  }

  getLogs(): LogEntry[] {
    return [...this.logs]
  }

  getRecentLogs(count: number = 50): LogEntry[] {
    return this.logs.slice(-count)
  }

  clearLogs() {
    this.logs = []
  }
}

export const logger = new Logger()