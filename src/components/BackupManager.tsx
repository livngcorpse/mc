import { useEffect, useState } from 'react'

interface BackupManagerProps {
  serverFolder: string
  onError: (message: string) => void
  onSuccess: (message: string) => void
}

const BackupManager = ({ serverFolder, onError, onSuccess }: BackupManagerProps) => {
  const [backups, setBackups] = useState<string[]>([])
  const [selectedBackup, setSelectedBackup] = useState('')
  const [backupName, setBackupName] = useState('')
  const [isCreating, setIsCreating] = useState(false)
  const [isRestoring, setIsRestoring] = useState(false)

  const refreshBackups = async () => {
    try {
      const items = await window.electronAPI?.backupList()
      setBackups(items || [])
    } catch (error) {
      onError('Unable to list backups')
    }
  }

  useEffect(() => {
    refreshBackups()
  }, [])

  const handleCreateBackup = async () => {
    if (!serverFolder) {
      onError('Server folder must be configured before creating a backup.')
      return
    }

    setIsCreating(true)
    try {
      const name = backupName.trim() || undefined
      const result = await window.electronAPI?.backupCreate({
        sourcePath: serverFolder,
        backupName: name,
        includeWorld: true,
        includePlugins: true,
        includeConfig: true
      })

      if (result?.success) {
        onSuccess(`Backup created: ${result.backupPath}`)
        setBackupName('')
        refreshBackups()
      } else {
        onError(result?.error ?? 'Backup creation failed.')
      }
    } catch (error: any) {
      onError(error?.message ?? 'Backup creation failed.')
    } finally {
      setIsCreating(false)
    }
  }

  const handleRestoreBackup = async () => {
    if (!selectedBackup) {
      onError('Select a backup to restore.')
      return
    }
    if (!serverFolder) {
      onError('Server folder must be configured before restoring a backup.')
      return
    }

    setIsRestoring(true)
    try {
      const result = await window.electronAPI?.backupRestore(selectedBackup, serverFolder)
      if (result?.success) {
        onSuccess(`Backup restored: ${selectedBackup}`)
      } else {
        onError(result?.error ?? 'Backup restore failed.')
      }
    } catch (error: any) {
      onError(error?.message ?? 'Backup restore failed.')
    } finally {
      setIsRestoring(false)
    }
  }

  const handleDeleteBackup = async (name: string) => {
    try {
      const result = await window.electronAPI?.backupDelete(name)
      if (result?.success) {
        onSuccess(`Backup deleted: ${name}`)
        refreshBackups()
      } else {
        onError(result?.error ?? 'Unable to delete backup.')
      }
    } catch (error: any) {
      onError(error?.message ?? 'Unable to delete backup.')
    }
  }

  return (
    <div className="rounded-3xl border border-slate-800 bg-slate-900/90 p-8 shadow-sm">
      <p className="text-sm uppercase tracking-[0.24em] text-slate-500">Backups</p>
      <div className="mt-4 space-y-4 text-slate-300">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-sm font-medium text-slate-300 mb-2">Backup name (optional)</label>
            <input
              type="text"
              value={backupName}
              onChange={(e) => setBackupName(e.target.value)}
              className="w-full rounded-2xl bg-slate-950 px-4 py-3 text-slate-300"
            />
          </div>
          <div className="flex items-end gap-4">
            <button
              className="rounded-2xl bg-cyan-500 px-5 py-3 font-semibold text-white transition hover:bg-cyan-400 disabled:opacity-50 disabled:cursor-not-allowed"
              onClick={handleCreateBackup}
              disabled={isCreating}
            >
              {isCreating ? 'Creating...' : 'Create Backup'}
            </button>
          </div>
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-300 mb-2">Available backups</label>
          <div className="space-y-2 rounded-2xl bg-slate-950 p-4">
            {backups.length === 0 ? (
              <p className="text-slate-500">No backups available.</p>
            ) : (
              backups.map((backup) => (
                <div key={backup} className="flex items-center justify-between gap-4 rounded-2xl border border-slate-800 bg-slate-900 p-3">
                  <span>{backup}</span>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setSelectedBackup(backup)}
                      className={`rounded-2xl px-4 py-2 text-sm font-semibold transition ${selectedBackup === backup ? 'bg-cyan-500 text-white' : 'bg-slate-700 text-slate-300 hover:bg-slate-600'}`}
                    >
                      Select
                    </button>
                    <button
                      onClick={() => handleDeleteBackup(backup)}
                      className="rounded-2xl bg-red-500 px-4 py-2 text-sm font-semibold text-white transition hover:bg-red-400"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <button
            onClick={handleRestoreBackup}
            className="rounded-2xl bg-emerald-500 px-5 py-4 font-semibold text-white transition hover:bg-emerald-400 disabled:opacity-50 disabled:cursor-not-allowed"
            disabled={!selectedBackup || isRestoring}
          >
            {isRestoring ? 'Restoring...' : 'Restore Selected Backup'}
          </button>
          <p className="text-sm text-slate-500">Restoring will overwrite selected server files in the current folder.</p>
        </div>
      </div>
    </div>
  )
}

export default BackupManager
