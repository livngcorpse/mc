import { FirebaseApp, FirebaseOptions, getApp, getApps, initializeApp } from 'firebase/app'
import { child, Database, get, getDatabase, onValue, ref, set, update } from 'firebase/database'
import inviteFirebaseConfig from '../config/inviteFirebase'

export interface TeamData {
  currentHost: string
  status: 'online' | 'offline'
  address: string
  lastHeartbeat: number
  lastUploadTime: number
  lastHost: string
  versionNote: string
  inviteCode: string
  metadata?: TeamMetadata
}

export interface TeamMetadata {
  version: string
  lastUpload: string
  changelog?: string[]
  serverProperties?: Record<string, any>
}

export interface VersionInfo {
  local: string
  remote: string
  isOutdated: boolean
}

export interface InviteRecord {
  teamId: string
  firebaseConfig: FirebaseOptions
  createdAt: number
}

export class FirebaseService {
  private app?: FirebaseApp
  private db?: Database
  private inviteApp?: FirebaseApp
  private inviteDb?: Database
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null

  private getOrInitializeApp(config: FirebaseOptions, name?: string) {
    const existingApp = getApps().find((app) => app.name === name || app.options.projectId === config.projectId)
    if (existingApp) {
      return existingApp
    }
    return initializeApp(config, name)
  }

  initialize(config: FirebaseOptions) {
    this.app = this.getOrInitializeApp(config, 'main')
    this.db = getDatabase(this.app)
  }

  initInviteBackend() {
    const valid = Boolean(inviteFirebaseConfig.databaseURL && !inviteFirebaseConfig.databaseURL.includes('REPLACE_ME'))
    if (!valid) {
      throw new Error('Invite backend Firebase config is not configured. Update src/config/inviteFirebase.ts with a valid Firebase project.')
    }
    this.inviteApp = this.getOrInitializeApp(inviteFirebaseConfig, 'invite-backend')
    this.inviteDb = getDatabase(this.inviteApp)
  }

  async createTeam(teamId: string, creator: string, inviteCode: string) {
    if (!this.db) {
      throw new Error('Firebase has not been initialized for team creation.')
    }

    const teamRef = ref(this.db, `teams/${teamId}`)
    await set(teamRef, {
      currentHost: '',
      status: 'offline',
      address: '',
      lastHeartbeat: 0,
      lastUploadTime: 0,
      lastHost: creator,
      versionNote: 'Initial setup',
      inviteCode
    })
  }

  async createInvite(inviteCode: string, teamId: string, firebaseConfig: FirebaseOptions) {
    if (!this.inviteDb) {
      throw new Error('Invite backend has not been initialized.')
    }

    const inviteRef = ref(this.inviteDb, `invites/${inviteCode}`)
    await set(inviteRef, {
      teamId,
      firebaseConfig,
      createdAt: Date.now()
    })
  }

  async fetchInvite(inviteCode: string): Promise<InviteRecord | null> {
    if (!this.inviteDb) {
      throw new Error('Invite backend has not been initialized.')
    }

    const inviteRef = child(ref(this.inviteDb), `invites/${inviteCode}`)
    const snapshot = await get(inviteRef)
    if (!snapshot.exists()) {
      return null
    }

    return snapshot.val() as InviteRecord
  }

  async getTeam(teamId: string): Promise<TeamData | null> {
    if (!this.db) {
      throw new Error('Firebase has not been initialized.')
    }

    const teamRef = child(ref(this.db), `teams/${teamId}`)
    const snapshot = await get(teamRef)
    if (!snapshot.exists()) {
      return null
    }

    return snapshot.val() as TeamData
  }

  listenTeamStatus(teamId: string, callback: (value: TeamData | null) => void) {
    if (!this.db) {
      throw new Error('Firebase has not been initialized.')
    }

    const teamRef = ref(this.db, `teams/${teamId}`)
    return onValue(teamRef, (snapshot) => {
      callback(snapshot.exists() ? (snapshot.val() as TeamData) : null)
    })
  }

  async updateTeamFields(teamId: string, data: Partial<TeamData>) {
    if (!this.db) {
      throw new Error('Firebase has not been initialized.')
    }

    const teamRef = ref(this.db, `teams/${teamId}`)
    await update(teamRef, data)
  }

