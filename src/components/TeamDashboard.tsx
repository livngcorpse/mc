import { useEffect, useMemo, useState, useRef } from 'react'
import type { FirebaseOptions } from 'firebase/app'
import { firebaseService, TeamData } from '../services/firebase'
import { MetadataService } from '../services/metadata'
import BackupManager from './BackupManager'

interface TeamDashboardProps {
  firebaseConfig: FirebaseOptions
  teamId: string
  username: string
  inviteCode: string
}

const TeamDashboard = ({ firebaseConfig, teamId, username, inviteCode }: TeamDashboardProps) => {
  const [teamInfo, setTeamInfo] = useState<TeamData | null>(null)
  const [statusMessage, setStatusMessage] = useState('Connecting to Firebase...')
  const [errorMessage, setErrorMessage] = useState('')
  const [isHosting, setIsHosting] = useState(false)
  const [syncStatus, setSyncStatus] = useState('')
  const [syncError, setSyncError] = useState('')
  const [serverFolder, setServerFolder] = useState('')
  const [rcloneRemote, setRcloneRemote] = useState('')
  const [serverStatus, setServerStatus] = useState<any>(null)
  const [tunnelStatus, setTunnelStatus] = useState<any>(null)
  const [serverLogs, setServerLogs] = useState<string[]>([])
  const [serverError, setServerError] = useState('')
  const [tunnelError, setTunnelError] = useState('')
  const [commandInput, setCommandInput] = useState('')
  const [showSettings, setShowSettings] = useState(false)
  const [toasts, setToasts] = useState<Array<{ id: number, message: string, type: 'success' | 'error' | 'info' }>>([])
  const toastId = useRef(0)
  const [versionInfo, setVersionInfo] = useState<any>(null)
  const [changelog, setChangelog] = useState<string[]>([])
  const [loadingStates, setLoadingStates] = useState({
    startingServer: false,
    stoppingServer: false,
    startingTunnel: false,
    stoppingTunnel: false,
    syncingToRemote: false,
    syncingFromRemote: false,
    claimingHost: false,
    releasingHost: false
  })
  const [appLogs, setAppLogs] = useState<any[]>([])
  const [showLogs, setShowLogs] = useState(false)

  const addToast = (message: string, type: 'success' | 'error' | 'info' = 'info') => {
    const id = ++toastId.current
    setToasts(prev => [...prev, { id, message, type }])
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id))
    }, 5000)
  }

  const hostSubtitle = useMemo(() => {
    if (!teamInfo) {
      return 'Waiting for team status...'
    }
    if (teamInfo.status === 'online') {
      return `Hosted by ${teamInfo.currentHost}`
    }
    return 'Offline — ready to host'
  }, [teamInfo])

  useEffect(() => {
    const loadSettings = async () => {
      const settings = await window.electronAPI?.loadOnboarding()
      setServerFolder(String(settings?.serverFolder ?? ''))
      setRcloneRemote(String(settings?.rcloneRemote ?? ''))

      // Set server config
      if (settings?.serverFolder) {
        await window.electronAPI?.serverSetConfig({
          workingDirectory: String(settings.serverFolder),
          memory: '2G'
        })
      }

      // Set tunnel config (default port 25565 for Minecraft)
      await window.electronAPI?.tunnelSetConfig({ port: 25565 })

      // Load version info and changelog
      try {
        const version = await firebaseService.compareVersions(teamId, MetadataService.getVersion())
        setVersionInfo(version)

        const metadata = await firebaseService.getMetadata(teamId)
        setChangelog(metadata?.changelog || [])
      } catch (error) {
        console.error('Failed to load version info:', error)
      }
    }
    loadSettings()
  }, [teamId])

  useEffect(() => {
    let unsubscribe: (() => void) | undefined
    const init = async () => {
      try {
        firebaseService.initialize(firebaseConfig)
        await firebaseService.cleanupStaleHost(teamId)
        unsubscribe = firebaseService.listenTeamStatus(teamId, (value) => {
          setTeamInfo(value)
          setStatusMessage('Connected to team status updates.')
        })
      } catch (error: any) {
        setErrorMessage(error?.message ?? 'Failed to initialize Firebase connection.')
        setStatusMessage('Connection failed.')
      }
    }

    init()

    return () => {
      if (unsubscribe) {
        unsubscribe()
      }
    }
  }, [firebaseConfig, teamId])

  // Poll server and tunnel status
  useEffect(() => {
    const interval = setInterval(async () => {
      const server = await window.electronAPI?.serverGetStatus()
      setServerStatus(server)

      const tunnel = await window.electronAPI?.tunnelGetStatus()
      setTunnelStatus(tunnel)

      const logs = await window.electronAPI?.serverGetLogs()
      if (logs) setServerLogs(logs)
    }, 1000)

    return () => clearInterval(interval)
  }, [])

  const handleStartHosting = async () => {
    setErrorMessage('')
    try {
      await firebaseService.startHeartbeat(teamId, username)
      setIsHosting(true)
      setStatusMessage('Heartbeat started. Status will stay online until stopped.')
    } catch (error: any) {
      setErrorMessage(error?.message ?? 'Unable to start hosting heartbeat.')
    }
  }

  const handleStopHosting = async () => {
    setErrorMessage('')
    try {
      await firebaseService.stopHeartbeat(teamId)
      setIsHosting(false)
      setStatusMessage('Stopped heartbeat. Team marked offline.')
    } catch (error: any) {
      setErrorMessage(error?.message ?? 'Unable to stop hosting heartbeat.')
    }
  }

  const handleSyncToRemote = async () => {
    if (!serverFolder || !rcloneRemote) {
      addToast('Server folder or rclone remote not configured', 'error')
      return
    }
    setSyncError('')
    setSyncStatus('Creating backup before sync...')
    setLoadingStates(prev => ({ ...prev, syncingToRemote: true }))

    try {
      // Create local backup first
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-')
      const backupResult = await window.electronAPI?.backupCreate({
        sourcePath: serverFolder,
        backupName: `pre-sync-${timestamp}`,
        includeWorld: true,
        includePlugins: true,
        includeConfig: true
      })
      if (!backupResult?.success) {
        throw new Error('Failed to create pre-sync backup')
      }

      setSyncStatus('Syncing to remote...')
      const result = await window.electronAPI?.rcloneSyncToRemote({
        remotePath: rcloneRemote,
        localPath: serverFolder,
        dryRun: false,
        verbose: true
      })
      if (result?.success) {
        setSyncStatus('Sync to remote completed successfully.')
        addToast('Sync to remote completed', 'success')
        // Update metadata
        await firebaseService.updateLastSync(teamId)
        const metaResult = await window.electronAPI?.metadataWrite(serverFolder, {
          lastSyncedAt: new Date().toISOString(),
          lastUploadBy: username,
          version: MetadataService.getVersion()
        })
        MetadataService.updateLastSync()
      } else {
        setSyncError(result?.error ?? 'Sync failed.')
        addToast('Sync to remote failed', 'error')
      }
    } catch (error: any) {
      setSyncError(error?.message ?? 'Sync failed.')
      addToast('Sync to remote failed', 'error')
    } finally {
      setLoadingStates(prev => ({ ...prev, syncingToRemote: false }))
    }
  }

  const handleSyncFromRemote = async () => {
    if (!serverFolder || !rcloneRemote) {
      addToast('Server folder or rclone remote not configured', 'error')
      return
    }
    setSyncError('')
    setSyncStatus('Syncing from remote...')
    setLoadingStates(prev => ({ ...prev, syncingFromRemote: true }))

    try {
      // Check if local is outdated compared to Firebase lastUploadTime
      const team = await firebaseService.getTeam(teamId)
      const metadata = await window.electronAPI?.metadataRead(serverFolder)
      if (metadata?.success && team?.lastUploadTime) {
        const localTime = new Date(metadata.metadata?.lastSyncedAt || 0).getTime()
        if (localTime >= team.lastUploadTime) {
          addToast('Local version is already up to date', 'info')
          setSyncStatus('Already up to date')
          return
        }
      }

      const result = await window.electronAPI?.rcloneSyncFromRemote({
        remotePath: rcloneRemote,
        localPath: serverFolder,
        dryRun: false,
        verbose: true
      })
      if (result?.success) {
        setSyncStatus('Sync from remote completed successfully.')
        addToast('Sync from remote completed', 'success')
        await window.electronAPI?.metadataWrite(serverFolder, {
          lastSyncedAt: new Date().toISOString()
        })
        MetadataService.updateLastSync()
        // Refresh version info
        const version = await firebaseService.compareVersions(teamId, MetadataService.getVersion())
        setVersionInfo(version)
      } else {
        setSyncError(result?.error ?? 'Sync failed.')
        addToast('Sync from remote failed', 'error')
      }
    } catch (error: any) {
      setSyncError(error?.message ?? 'Sync failed.')
      addToast('Sync from remote failed', 'error')
    } finally {
      setLoadingStates(prev => ({ ...prev, syncingFromRemote: false }))
    }
  }

  const handleStartServer = async () => {
    setServerError('')
    setLoadingStates(prev => ({ ...prev, startingServer: true }))

    try {
      // Pre-start checks
      // 1. Check host claiming
      const claimCheck = await firebaseService.checkHostClaim(teamId, username)
      if (!claimCheck.canClaim) {
        addToast(claimCheck.reason || 'Cannot start server', 'error')
        return
      }

      // 2. Check version sync
      if (versionInfo?.isOutdated) {
        addToast('Local version is outdated. Downloading latest...', 'info')
        await handleSyncFromRemote()
        // Update local version after sync
        const metadata = await window.electronAPI?.metadataRead(serverFolder)
        if (metadata?.success) {
          MetadataService.updateLastSync()
        }
        const newVersion = await firebaseService.compareVersions(teamId, MetadataService.getVersion())
        setVersionInfo(newVersion)
      }

      // 3. Check port availability
      const portCheck = await window.electronAPI?.checkPortAvailability(25565)
      if (!portCheck?.success || !portCheck?.available) {
        addToast('Port 25565 is already in use. Please stop the other server.', 'error')
        return
      }

      // 4. Claim host
      const claimed = await firebaseService.claimHost(teamId, username)
      if (!claimed) {
        addToast('Failed to claim hosting rights', 'error')
        return
      }

      // Start server
      const result = await window.electronAPI?.serverStart()
      if (!result?.success) {
        setServerError(result?.error ?? 'Failed to start server.')
        addToast('Failed to start server', 'error')
      } else {
        addToast('Server started successfully', 'success')
        setIsHosting(true)
      }
    } catch (error: any) {
      setServerError(error?.message ?? 'Pre-start check failed.')
      addToast('Pre-start check failed', 'error')
    } finally {
      setLoadingStates(prev => ({ ...prev, startingServer: false }))
    }
  }

  const handleStopServer = async () => {
    setServerError('')
    setLoadingStates(prev => ({ ...prev, stoppingServer: true }))

    try {
      const result = await window.electronAPI?.serverStop()
      if (!result?.success) {
        setServerError(result?.error ?? 'Failed to stop server.')
        addToast('Failed to stop server', 'error')
      } else {
        addToast('Server stopped successfully', 'success')
        setIsHosting(false)
      }
    } catch (error: any) {
      setServerError(error?.message ?? 'Failed to stop server.')
      addToast('Failed to stop server', 'error')
    } finally {
      setLoadingStates(prev => ({ ...prev, stoppingServer: false }))
    }
  }

  const handleSendCommand = async () => {
    if (!commandInput.trim()) return

    try {
      const result = await window.electronAPI?.serverSendCommand(commandInput)
      if (!result?.success) {
        addToast('Failed to send command', 'error')
      } else {
        setCommandInput('')
      }
    } catch (error: any) {
      addToast('Failed to send command', 'error')
    }
  }

  const handleViewLogs = async () => {
    try {
      const logs = await window.electronAPI?.getAppLogs()
      setAppLogs(logs || [])
      setShowLogs(true)
    } catch (error) {
      addToast('Failed to load logs', 'error')
    }
  }

  const handleClearLogs = async () => {
    try {
      await window.electronAPI?.clearAppLogs()
      setAppLogs([])
      addToast('Logs cleared', 'success')
    } catch (error) {
      addToast('Failed to clear logs', 'error')
    }
  }

  const handleStartTunnel = async () => {
    setTunnelError('')
    setLoadingStates(prev => ({ ...prev, startingTunnel: true }))

    try {
      const result = await window.electronAPI?.tunnelStart()
      if (!result?.success) {
        setTunnelError(result?.error ?? 'Failed to start tunnel.')
        addToast('Failed to start tunnel', 'error')
      } else {
        addToast('Tunnel started successfully', 'success')
        // Poll for tunnel URL and update Firebase
        setTimeout(async () => {
          const status = await window.electronAPI?.tunnelGetStatus()
          if (status?.url) {
            try {
              await firebaseService.updateTunnelAddress(teamId, status.url)
            } catch (error) {
              console.error('Failed to update tunnel address in Firebase:', error)
            }
          }
        }, 2000)
      }
    } catch (error: any) {
      setTunnelError(error?.message ?? 'Failed to start tunnel.')
      addToast('Failed to start tunnel', 'error')
    } finally {
      setLoadingStates(prev => ({ ...prev, startingTunnel: false }))
    }
  }

  const handleStopTunnel = async () => {
    setTunnelError('')
    setLoadingStates(prev => ({ ...prev, stoppingTunnel: true }))

    try {
      const result = await window.electronAPI?.tunnelStop()
      if (!result?.success) {
        setTunnelError(result?.error ?? 'Failed to stop tunnel.')
        addToast('Failed to stop tunnel', 'error')
      } else {
        addToast('Tunnel stopped successfully', 'success')
      }
    } catch (error: any) {
      setTunnelError(error?.message ?? 'Failed to stop tunnel.')
      addToast('Failed to stop tunnel', 'error')
    } finally {
      setLoadingStates(prev => ({ ...prev, stoppingTunnel: false }))
    }
  }

  return (
    <div className="grid gap-8">
      <div className="rounded-3xl border border-slate-800 bg-slate-900/90 p-8 shadow-2xl shadow-slate-950/40">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-4xl font-semibold">Team Dashboard</h1>
            <p className="mt-2 text-slate-400">Invite code: <span className="text-cyan-300">{inviteCode}</span></p>
          </div>
          <div className="flex items-center gap-4">
            <span className="rounded-full bg-slate-950 px-4 py-2 text-sm text-slate-300">Team ID: {teamId}</span>
            <button
              onClick={handleViewLogs}
              className="rounded-2xl bg-slate-950 px-4 py-2 text-sm text-slate-300 hover:bg-slate-800 transition"
            >
              View Logs
            </button>
            <button
              onClick={() => setShowSettings(true)}
              className="rounded-2xl bg-slate-950 px-4 py-2 text-sm text-slate-300 hover:bg-slate-800 transition"
            >
              Settings
            </button>
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <div className="rounded-3xl border border-slate-800 bg-slate-900/90 p-8 shadow-sm">
          <p className="text-sm uppercase tracking-[0.24em] text-slate-500">Real-time status</p>
          <h2 className="mt-4 text-3xl font-semibold text-white">{hostSubtitle}</h2>
          <div className="mt-6 space-y-3 text-slate-300">
            <div className="grid grid-cols-2 gap-4">
              <div className="rounded-2xl bg-slate-950 p-4">
                <p className="text-xs uppercase tracking-[0.24em] text-slate-500">Server status</p>
                <p className="mt-2 text-lg text-white">{teamInfo?.status ?? 'unknown'}</p>
              </div>
              <div className="rounded-2xl bg-slate-950 p-4">
                <p className="text-xs uppercase tracking-[0.24em] text-slate-500">Current host</p>
                <p className="mt-2 text-lg text-white">{teamInfo?.currentHost || 'none'}</p>
              </div>
            </div>
            <div className="rounded-2xl bg-slate-950 p-4">
              <p className="text-xs uppercase tracking-[0.24em] text-slate-500">Version status</p>
              <p className="mt-2 text-lg text-white">
                {versionInfo?.isOutdated ? 'Outdated' : 'Up to date'}
              </p>
              {versionInfo && (
                <p className="mt-1 text-sm text-slate-400">
                  Local: {versionInfo.local} | Remote: {versionInfo.remote}
                </p>
              )}
            </div>
            <div className="rounded-2xl bg-slate-950 p-4">
              <p className="text-xs uppercase tracking-[0.24em] text-slate-500">Last sync</p>
              <p className="mt-2 text-lg text-white">{MetadataService.getLastSync()}</p>
            </div>
          </div>
        </div>

        <div className="rounded-3xl border border-slate-800 bg-slate-900/90 p-8 shadow-sm">
          <p className="text-sm uppercase tracking-[0.24em] text-slate-500">Controls</p>
          <div className="mt-6 flex flex-col gap-4">
            <button
              className="rounded-2xl bg-emerald-500 px-5 py-4 font-semibold text-slate-950 transition hover:bg-emerald-400"
              onClick={handleStartHosting}
              disabled={isHosting}
            >
              Start Hosting (Heartbeat)
            </button>
            <button
              className="rounded-2xl bg-rose-500 px-5 py-4 font-semibold text-white transition hover:bg-rose-400"
              onClick={handleStopHosting}
              disabled={!isHosting}
            >
              Stop Hosting
            </button>
          </div>
          <div className="mt-6 rounded-3xl bg-slate-950 p-4 text-slate-300">
            <p className="text-sm text-slate-400">{statusMessage}</p>
            {errorMessage && <p className="mt-3 text-rose-300">{errorMessage}</p>}
          </div>
        </div>
      </div>

      <div className="rounded-3xl border border-slate-800 bg-slate-900/90 p-8 shadow-sm">
        <p className="text-sm uppercase tracking-[0.24em] text-slate-500">rclone Sync</p>
        <div className="mt-4 space-y-3 text-slate-300">
          <div className="rounded-2xl bg-slate-950 p-4">
            <p className="text-xs uppercase tracking-[0.24em] text-slate-500">Server folder</p>
            <p className="mt-2 text-sm text-white">{serverFolder || 'Not configured'}</p>
          </div>
          <div className="rounded-2xl bg-slate-950 p-4">
            <p className="text-xs uppercase tracking-[0.24em] text-slate-500">Rclone remote</p>
            <p className="mt-2 text-sm text-white">{rcloneRemote || 'Not configured'}</p>
          </div>
        </div>
        <div className="mt-6 flex flex-col gap-4">
          <button
            className="rounded-2xl bg-cyan-500 px-5 py-4 font-semibold text-white transition hover:bg-cyan-400 disabled:opacity-50 disabled:cursor-not-allowed"
            onClick={handleSyncToRemote}
            disabled={!serverFolder || !rcloneRemote || loadingStates.syncingToRemote || serverStatus?.running}
            title={serverStatus?.running ? 'Stop server before uploading changes' : ''}
          >
            {loadingStates.syncingToRemote ? 'Syncing...' : 'Sync to Remote (Upload Changes)'}
          </button>
          <button
            className="rounded-2xl bg-cyan-500 px-5 py-4 font-semibold text-white transition hover:bg-cyan-400 disabled:opacity-50 disabled:cursor-not-allowed"
            onClick={handleSyncFromRemote}
            disabled={!serverFolder || !rcloneRemote || loadingStates.syncingFromRemote}
          >
            {loadingStates.syncingFromRemote ? 'Syncing...' : 'Sync from Remote (Download)'}
          </button>
        </div>
        <div className="mt-6 rounded-3xl bg-slate-950 p-4 text-slate-300">
          <p className="text-sm text-slate-400">{syncStatus}</p>
          {syncError && <p className="mt-3 text-rose-300">{syncError}</p>}
        </div>
      </div>

      <div className="rounded-3xl border border-slate-800 bg-slate-900/90 p-8 shadow-sm">
        <p className="text-sm uppercase tracking-[0.24em] text-slate-500">Minecraft Server</p>
        <div className="mt-4 space-y-3 text-slate-300">
          <div className="rounded-2xl bg-slate-950 p-4">
            <p className="text-xs uppercase tracking-[0.24em] text-slate-500">Server status</p>
            <p className="mt-2 text-lg text-white">{serverStatus?.running ? 'Running' : 'Stopped'}</p>
          </div>
          <div className="rounded-2xl bg-slate-950 p-4">
            <p className="text-xs uppercase tracking-[0.24em] text-slate-500">Process ID</p>
            <p className="mt-2 text-lg text-white">{serverStatus?.pid || 'N/A'}</p>
          </div>
        </div>
        <div className="mt-6 flex flex-col gap-4">
          <button
            className="rounded-2xl bg-green-500 px-5 py-4 font-semibold text-white transition hover:bg-green-400 disabled:opacity-50 disabled:cursor-not-allowed"
            onClick={handleStartServer}
            disabled={serverStatus?.running || loadingStates.startingServer}
          >
            {loadingStates.startingServer ? 'Starting...' : 'Start Server'}
          </button>
          <button
            className="rounded-2xl bg-red-500 px-5 py-4 font-semibold text-white transition hover:bg-red-400 disabled:opacity-50 disabled:cursor-not-allowed"
            onClick={handleStopServer}
            disabled={!serverStatus?.running || loadingStates.stoppingServer}
          >
            {loadingStates.stoppingServer ? 'Stopping...' : 'Stop Server'}
          </button>
        </div>
        <div className="mt-6 rounded-3xl bg-slate-950 p-4 text-slate-300">
          {serverError && <p className="text-rose-300">{serverError}</p>}
        </div>
      </div>
      {changelog.length > 0 && (
        <div className="rounded-3xl border border-slate-800 bg-slate-900/90 p-8 shadow-sm">
          <p className="text-sm uppercase tracking-[0.24em] text-slate-500">Changelog</p>
          <div className="mt-4 space-y-2">
            {changelog.map((entry, index) => (
              <div key={index} className="rounded-2xl bg-slate-950 p-4 text-slate-300">
                {entry}
              </div>
            ))}
          </div>
        </div>
      )}
      <div className="rounded-3xl border border-slate-800 bg-slate-900/90 p-8 shadow-sm">
        <p className="text-sm uppercase tracking-[0.24em] text-slate-500">Playit.gg Tunnel</p>
        <div className="mt-4 space-y-3 text-slate-300">
          <div className="rounded-2xl bg-slate-950 p-4">
            <p className="text-xs uppercase tracking-[0.24em] text-slate-500">Tunnel status</p>
            <p className="mt-2 text-lg text-white">{tunnelStatus?.running ? 'Running' : 'Stopped'}</p>
          </div>
          <div className="rounded-2xl bg-slate-950 p-4">
            <p className="text-xs uppercase tracking-[0.24em] text-slate-500">Public URL</p>
            <p className="mt-2 text-sm text-white break-all">{tunnelStatus?.url || 'N/A'}</p>
          </div>
        </div>
        <div className="mt-6 flex flex-col gap-4">
          <button
            className="rounded-2xl bg-purple-500 px-5 py-4 font-semibold text-white transition hover:bg-purple-400 disabled:opacity-50 disabled:cursor-not-allowed"
            onClick={handleStartTunnel}
            disabled={tunnelStatus?.running || loadingStates.startingTunnel}
          >
            {loadingStates.startingTunnel ? 'Starting...' : 'Start Tunnel'}
          </button>
          <button
            className="rounded-2xl bg-orange-500 px-5 py-4 font-semibold text-white transition hover:bg-orange-400 disabled:opacity-50 disabled:cursor-not-allowed"
            onClick={handleStopTunnel}
            disabled={!tunnelStatus?.running || loadingStates.stoppingTunnel}
          >
            {loadingStates.stoppingTunnel ? 'Stopping...' : 'Stop Tunnel'}
          </button>
        </div>
        <div className="mt-6 rounded-3xl bg-slate-950 p-4 text-slate-300">
          {tunnelError && <p className="text-rose-300">{tunnelError}</p>}
        </div>
      </div>

      <div className="rounded-3xl border border-slate-800 bg-slate-900/90 p-8 shadow-sm">
        <p className="text-sm uppercase tracking-[0.24em] text-slate-500">Server Console</p>
        <div className="mt-4 h-64 overflow-y-auto rounded-2xl bg-slate-950 p-4 font-mono text-sm text-slate-300">
          {serverLogs.length === 0 ? (
            <p className="text-slate-500">No logs yet. Start the server to see output.</p>
          ) : (
            serverLogs.map((log, index) => (
              <div key={index} className="whitespace-pre-wrap">{log}</div>
            ))
          )}
        </div>
        <div className="mt-4 flex gap-2">
          <input
            type="text"
            value={commandInput}
            onChange={(e) => setCommandInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSendCommand()}
            placeholder="Enter server command..."
            className="flex-1 rounded-2xl bg-slate-950 px-4 py-3 text-slate-300 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-500"
            disabled={!serverStatus?.running}
          />
          <button
            onClick={handleSendCommand}
            disabled={!serverStatus?.running || !commandInput.trim()}
            className="rounded-2xl bg-cyan-500 px-6 py-3 font-semibold text-white transition hover:bg-cyan-400 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Send
          </button>
        </div>
      </div>

      <BackupManager
        serverFolder={serverFolder}
        onError={(message) => {
          setSyncError(message)
          addToast(message, 'error')
        }}
        onSuccess={(message) => addToast(message, 'success')}
      />

      {/* Toast Notifications */}
      <div className="fixed bottom-4 right-4 space-y-2 z-50">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`rounded-2xl px-4 py-3 text-white shadow-lg ${toast.type === 'success' ? 'bg-emerald-500' :
                toast.type === 'error' ? 'bg-rose-500' : 'bg-blue-500'
              }`}
          >
            {toast.message}
          </div>
        ))}
      </div>

      {/* Settings Modal */}
      {showSettings && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-slate-900 rounded-3xl p-8 max-w-md w-full mx-4">
            <h2 className="text-2xl font-semibold mb-6">Settings</h2>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-300 mb-2">Username</label>
                <input
                  type="text"
                  value={username}
                  readOnly
                  className="w-full rounded-2xl bg-slate-950 px-4 py-3 text-slate-300"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-300 mb-2">Team ID</label>
                <input
                  type="text"
                  value={teamId}
                  readOnly
                  className="w-full rounded-2xl bg-slate-950 px-4 py-3 text-slate-300"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-300 mb-2">Server Folder</label>
                <input
                  type="text"
                  value={serverFolder}
                  readOnly
                  className="w-full rounded-2xl bg-slate-950 px-4 py-3 text-slate-300"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-300 mb-2">Rclone Remote</label>
                <input
                  type="text"
                  value={rcloneRemote}
                  readOnly
                  className="w-full rounded-2xl bg-slate-950 px-4 py-3 text-slate-300"
                />
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-4">
              <button
                onClick={() => setShowSettings(false)}
                className="rounded-2xl bg-slate-700 px-6 py-3 font-semibold text-white transition hover:bg-slate-600"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Logs Modal */}
      {showLogs && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-slate-900 rounded-3xl p-8 max-w-4xl w-full mx-4 max-h-[80vh] flex flex-col">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-2xl font-semibold">Application Logs</h2>
              <button
                onClick={handleClearLogs}
                className="rounded-2xl bg-red-500 px-4 py-2 text-sm font-semibold text-white transition hover:bg-red-400"
              >
                Clear Logs
              </button>
            </div>
            <div className="flex-1 overflow-y-auto rounded-2xl bg-slate-950 p-4 font-mono text-sm text-slate-300">
              {appLogs.length === 0 ? (
                <p className="text-slate-500">No logs available.</p>
              ) : (
                appLogs.map((log, index) => (
                  <div key={index} className="mb-2 whitespace-pre-wrap">
                    <span className={`font-semibold ${log.level === 'error' ? 'text-red-400' :
                        log.level === 'warn' ? 'text-yellow-400' :
                          log.level === 'info' ? 'text-blue-400' : 'text-slate-400'
                      }`}>
                      [{new Date(log.timestamp).toLocaleString()}] {log.level.toUpperCase()}:
                    </span>{' '}
                    {log.message}
                    {log.context && <span className="text-slate-500"> ({log.context})</span>}
                  </div>
                ))
              )}
            </div>
            <div className="mt-6 flex justify-end">
              <button
                onClick={() => setShowLogs(false)}
                className="rounded-2xl bg-slate-700 px-6 py-3 font-semibold text-white transition hover:bg-slate-600"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default TeamDashboard
