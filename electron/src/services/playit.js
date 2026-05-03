"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.playitService = exports.PlayitService = void 0;
const child_process_1 = require("child_process");
const events_1 = require("events");
class PlayitService extends events_1.EventEmitter {
    constructor() {
        super();
        this.process = null;
        this.config = null;
        this.tunnelUrl = null;
    }
    setConfig(config) {
        this.config = config;
    }
    getStatus() {
        return {
            running: this.process !== null && !this.process.killed,
            url: this.tunnelUrl || undefined,
            port: this.config?.port,
            pid: this.process?.pid
        };
    }
    async startTunnel() {
        if (!this.config) {
            throw new Error('Tunnel config not set');
        }
        if (this.process && !this.process.killed) {
            throw new Error('Tunnel is already running');
        }
        const args = ['--port', this.config.port.toString()];
        if (this.config.claimCode) {
            args.push('--claim', this.config.claimCode);
        }
        this.process = (0, child_process_1.spawn)('playit', args, {
            stdio: ['pipe', 'pipe', 'pipe']
        });
        let urlFound = false;
        this.process.stdout?.on('data', (data) => {
            const output = data.toString();
            console.log('Playit output:', output);
            // Look for tunnel URL in output
            const urlMatch = output.match(/https:\/\/[^\s]+/);
            if (urlMatch && !urlFound) {
                this.tunnelUrl = urlMatch[0];
                urlFound = true;
                this.emit('tunnel-ready', this.tunnelUrl);
            }
            this.emit('log', output);
        });
        this.process.stderr?.on('data', (data) => {
            const error = data.toString();
            console.error('Playit error:', error);
            this.emit('log', error);
        });
        this.process.on('close', (code) => {
            console.log(`Playit stopped with code ${code}`);
            this.emit('stopped', code);
            this.process = null;
            this.tunnelUrl = null;
        });
        this.process.on('error', (error) => {
            console.error('Playit process error:', error);
            this.emit('error', error);
        });
        this.emit('started');
    }
    async stopTunnel() {
        if (!this.process || this.process.killed) {
            throw new Error('Tunnel is not running');
        }
        this.process.kill('SIGTERM');
        return new Promise((resolve) => {
            const timeout = setTimeout(() => {
                if (this.process && !this.process.killed) {
                    this.process.kill('SIGKILL');
                }
                resolve();
            }, 5000);
            this.process?.on('close', () => {
                clearTimeout(timeout);
                resolve();
            });
        });
    }
    destroy() {
        if (this.process && !this.process.killed) {
            this.process.kill('SIGKILL');
        }
        this.removeAllListeners();
    }
}
exports.PlayitService = PlayitService;
exports.playitService = new PlayitService();
