import { useEffect, useState } from 'react'
import Onboarding from './components/Onboarding'
import TeamDashboard from './components/TeamDashboard'
import type { FirebaseOptions } from 'firebase/app'

const App = () => {
  const [isOnboarded, setIsOnboarded] = useState<boolean | null>(null)
  const [loaded, setLoaded] = useState(false)
  const [teamId, setTeamId] = useState<string>('')
  const [username, setUsername] = useState<string>('')
  const [inviteCode, setInviteCode] = useState<string>('')
  const [firebaseConfig, setFirebaseConfig] = useState<FirebaseOptions | null>(null)
  const [loadError, setLoadError] = useState<string>('')

  useEffect(() => {
    window.electronAPI?.sendMessage('renderer-ready')
    window.electronAPI?.onStatus(() => undefined)

    const loadState = async () => {
      try {
        const onboarded = await window.electronAPI?.isOnboarded()
        setIsOnboarded(Boolean(onboarded))

        if (onboarded) {
          const settings = await window.electronAPI?.loadOnboarding()
          if (settings) {
            setTeamId(String(settings.teamId ?? ''))
            setUsername(String(settings.username ?? ''))
            setInviteCode(String(settings.inviteCode ?? ''))
            if (settings.firebaseConfig && typeof settings.firebaseConfig === 'object') {
              setFirebaseConfig(settings.firebaseConfig as FirebaseOptions)
            }
          }
        }
      } catch (error: any) {
        setLoadError(error?.message ?? 'Failed to load local settings.')
      } finally {
        setLoaded(true)
      }
    }

    loadState()
  }, [])

  if (!loaded) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100">
        <main className="mx-auto max-w-4xl p-8">
          <div className="rounded-3xl border border-slate-800 bg-slate-900/90 p-10 text-center text-slate-300">
            Loading app state...
          </div>
        </main>
      </div>
    )
  }

  if (loadError) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100">
        <main className="mx-auto max-w-4xl p-8">
          <div className="rounded-3xl border border-rose-700 bg-slate-900/90 p-10 text-center text-rose-300">
            <h1 className="text-3xl font-semibold">Unable to load settings</h1>
            <p className="mt-4">{loadError}</p>
          </div>
        </main>
      </div>
    )
  }

  if (!isOnboarded) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100">
        <main className="mx-auto max-w-6xl p-8">
          <Onboarding onComplete={() => setIsOnboarded(true)} />
        </main>
      </div>
    )
  }

  if (!firebaseConfig || !teamId) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100">
        <main className="mx-auto max-w-4xl p-8">
          <div className="rounded-3xl border border-slate-800 bg-slate-900/90 p-10 text-center text-slate-300">
            <h1 className="text-3xl font-semibold">Missing configuration</h1>
            <p className="mt-4">App has onboarded data but Firebase configuration or team ID is missing.</p>
          </div>
        </main>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <main className="mx-auto max-w-6xl p-8">
        <TeamDashboard firebaseConfig={firebaseConfig} teamId={teamId} username={username} inviteCode={inviteCode} />
      </main>
    </div>
  )
}

export default App
