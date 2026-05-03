import { spawn, ChildProcess } from 'child_process'
import { EventEmitter } from 'events'

export interface ServerConfig {
  jarPath?: string
  workingDirectory: string
  memory: string // e.g., '2G'
  additionalArgs?: string[]
}

export interface ServerStatus {
  running: boolean
  pid?: number
  startTime?: Date
  lastLog?: string
}

export class MinecraftServerService extends EventEmitter {
  private process: ChildProcess | null = null
  private config: ServerConfig | null = null
  private logs: string[] = []
  private maxLogs = 1000
  private startTime: Date | null = null

  constructor() {
    super()
  }

  setConfig(config: ServerConfig) {
    this.config = config
  }

  getStatus(): ServerStatus {
    return {
      running: this.process !== null && !this.process.killed,
      pid: this.process?.pid,
      startTime: this.startTime || undefined,
      lastLog: this.logs[this.logs.length - 1]
    }
  }

  async startServer(): Promise<void> {
    if (!this.config) {
      throw new Error('Server config not set')
    }

    if (this.process && !this.process.killed) {
      throw new Error('Server is already running')
    }

    const { jarPath, workingDirectory, memory, additionalArgs = [] } = this.config

    if (!jarPath) {
      throw new Error('Jar path not found')
    }

    const args = [
      `-Xmx${memory}`,
      `-Xms${memory}`,
      '-jar',
      jarPath,
      'nogui',
      ...additionalArgs
    ]

    this.process = spawn('java', args, {
      cwd: workingDirectory,
      stdio: ['pipe', 'pipe', 'pipe']
    })

    this.startTime = new Date()

    this.process.stdout?.on('data', (data) => {
      const log = data.toString()
      this.addLog(log)
      this.emit('log', log)
    })

    this.process.stderr?.on('data', (data) => {
      const log = data.toString()
      this.addLog(log)
      this.emit('log', log)
    })

    this.process.on('close', (code) => {
      this.addLog(`Server stopped with code ${code}`)
      this.emit('stopped', code)
      this.process = null
      this.startTime = null
    })

    this.process.on('error', (error) => {
      this.addLog(`Server error: ${error.message}`)
      this.emit('error', error)
    })

    this.emit('started')
  }

  async stopServer(): Promise<void> {
    if (!this.process || this.process.killed) {
      throw new Error('Server is not running')
    }

    // Send stop command to server
    this.process.stdin?.write('stop\n')

    // Wait for process to exit, or force kill after timeout
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        this.process?.kill('SIGKILL')
        resolve()
      }, 30000) // 30 seconds

      this.process?.on('close', () => {
        clearTimeout(timeout)
        resolve()
      })

      this.process?.on('error', reject)
    })
  }

  sendCommand(command: string): void {
    if (!this.process || this.process.killed) {
      throw new Error('Server is not running')
    }

    this.process.stdin?.write(command + '\n')
  }

  getLogs(): string[] {
    return [...this.logs]
  }

  private addLog(log: string): void {
    this.logs.push(log.trim())
    if (this.logs.length > this.maxLogs) {
      this.logs.shift()
    }
  }

  destroy(): void {
    if (this.process && !this.process.killed) {
      this.process.kill('SIGKILL')
    }
    this.removeAllListeners()
  }
}

export const minecraftServer = new MinecraftServerService()