  async startHeartbeat(teamId: string, hostName: string) {
    if (!this.db) {
      throw new Error('Firebase has not been initialized.')
    }

    await this.updateTeamFields(teamId, {
      currentHost: hostName,
      status: 'online',
      lastHeartbeat: Date.now(),
      lastHost: hostName
    })

    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer)
    }

    this.heartbeatTimer = setInterval(async () => {
      await this.updateTeamFields(teamId, {
        currentHost: hostName,
        status: 'online',
        lastHeartbeat: Date.now(),
        lastHost: hostName
      })
    }, 25000)
  }

  async stopHeartbeat(teamId: string) {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer)
      this.heartbeatTimer = null
    }

    await this.updateTeamFields(teamId, {
      status: 'offline',
      currentHost: '',
      address: '',
      lastHeartbeat: Date.now()
    })
  }

  async cleanupStaleHost(teamId: string) {
    const team = await this.getTeam(teamId)
    if (!team) {
      return
    }

    const stale = team.status === 'online' && Date.now() - team.lastHeartbeat > 120000
    if (stale) {
      await this.updateTeamFields(teamId, {
        status: 'offline',
        currentHost: '',
        address: '',
        lastHeartbeat: Date.now()
      })
    }
  }

  async updateMetadata(teamId: string, metadata: TeamMetadata) {
    if (!this.db) {
      throw new Error('Firebase has not been initialized.')
    }

    const metadataRef = ref(this.db, `teams/${teamId}/metadata`)
    await set(metadataRef, metadata)
  }

  async getMetadata(teamId: string): Promise<TeamMetadata | null> {
    if (!this.db) {
      throw new Error('Firebase has not been initialized.')
    }

    const metadataRef = child(ref(this.db), `teams/${teamId}/metadata`)
    const snapshot = await get(metadataRef)
    return snapshot.exists() ? snapshot.val() as TeamMetadata : null
  }

  async compareVersions(teamId: string, localVersion: string): Promise<VersionInfo> {
    const metadata = await this.getMetadata(teamId)
    const remoteVersion = metadata?.version || '0.0.0'

    // Simple version comparison (assumes semantic versioning)
    const isOutdated = this.isVersionOutdated(localVersion, remoteVersion)

    return {
      local: localVersion,
      remote: remoteVersion,
      isOutdated
    }
  }

  private isVersionOutdated(local: string, remote: string): boolean {
    const localParts = local.split('.').map(Number)
    const remoteParts = remote.split('.').map(Number)

    for (let i = 0; i < Math.max(localParts.length, remoteParts.length); i++) {
      const localPart = localParts[i] || 0
      const remotePart = remoteParts[i] || 0

      if (localPart < remotePart) return true
      if (localPart > remotePart) return false
    }

    return false
  }

  async checkHostClaim(teamId: string, username: string): Promise<{ canClaim: boolean; reason?: string }> {
    const team = await this.getTeam(teamId)
    if (!team) {
      return { canClaim: true }
    }

    if (team.status === 'online') {
      if (team.currentHost === username) {
        return { canClaim: true }
      }
      return { canClaim: false, reason: `Another user (${team.currentHost}) is currently hosting` }
    }

    return { canClaim: true }
  }

  async claimHost(teamId: string, username: string): Promise<boolean> {
    const claimCheck = await this.checkHostClaim(teamId, username)
    if (!claimCheck.canClaim) {
      return false
    }

    await this.updateTeamFields(teamId, {
      currentHost: username,
      status: 'online',
      lastHeartbeat: Date.now(),
      lastHost: username
    })

    return true
  }

  async updateTunnelAddress(teamId: string, address: string) {
    await this.updateTeamFields(teamId, { address })
  }

  async updateVersionAndChangelog(teamId: string, version: string, changelog: string[]) {
    const metadata = await this.getMetadata(teamId)
    const updated: TeamMetadata = {
      ...metadata,
      version,
      changelog,
      lastUpload: new Date().toISOString()
    }
    await this.updateMetadata(teamId, updated)
  }


  export const firebaseService = new FirebaseService()
