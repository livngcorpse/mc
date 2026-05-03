# MC Host Manager

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Node.js Version](https://img.shields.io/badge/node-%3E%3D18.0.0-brightgreen)](https://nodejs.org/)
[![Electron](https://img.shields.io/badge/Electron-41.5.0-blue)](https://electronjs.org/)

A desktop application for sharing local Minecraft servers with friends without port forwarding. Built with Electron, React, and TypeScript.

## ✨ Features

- **Team Coordination**: Real-time team status and invite system
- **File Synchronization**: Automatic server data sync via rclone
- **Tunnel Management**: playit.gg integration for external access
- **Backup & Restore**: Local backup management
- **Cross-Platform**: Windows support (macOS/Linux can be added)

## 🚀 Quick Start

### Prerequisites
- Node.js 18+ and npm
- Existing Minecraft server folder (Paper/Spigot/etc.)
- Firebase project for team coordination
- rclone configured remote (Google Drive, Dropbox, etc.)
- playit.gg account for tunneling

### Installation

1. **Clone the repository**
   ```bash
   git clone https://github.com/yourusername/mc-host-manager.git
   cd mc-host-manager
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Start development**
   ```bash
   npm run dev
   ```

4. **Build for production**
   ```bash
   npm run build
   ```

## 📁 Project Structure

```
├── electron/
│   ├── main.ts          # Electron main process
│   └── preload.ts       # Secure API surface
├── src/
│   ├── components/      # React components
│   ├── services/        # Backend services
│   ├── config/          # Configuration files
│   └── types/           # TypeScript definitions
├── .github/
│   ├── workflows/       # CI/CD pipelines
│   └── ISSUE_TEMPLATE/  # Issue templates
└── release/             # Built application (generated)
```

## 🔧 Configuration

### Firebase Setup
1. Create a Firebase project at [Firebase Console](https://console.firebase.google.com/)
2. Enable Realtime Database
3. Copy your config to `src/config/inviteFirebase.ts`
4. Replace `REPLACE_ME` placeholders with actual values

### rclone Setup
Configure a remote storage location for team file synchronization:
```bash
rclone config
```

### playit.gg Setup
1. Create account at [playit.gg](https://playit.gg/)
2. Download and configure the tunnel client

## 📦 Building & Distribution

### Development Build
```bash
npm run build:renderer  # Build React app
npm run build:electron  # Build Electron scripts
```

### Package Application
```bash
npm run package:dir     # Create portable directory (recommended)
npm run package         # Create installer (may require admin on Windows)
```

### Distribution Options
- **Portable**: Distribute `release/win-unpacked/` folder
- **Installer**: Use generated `.exe` from `release/` (if available)
- **ZIP**: Compress portable folder for easy sharing

## 👥 Creator vs Joiner Flow

### Creator Flow (First-time Setup)
1. Select existing Minecraft server folder
2. Set username and configure Firebase
3. Setup rclone remote for file sync
4. Configure playit.gg tunnel
5. Generate invite code for team members

### Joiner Flow
1. Enter invite code from creator
2. Choose local server folder and username
3. Sync team settings automatically
4. Download/upload server data as needed

## 📄 Documentation

- [Development Phases](docs/phases.txt) - Detailed breakdown of implementation phases
- [Original Requirements](docs/prompt.txt) - Initial project specifications
- [Contributing Guide](CONTRIBUTING.md) - How to contribute to the project

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 🐛 Issues & Support

- Report bugs via [GitHub Issues](https://github.com/yourusername/mc-host-manager/issues)
- Check existing issues before creating new ones
- Include detailed steps to reproduce any problems

## ⚠️ Known Issues

- **Windows Packaging**: Due to symbolic link permissions, full installer creation may fail. Use the portable directory option instead.
- **Firebase Config**: Requires manual setup with real Firebase credentials before use.
- `tsconfig.electron.json` — Electron build config for compiling `main.ts` and `preload.ts`.
- `package.json` — Scripts for development, build, lint, and packaging.

## Creator Flow

1. Choose or create a team in the onboarding flow.
2. Select a valid Minecraft server folder containing a `.jar` and `world/` directory.
3. Configure Firebase, rclone remote, and playit.gg tunnel settings.
4. Start hosting and share the public address with teammates.

## Joiner Flow

1. Enter the invite code provided by the creator.
2. Choose a local server folder and username.
3. Sync team settings from Firebase.
4. Download or upload server data as needed and join the hosted session.

## Packaging and Distribution

The application is packaged using `electron-builder`. Due to Windows symbolic link permission restrictions, the full installer creation may fail, but the portable application directory is successfully created.

### Building the Application

```bash
npm run build        # Build renderer and Electron code
npm run package:dir  # Create portable application directory (recommended)
npm run package      # Attempt full installer (may fail on Windows due to permissions)
```

### Distribution Options

1. **Portable Directory** (Recommended): Distribute the entire `release/win-unpacked/` folder. Users can run `MC Host Manager.exe` directly.

2. **ZIP Archive**: Compress the `release/win-unpacked/` folder for easier distribution.

3. **Installer** (if available): If `npm run package` succeeds, distribute the `.exe` installer from `release/`.

### Windows Permission Issue

If packaging fails with "A required privilege is not held by the client" errors, this is due to Windows restricting symbolic link creation during code signing tool extraction. The portable directory version works perfectly and is the recommended distribution method.
- The packaged output is written to the `release/` directory by default.
- If you want an unpackaged application folder, use:
  ```bash
  npm run package:dir
  ```

## Notes

- The app uses `electron-store` for local persistence.
- Vite builds the renderer UI into `dist/`.
- Electron builder packages the renderer output along with the compiled `electron/main.js` and `electron/preload.js`.

## Recommended Workflow

1. `npm run dev` while building and iterating on UI and IPC flows.
2. `npm run build` before packaging or deploying.
3. `npm run package` to create installer output.

## Phase 9 Deliverables

- Build configuration for `electron-builder`.
- Packaging commands to produce Windows installers.
- Updated documentation with developer instructions and user flows.
