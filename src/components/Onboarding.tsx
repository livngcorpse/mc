import { useEffect, useMemo, useState } from 'react'
import type { FirebaseOptions } from 'firebase/app'
import { firebaseService } from '../services/firebase'
import inviteFirebaseConfig from '../config/inviteFirebase'

const alphaNumeric = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const makeInviteCode = () => {
  const code = Array.from({ length: 6 }, () => alphaNumeric[Math.floor(Math.random() * alphaNumeric.length)]).join('')
  return `MC-${code}`
}

interface ValidationResult {
  valid: boolean
  errors: string[]
}

interface RemoteValidationResult {
  success: boolean
  message: string
}

interface OnboardingProps {
  onComplete: () => void
}

const parseFirebaseConfig = (value: string): FirebaseOptions | null => {
  try {
    const parsed = JSON.parse(value)
    if (typeof parsed !== 'object' || parsed === null) {
      return null
    }
    if (!parsed.apiKey || !parsed.databaseURL || !parsed.projectId) {
      return null
    }
    return parsed as FirebaseOptions
  } catch {
    return null
  }
}

const isInviteBackendConfigured = Boolean(
  inviteFirebaseConfig.databaseURL && !inviteFirebaseConfig.databaseURL.includes('REPLACE_ME')
)

const Onboarding = ({ onComplete }: OnboardingProps) => {
  const [mode, setMode] = useState<'initial' | 'create' | 'join'>('initial')
  const [phase, setPhase] = useState<number>(1)
  const [status, setStatus] = useState('Select a path to get started.')

  const [serverFolder, setServerFolder] = useState('')
  const [serverValidation, setServerValidation] = useState<ValidationResult | null>(null)
  const [creatorName, setCreatorName] = useState('')
  const [firebaseConfig, setFirebaseConfig] = useState('')
  const [rcloneRemote, setRcloneRemote] = useState('')
  const [rcloneValidation, setRcloneValidation] = useState<RemoteValidationResult | null>(null)
  const [inviteCode, setInviteCode] = useState(makeInviteCode())

  const [joinCode, setJoinCode] = useState('')
  const [joinName, setJoinName] = useState('')
  const [joinFolder, setJoinFolder] = useState('')
  const [joinStatus, setJoinStatus] = useState('')
  const [inviteLookupError, setInviteLookupError] = useState('')
  const [inviteTeamId, setInviteTeamId] = useState('')
  const [inviteFirebase, setInviteFirebase] = useState<FirebaseOptions | null>(null)

  const hasServerSelection = useMemo(() => serverFolder.length > 0, [serverFolder])
  const hasJoinFolder = useMemo(() => joinFolder.length > 0, [joinFolder])

  useEffect(() => {
    if (mode === 'create') {
      setPhase(1)
      setStatus('Create a team by selecting your existing Minecraft server folder.')
    }
    if (mode === 'join') {
      setPhase(1)
      setJoinStatus('Enter your invite code and local sync folder.')
      setInviteLookupError('')
      setInviteTeamId('')
      setInviteFirebase(null)
    }
  }, [mode])

  const chooseServerFolder = async () => {
    const folder = await window.electronAPI?.chooseServerFolder()
    if (folder) {
      setServerFolder(folder)
      setServerValidation(null)
      setStatus('Validating selected folder...')
      const validation = await window.electronAPI?.validateServerFolder(folder)
      if (validation) {
        setServerValidation(validation)
        setStatus(validation.valid ? 'Server folder validated successfully.' : 'Server folder validation failed.')
      }
    }
  }

  const chooseJoinFolder = async () => {
    const folder = await window.electronAPI?.chooseLocalFolder()
    if (folder) {
      setJoinFolder(folder)
      setJoinStatus('Local folder selected. You can continue to finish onboarding.')
    }
  }

  const testRcloneRemote = async () => {
    const result = await window.electronAPI?.validateRcloneRemote(rcloneRemote)
    if (result) {
      setRcloneValidation(result)
      setStatus(result.message)
    }
  }

  const saveCreateSettings = async () => {
    const parsedConfig = parseFirebaseConfig(firebaseConfig)
    if (!parsedConfig) {
      setStatus('Firebase config is invalid. Please paste a valid Firebase JSON object.')
      return
    }

    setStatus('Creating Firebase team and invite record...')
    try {
      firebaseService.initialize(parsedConfig)
      if (!isInviteBackendConfigured) {
        throw new Error('Invite backend is not configured. Update src/config/inviteFirebase.ts.')
      }
      firebaseService.initInviteBackend()
      const teamId = `team-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
      await firebaseService.createTeam(teamId, creatorName, inviteCode)
      await firebaseService.createInvite(inviteCode, teamId, parsedConfig)

      await window.electronAPI?.saveOnboarding('teamId', teamId)
      await window.electronAPI?.saveOnboarding('username', creatorName)
      await window.electronAPI?.saveOnboarding('serverFolder', serverFolder)
      await window.electronAPI?.saveOnboarding('firebaseConfig', parsedConfig)
      await window.electronAPI?.saveOnboarding('rcloneRemote', rcloneRemote)
      await window.electronAPI?.saveOnboarding('inviteCode', inviteCode)
      await window.electronAPI?.saveOnboarding('mode', 'create')
      await window.electronAPI?.saveOnboarding('onboarded', true)

      setStatus('Onboarding completed. Your invite code has been generated.')
      onComplete()
    } catch (error: any) {
      setStatus(error?.message || 'Unable to complete onboarding. Please check your Firebase configuration.')
    }
  }

  const lookupInviteCode = async () => {
    setInviteLookupError('')
    setJoinStatus('Looking up invite code...')
    try {
      if (!isInviteBackendConfigured) {
        throw new Error('Invite backend is not configured. Configure src/config/inviteFirebase.ts before joining.')
      }
      firebaseService.initInviteBackend()
      const inviteRecord = await firebaseService.fetchInvite(joinCode)
      if (!inviteRecord) {
        throw new Error('Invite code not found.')
      }
      setInviteTeamId(inviteRecord.teamId)
      setInviteFirebase(inviteRecord.firebaseConfig)
      setJoinStatus('Invite found. Firebase config loaded.')
      setPhase(2)
    } catch (error: any) {
      setInviteLookupError(error?.message || 'Failed to look up invite code.')
    }
  }

  const saveJoinSettings = async () => {
    if (!inviteTeamId || !inviteFirebase) {
      setJoinStatus('Invite must be resolved before finishing onboarding.')
      return
    }

    await window.electronAPI?.saveOnboarding('teamId', inviteTeamId)
    await window.electronAPI?.saveOnboarding('username', joinName)
    await window.electronAPI?.saveOnboarding('localFolder', joinFolder)
    await window.electronAPI?.saveOnboarding('firebaseConfig', inviteFirebase)
    await window.electronAPI?.saveOnboarding('inviteCode', joinCode)
    await window.electronAPI?.saveOnboarding('mode', 'join')
    await window.electronAPI?.saveOnboarding('onboarded', true)
    setJoinStatus('Joined successfully and local settings saved.')
    onComplete()
  }

  const renderInitial = () => (
    <div className="grid gap-6">
      <div className="rounded-3xl border border-slate-800 bg-slate-900/90 p-8 shadow-2xl shadow-slate-950/40">
        <h2 className="text-3xl font-semibold">Welcome to MC Host Manager</h2>
        <p className="mt-3 text-slate-400">Choose whether you want to create a shared team or join an existing team.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <button
          className="rounded-3xl bg-cyan-500 px-6 py-6 text-left font-semibold text-slate-950 transition hover:bg-cyan-400"
          onClick={() => setMode('create')}
        >
          Create Team
          <div className="mt-2 text-slate-700 text-sm">Set up the server folder, Firebase, rclone, and invite code.</div>
        </button>

        <button
          className="rounded-3xl border border-slate-700 bg-slate-900/90 px-6 py-6 text-left font-semibold text-slate-100 transition hover:border-slate-500"
          onClick={() => setMode('join')}
        >
          Join Team
          <div className="mt-2 text-slate-400 text-sm">Enter an invite code and connect to an existing team.</div>
        </button>
      </div>
    </div>
  )

  const renderCreateSteps = () => {
    if (phase === 1) {
      return (
        <div className="grid gap-6">
          <div className="rounded-3xl border border-slate-800 bg-slate-900/90 p-8 shadow-sm">
            <h2 className="text-2xl font-semibold">Step 1: Select your Minecraft server folder</h2>
            <p className="mt-2 text-slate-400">Choose the local folder that contains your server jar and world/ directory.</p>
            <button
              className="mt-6 rounded-2xl bg-cyan-500 px-5 py-3 font-semibold text-slate-950 hover:bg-cyan-400"
              onClick={chooseServerFolder}
            >Select Server Folder</button>
            {hasServerSelection && (
              <div className="mt-4 rounded-2xl bg-slate-950 p-4 text-slate-200">
                <p className="font-medium">Selected folder:</p>
                <p className="mt-1 text-sm text-slate-300">{serverFolder}</p>
                {serverValidation && (
                  <div className="mt-3">
                    {serverValidation.valid ? (
                      <p className="text-emerald-400">Server folder is valid.</p>
                    ) : (
                      <div className="space-y-1 text-rose-400">
                        <p>Validation errors:</p>
                        <ul className="ml-4 list-disc text-sm text-rose-200">
                          {serverValidation.errors.map((error) => (
                            <li key={error}>{error}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-3">
            <button className="rounded-2xl bg-slate-700 px-5 py-3 text-slate-100 hover:bg-slate-600" onClick={() => setMode('initial')}>Back</button>
            <button className="rounded-2xl bg-cyan-500 px-5 py-3 font-semibold text-slate-950 hover:bg-cyan-400" disabled={!serverValidation?.valid} onClick={() => setPhase(2)}>Continue</button>
          </div>
        </div>
      )
    }

    if (phase === 2) {
      return (
        <div className="grid gap-6">
          <div className="rounded-3xl border border-slate-800 bg-slate-900/90 p-8 shadow-sm">
            <h2 className="text-2xl font-semibold">Step 2: Set your username</h2>
            <p className="mt-2 text-slate-400">This name will appear as the host in the shared team status.</p>
            <input
              className="mt-4 w-full rounded-2xl border border-slate-700 bg-slate-950 px-4 py-3 text-slate-100 outline-none focus:border-cyan-500"
              placeholder="Mikey"
              value={creatorName}
              onChange={(event) => setCreatorName(event.target.value)}
            />
          </div>

          <div className="flex flex-wrap gap-3">
            <button className="rounded-2xl bg-slate-700 px-5 py-3 text-slate-100 hover:bg-slate-600" onClick={() => setPhase(1)}>Back</button>
            <button className="rounded-2xl bg-cyan-500 px-5 py-3 font-semibold text-slate-950 hover:bg-cyan-400" disabled={!creatorName.trim()} onClick={() => setPhase(3)}>Continue</button>
          </div>
        </div>
      )
    }

    if (phase === 3) {
      return (
        <div className="grid gap-6">
          <div className="rounded-3xl border border-slate-800 bg-slate-900/90 p-8 shadow-sm">
            <h2 className="text-2xl font-semibold">Step 3: Firebase configuration</h2>
            <p className="mt-2 text-slate-400">Paste your Firebase config object so this team can be created in Realtime Database.</p>
            <textarea
              className="mt-4 h-40 w-full rounded-2xl border border-slate-700 bg-slate-950 px-4 py-3 text-slate-100 outline-none focus:border-cyan-500"
              placeholder="{\n  apiKey: '...',\n  authDomain: '...',\n  databaseURL: '...',\n  projectId: '...'\n}"
              value={firebaseConfig}
              onChange={(event) => setFirebaseConfig(event.target.value)}
            />
          </div>

          <div className="flex flex-wrap gap-3">
            <button className="rounded-2xl bg-slate-700 px-5 py-3 text-slate-100 hover:bg-slate-600" onClick={() => setPhase(2)}>Back</button>
            <button className="rounded-2xl bg-cyan-500 px-5 py-3 font-semibold text-slate-950 hover:bg-cyan-400" onClick={() => setPhase(4)}>Continue</button>
          </div>
        </div>
      )
    }

    if (phase === 4) {
      return (
        <div className="grid gap-6">
          <div className="rounded-3xl border border-slate-800 bg-slate-900/90 p-8 shadow-sm">
            <h2 className="text-2xl font-semibold">Step 4: Configure rclone remote</h2>
            <p className="mt-2 text-slate-400">Enter the remote target for your team server folder, for example: <span className="text-cyan-300">google-drive:team-server</span></p>
            <input
              className="mt-4 w-full rounded-2xl border border-slate-700 bg-slate-950 px-4 py-3 text-slate-100 outline-none focus:border-cyan-500"
              placeholder="google-drive:team-server"
              value={rcloneRemote}
              onChange={(event) => setRcloneRemote(event.target.value)}
            />
            <div className="mt-4 flex flex-wrap gap-3">
              <button className="rounded-2xl bg-slate-700 px-5 py-3 text-slate-100 hover:bg-slate-600" onClick={testRcloneRemote}>Test Connection</button>
              {rcloneValidation && (
                <span className={rcloneValidation.success ? 'text-emerald-400' : 'text-rose-400'}>{rcloneValidation.message}</span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <button className="rounded-2xl bg-slate-700 px-5 py-3 text-slate-100 hover:bg-slate-600" onClick={() => setPhase(3)}>Back</button>
            <button className="rounded-2xl bg-cyan-500 px-5 py-3 font-semibold text-slate-950 hover:bg-cyan-400" disabled={!rcloneRemote.trim()} onClick={() => setPhase(5)}>Continue</button>
          </div>
        </div>
      )
    }

    if (phase === 5) {
      return (
        <div className="grid gap-6">
          <div className="rounded-3xl border border-slate-800 bg-slate-900/90 p-8 shadow-sm">
            <h2 className="text-2xl font-semibold">Step 5: playit.gg setup instructions</h2>
            <p className="mt-2 text-slate-400">Follow these directions to configure playit.gg for server tunneling. This app will later manage the tunnel automatically.</p>
            <ul className="mt-4 list-disc space-y-2 pl-5 text-slate-300">
              <li>Install the playit.gg agent on your machine.</li>
              <li>Authenticate with your account.</li>
              <li>Create a TCP tunnel for port 25565.</li>
              <li>Copy the public address into the dashboard once the server is running.</li>
            </ul>
          </div>

          <div className="rounded-3xl border border-slate-800 bg-slate-900/90 p-8 shadow-sm">
            <h2 className="text-2xl font-semibold">Invite code</h2>
            <p className="mt-2 text-slate-400">Share this code with your friends so they can join the team.</p>
            <div className="mt-4 rounded-3xl bg-slate-950 p-5 text-center text-2xl font-semibold text-cyan-300">{inviteCode}</div>
          </div>

          <div className="flex flex-wrap gap-3">
            <button className="rounded-2xl bg-slate-700 px-5 py-3 text-slate-100 hover:bg-slate-600" onClick={() => setPhase(4)}>Back</button>
            <button className="rounded-2xl bg-emerald-500 px-5 py-3 font-semibold text-slate-950 hover:bg-emerald-400" onClick={saveCreateSettings}>Finish Setup</button>
          </div>
        </div>
      )
    }

    return null
  }

  const renderJoinSteps = () => {
    if (phase === 1) {
      return (
        <div className="grid gap-6">
          <div className="rounded-3xl border border-slate-800 bg-slate-900/90 p-8 shadow-sm">
            <h2 className="text-2xl font-semibold">Step 1: Enter invite code</h2>
            <p className="mt-2 text-slate-400">Enter the 6-8 character code that your creator shared with you.</p>
            <input
              value={joinCode}
              onChange={(event) => setJoinCode(event.target.value.toUpperCase())}
              className="mt-4 w-full rounded-2xl border border-slate-700 bg-slate-950 px-4 py-3 text-slate-100 outline-none focus:border-cyan-500"
              placeholder="MC-7X9K2P"
            />
          </div>

          <div className="rounded-3xl border border-slate-800 bg-slate-900/90 p-8 shadow-sm">
            <h2 className="text-2xl font-semibold">Step 2: Set your username</h2>
            <input
              value={joinName}
              onChange={(event) => setJoinName(event.target.value)}
              className="mt-4 w-full rounded-2xl border border-slate-700 bg-slate-950 px-4 py-3 text-slate-100 outline-none focus:border-cyan-500"
              placeholder="Your name"
            />
          </div>

          <div className="flex flex-wrap gap-3">
            <button className="rounded-2xl bg-slate-700 px-5 py-3 text-slate-100 hover:bg-slate-600" onClick={() => setMode('initial')}>Back</button>
            <button
              className="rounded-2xl bg-cyan-500 px-5 py-3 font-semibold text-slate-950 hover:bg-cyan-400"
              disabled={!joinCode.trim() || !joinName.trim()}
              onClick={lookupInviteCode}
            >Continue</button>
          </div>
          {inviteLookupError && <p className="text-rose-400">{inviteLookupError}</p>}
        </div>
      )
    }

    if (phase === 2) {
      return (
        <div className="grid gap-6">
          <div className="rounded-3xl border border-slate-800 bg-slate-900/90 p-8 shadow-sm">
            <h2 className="text-2xl font-semibold">Step 3: Choose a local folder</h2>
            <p className="mt-2 text-slate-400">Select the local directory where team files will be downloaded and synced.</p>
            <button
              className="mt-6 rounded-2xl bg-cyan-500 px-5 py-3 font-semibold text-slate-950 hover:bg-cyan-400"
              onClick={chooseJoinFolder}
            >Choose Folder</button>
            {hasJoinFolder && (
              <div className="mt-4 rounded-2xl bg-slate-950 p-4 text-slate-200">
                <p className="font-medium">Selected folder:</p>
                <p className="mt-1 text-sm text-slate-300">{joinFolder}</p>
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-3">
            <button className="rounded-2xl bg-slate-700 px-5 py-3 text-slate-100 hover:bg-slate-600" onClick={() => setPhase(1)}>Back</button>
            <button
              className="rounded-2xl bg-emerald-500 px-5 py-3 font-semibold text-slate-950 hover:bg-emerald-400"
              disabled={!hasJoinFolder}
              onClick={saveJoinSettings}
            >Finish Setup</button>
          </div>
        </div>
      )
    }

    return null
  }

  return (
    <div className="grid gap-8">
      <div className="rounded-3xl border border-slate-800 bg-slate-900/90 p-8 shadow-2xl shadow-slate-950/40">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-3xl font-semibold">Team Onboarding</h1>
            <p className="mt-2 text-slate-400">Phase 2: Create or join a team with guided setup.</p>
          </div>
          <span className="rounded-full bg-slate-950 px-4 py-2 text-sm text-slate-300">
            {mode === 'create' ? 'Create Team' : mode === 'join' ? 'Join Team' : 'Choose Flow'}
          </span>
        </div>
      </div>

      {mode === 'initial' && renderInitial()}
      {mode === 'create' && renderCreateSteps()}
      {mode === 'join' && renderJoinSteps()}

      <div className="rounded-3xl border border-slate-800 bg-slate-900/90 p-6 text-slate-300">
        <p className="text-sm">{mode === 'join' ? joinStatus : status}</p>
      </div>
    </div>
  )
}

export default Onboarding
