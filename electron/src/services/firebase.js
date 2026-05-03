"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.firebaseService = exports.FirebaseService = void 0;
const app_1 = require("firebase/app");
const database_1 = require("firebase/database");
const inviteFirebase_1 = __importDefault(require("../config/inviteFirebase"));
class FirebaseService {
    constructor() {
        this.heartbeatTimer = null;
    }
    getOrInitializeApp(config, name) {
        const existingApp = (0, app_1.getApps)().find((app) => app.name === name || app.options.projectId === config.projectId);
        if (existingApp) {
            return existingApp;
        }
        return (0, app_1.initializeApp)(config, name);
    }
    initialize(config) {
        this.app = this.getOrInitializeApp(config, 'main');
        this.db = (0, database_1.getDatabase)(this.app);
    }
    initInviteBackend() {
        const valid = Boolean(inviteFirebase_1.default.databaseURL && !inviteFirebase_1.default.databaseURL.includes('REPLACE_ME'));
        if (!valid) {
            throw new Error('Invite backend Firebase config is not configured. Update src/config/inviteFirebase.ts with a valid Firebase project.');
        }
        this.inviteApp = this.getOrInitializeApp(inviteFirebase_1.default, 'invite-backend');
        this.inviteDb = (0, database_1.getDatabase)(this.inviteApp);
    }
    async createTeam(teamId, creator, inviteCode) {
        if (!this.db) {
            throw new Error('Firebase has not been initialized for team creation.');
        }
        const teamRef = (0, database_1.ref)(this.db, `teams/${teamId}`);
        await (0, database_1.set)(teamRef, {
            currentHost: '',
            status: 'offline',
            address: '',
            lastHeartbeat: 0,
            lastUploadTime: 0,
            lastHost: creator,
            versionNote: 'Initial setup',
            inviteCode
        });
    }
    async createInvite(inviteCode, teamId, firebaseConfig) {
        if (!this.inviteDb) {
            throw new Error('Invite backend has not been initialized.');
        }
        const inviteRef = (0, database_1.ref)(this.inviteDb, `invites/${inviteCode}`);
        await (0, database_1.set)(inviteRef, {
            teamId,
            firebaseConfig,
            createdAt: Date.now()
        });
    }
    async fetchInvite(inviteCode) {
        if (!this.inviteDb) {
            throw new Error('Invite backend has not been initialized.');
        }
        const inviteRef = (0, database_1.child)((0, database_1.ref)(this.inviteDb), `invites/${inviteCode}`);
        const snapshot = await (0, database_1.get)(inviteRef);
        if (!snapshot.exists()) {
            return null;
        }
        return snapshot.val();
    }
    async getTeam(teamId) {
        if (!this.db) {
            throw new Error('Firebase has not been initialized.');
        }
        const teamRef = (0, database_1.child)((0, database_1.ref)(this.db), `teams/${teamId}`);
        const snapshot = await (0, database_1.get)(teamRef);
        if (!snapshot.exists()) {
            return null;
        }
        return snapshot.val();
    }
    listenTeamStatus(teamId, callback) {
        if (!this.db) {
            throw new Error('Firebase has not been initialized.');
        }
        const teamRef = (0, database_1.ref)(this.db, `teams/${teamId}`);
        return (0, database_1.onValue)(teamRef, (snapshot) => {
            callback(snapshot.exists() ? snapshot.val() : null);
        });
    }
    async updateTeamFields(teamId, data) {
        if (!this.db) {
            throw new Error('Firebase has not been initialized.');
        }
        const teamRef = (0, database_1.ref)(this.db, `teams/${teamId}`);
        await (0, database_1.update)(teamRef, data);
    }
    async startHeartbeat(teamId, hostName) {
        if (!this.db) {
            throw new Error('Firebase has not been initialized.');
        }
        await this.updateTeamFields(teamId, {
            currentHost: hostName,
            status: 'online',
            lastHeartbeat: Date.now(),
            lastHost: hostName
        });
        if (this.heartbeatTimer) {
            clearInterval(this.heartbeatTimer);
        }
        this.heartbeatTimer = setInterval(async () => {
            await this.updateTeamFields(teamId, {
                currentHost: hostName,
                status: 'online',
                lastHeartbeat: Date.now(),
                lastHost: hostName
            });
        }, 25000);
    }
    async stopHeartbeat(teamId) {
        if (this.heartbeatTimer) {
            clearInterval(this.heartbeatTimer);
            this.heartbeatTimer = null;
        }
        await this.updateTeamFields(teamId, {
            status: 'offline',
            currentHost: '',
            address: '',
            lastHeartbeat: Date.now()
        });
    }
    async cleanupStaleHost(teamId) {
        const team = await this.getTeam(teamId);
        if (!team) {
            return;
        }
        const stale = team.status === 'online' && Date.now() - team.lastHeartbeat > 120000;
        if (stale) {
            await this.updateTeamFields(teamId, {
                status: 'offline',
                currentHost: '',
                address: '',
                lastHeartbeat: Date.now()
            });
        }
    }
    async updateMetadata(teamId, metadata) {
        if (!this.db) {
            throw new Error('Firebase has not been initialized.');
        }
        const metadataRef = (0, database_1.ref)(this.db, `teams/${teamId}/metadata`);
        await (0, database_1.set)(metadataRef, metadata);
    }
    async getMetadata(teamId) {
        if (!this.db) {
            throw new Error('Firebase has not been initialized.');
        }
        const metadataRef = (0, database_1.child)((0, database_1.ref)(this.db), `teams/${teamId}/metadata`);
        const snapshot = await (0, database_1.get)(metadataRef);
        return snapshot.exists() ? snapshot.val() : null;
    }
    async compareVersions(teamId, localVersion) {
        const metadata = await this.getMetadata(teamId);
        const remoteVersion = metadata?.version || '0.0.0';
        // Simple version comparison (assumes semantic versioning)
        const isOutdated = this.isVersionOutdated(localVersion, remoteVersion);
        return {
            local: localVersion,
            remote: remoteVersion,
            isOutdated
        };
    }
    isVersionOutdated(local, remote) {
        const localParts = local.split('.').map(Number);
        const remoteParts = remote.split('.').map(Number);
        for (let i = 0; i < Math.max(localParts.length, remoteParts.length); i++) {
            const localPart = localParts[i] || 0;
            const remotePart = remoteParts[i] || 0;
            if (localPart < remotePart)
                return true;
            if (localPart > remotePart)
                return false;
        }
        return false;
    }
    async checkHostClaim(teamId, username) {
        const team = await this.getTeam(teamId);
        if (!team) {
            return { canClaim: true };
        }
        if (team.status === 'online') {
            if (team.currentHost === username) {
                return { canClaim: true };
            }
            return { canClaim: false, reason: `Another user (${team.currentHost}) is currently hosting` };
        }
        return { canClaim: true };
    }
    async claimHost(teamId, username) {
        const claimCheck = await this.checkHostClaim(teamId, username);
        if (!claimCheck.canClaim) {
            return false;
        }
        await this.updateTeamFields(teamId, {
            currentHost: username,
            status: 'online',
            lastHeartbeat: Date.now(),
            lastHost: username
        });
        return true;
    }
    async updateLastSync(teamId) {
        await this.updateTeamFields(teamId, {
            lastUploadTime: Date.now()
        });
    }
}
exports.FirebaseService = FirebaseService;
exports.firebaseService = new FirebaseService();
