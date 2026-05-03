import Store from 'electron-store'

const store = new Store({ name: 'mc-host-manager' })

export interface LocalMetadata {
  version: string
  lastLocalSync: string
  serverProperties?: Record<string, any>
}

export class MetadataService {
  private static readonly METADATA_KEY = 'localMetadata'

  static getLocalMetadata(): LocalMetadata {
    return store.get(this.METADATA_KEY, {
      version: '1.0.0',
      lastLocalSync: new Date().toISOString()
    }) as LocalMetadata
  }

  static updateLocalMetadata(metadata: Partial<LocalMetadata>) {
    const current = this.getLocalMetadata()
    const updated = { ...current, ...metadata }
    store.set(this.METADATA_KEY, updated)
    return updated
  }

  static updateVersion(version: string) {
    return this.updateLocalMetadata({ version })
  }

  static updateLastSync() {
    return this.updateLocalMetadata({ lastLocalSync: new Date().toISOString() })
  }

  static getVersion(): string {
    return this.getLocalMetadata().version
  }

  static getLastSync(): string {
    return this.getLocalMetadata().lastLocalSync
  }
}