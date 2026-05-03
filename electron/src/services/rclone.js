"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.rcloneService = exports.RcloneService = void 0;
const child_process_1 = require("child_process");
const util_1 = require("util");
const execAsync = (0, util_1.promisify)(child_process_1.exec);
class RcloneService {
    constructor(configPath) {
        this.configPath = configPath;
    }
    async runCommand(command) {
        const env = { ...process.env };
        if (this.configPath) {
            env.RCLONE_CONFIG = this.configPath;
        }
        try {
            return await execAsync(command, { env });
        }
        catch (error) {
            throw new Error(`rclone command failed: ${error.message}`);
        }
    }
    async listRemotes() {
        const { stdout } = await this.runCommand('rclone listremotes');
        return stdout.trim().split('\n').filter(line => line.trim());
    }
    async testConnection(remoteName) {
        try {
            await this.runCommand(`rclone ls ${remoteName}:`);
            return true;
        }
        catch {
            return false;
        }
    }
    async syncToRemote(options) {
        const { remotePath, localPath, dryRun = false, verbose = false } = options;
        let command = `rclone sync "${localPath}" "${remotePath}"`;
        if (dryRun)
            command += ' --dry-run';
        if (verbose)
            command += ' --verbose';
        const result = await this.runCommand(command);
        return result.stdout + result.stderr;
    }
    async syncFromRemote(options) {
        const { remotePath, localPath, dryRun = false, verbose = false } = options;
        let command = `rclone sync "${remotePath}" "${localPath}"`;
        if (dryRun)
            command += ' --dry-run';
        if (verbose)
            command += ' --verbose';
        const result = await this.runCommand(command);
        return result.stdout + result.stderr;
    }
    async copyToRemote(options) {
        const { remotePath, localPath, dryRun = false, verbose = false } = options;
        let command = `rclone copy "${localPath}" "${remotePath}"`;
        if (dryRun)
            command += ' --dry-run';
        if (verbose)
            command += ' --verbose';
        const result = await this.runCommand(command);
        return result.stdout + result.stderr;
    }
    async copyFromRemote(options) {
        const { remotePath, localPath, dryRun = false, verbose = false } = options;
        let command = `rclone copy "${remotePath}" "${localPath}"`;
        if (dryRun)
            command += ' --dry-run';
        if (verbose)
            command += ' --verbose';
        const result = await this.runCommand(command);
        return result.stdout + result.stderr;
    }
    async createConfig(config) {
        // This is a simplified example. In practice, rclone config create requires interactive input.
        // For automation, you might need to use rclone config create with --config and pre-set values.
        // This is complex and may require storing config in a file or using rclone's non-interactive mode.
        // For now, assume config is managed externally or via rclone commands.
        // You could implement config creation by writing to the config file directly.
        throw new Error('Config creation not implemented. Please configure rclone manually.');
    }
    async getConfig(remoteName) {
        try {
            const { stdout } = await this.runCommand(`rclone config show ${remoteName}`);
            // Parse the output to extract config
            // This is simplistic; real parsing would be more complex
            const lines = stdout.split('\n');
            const config = { remoteName };
            for (const line of lines) {
                const [key, value] = line.split('=');
                if (key && value) {
                    config[key.trim()] = value.trim();
                }
            }
            return config;
        }
        catch {
            return null;
        }
    }
}
exports.RcloneService = RcloneService;
exports.rcloneService = new RcloneService();
