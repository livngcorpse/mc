"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.logger = exports.Logger = void 0;
const promises_1 = require("fs/promises");
const path_1 = require("path");
const electron_1 = require("electron");
class Logger {
    constructor() {
        this.logs = [];
        this.maxLogs = 1000;
        const logDir = (0, path_1.join)(electron_1.app.getPath('userData'), 'logs');
        this.logFile = (0, path_1.join)(logDir, 'app.log');
        this.ensureLogDirectory(logDir);
    }
    async ensureLogDirectory(logDir) {
        try {
            await (0, promises_1.mkdir)(logDir, { recursive: true });
        }
        catch (error) {
            console.error('Failed to create log directory:', error);
        }
    }
    async info(message, context) {
        await this.log('info', message, context);
    }
    async warn(message, context) {
        await this.log('warn', message, context);
    }
    async error(message, context) {
        await this.log('error', message, context);
    }
    async log(level, message, context) {
        const entry = {
            timestamp: new Date().toISOString(),
            level,
            message,
            context
        };
        // Add to memory logs
        this.logs.push(entry);
        if (this.logs.length > this.maxLogs) {
            this.logs.shift();
        }
        // Write to file
        try {
            const logLine = `[${entry.timestamp}] ${level.toUpperCase()}: ${entry.message}${entry.context ? ` (${entry.context})` : ''}\n`;
            await (0, promises_1.appendFile)(this.logFile, logLine);
        }
        catch (error) {
            console.error('Failed to write to log file:', error);
        }
        // Also log to console
        console.log(`[${level.toUpperCase()}] ${message}`);
    }
    getLogs() {
        return [...this.logs];
    }
    getRecentLogs(count = 50) {
        return this.logs.slice(-count);
    }
    clearLogs() {
        this.logs = [];
    }
}
exports.Logger = Logger;
exports.logger = new Logger();
