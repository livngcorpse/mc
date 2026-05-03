"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.minecraftServer = exports.MinecraftServerService = void 0;
const child_process_1 = require("child_process");
const events_1 = require("events");
class MinecraftServerService extends events_1.EventEmitter {
    constructor() {
        super();
        this.process = null;
        this.config = null;
        this.logs = [];
        this.maxLogs = 1000;
        this.startTime = null;
    }
    setConfig(config) {
        this.config = config;
    }
    getStatus() {
        return {
            running: this.process !== null && !this.process.killed,
            pid: this.process?.pid,
            startTime: this.startTime || undefined,
            lastLog: this.logs[this.logs.length - 1]
        };
    }
    async startServer() {
        if (!this.config) {
            throw new Error('Server config not set');
        }
        if (this.process && !this.process.killed) {
            throw new Error('Server is already running');
        }
        const { jarPath, workingDirectory, memory, additionalArgs = [] } = this.config;
        if (!jarPath) {
            throw new Error('Jar path not found');
        }
        const args = [
            `-Xmx${memory}`,
            `-Xms${memory}`,
            '-jar',
            jarPath,
            'nogui',
            ...additionalArgs
        ];
        this.process = (0, child_process_1.spawn)('java', args, {
            cwd: workingDirectory,
            stdio: ['pipe', 'pipe', 'pipe']
        });
        this.startTime = new Date();
        this.process.stdout?.on('data', (data) => {
            const log = data.toString();
            this.addLog(log);
            this.emit('log', log);
        });
        this.process.stderr?.on('data', (data) => {
            const log = data.toString();
            this.addLog(log);
            this.emit('log', log);
        });
        this.process.on('close', (code) => {
            this.addLog(`Server stopped with code ${code}`);
            this.emit('stopped', code);
            this.process = null;
            this.startTime = null;
        });
        this.process.on('error', (error) => {
            this.addLog(`Server error: ${error.message}`);
            this.emit('error', error);
        });
        this.emit('started');
    }
    async stopServer() {
        if (!this.process || this.process.killed) {
            throw new Error('Server is not running');
        }
        // Send stop command to server
        this.process.stdin?.write('stop\n');
        // Wait for process to exit, or force kill after timeout
        return new Promise((resolve, reject) => {
            const timeout = setTimeout(() => {
                this.process?.kill('SIGKILL');
                resolve();
            }, 30000); // 30 seconds
            this.process?.on('close', () => {
                clearTimeout(timeout);
                resolve();
            });
            this.process?.on('error', reject);
        });
    }
    sendCommand(command) {
        if (!this.process || this.process.killed) {
            throw new Error('Server is not running');
        }
        this.process.stdin?.write(command + '\n');
    }
    getLogs() {
        return [...this.logs];
    }
    addLog(log) {
        this.logs.push(log.trim());
        if (this.logs.length > this.maxLogs) {
            this.logs.shift();
        }
    }
    destroy() {
        if (this.process && !this.process.killed) {
            this.process.kill('SIGKILL');
        }
        this.removeAllListeners();
    }
}
exports.MinecraftServerService = MinecraftServerService;
exports.minecraftServer = new MinecraftServerService();
