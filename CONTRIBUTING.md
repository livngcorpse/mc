# Contributing to MC Host Manager

Thank you for your interest in contributing to MC Host Manager! This document provides guidelines and information for contributors.

## Development Setup

1. **Prerequisites**
   - Node.js 18+ and npm
   - Git

2. **Clone and Install**
   ```bash
   git clone https://github.com/yourusername/mc-host-manager.git
   cd mc-host-manager
   npm install
   ```

3. **Development**
   ```bash
   npm run dev  # Start development server
   npm run build  # Build for production
   npm run lint  # Run linter
   ```

## Project Structure

- `src/` - React frontend code
- `electron/` - Electron main and preload scripts
- `src/services/` - Backend services (Firebase, rclone, etc.)
- `src/components/` - React components

## Code Style

- Use TypeScript for type safety
- Follow React best practices
- Use meaningful variable and function names
- Add comments for complex logic

## Pull Request Process

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## Firebase Configuration

Before running the app, you'll need to set up Firebase:

1. Create a Firebase project at https://console.firebase.google.com/
2. Enable Realtime Database
3. Copy your config to `src/config/inviteFirebase.ts`
4. Replace all `REPLACE_ME` placeholders with your actual values

## Testing

- Test all features on Windows (primary target platform)
- Ensure the app works with different Minecraft server configurations
- Test both creator and joiner flows

## Reporting Issues

When reporting bugs, please include:
- Steps to reproduce
- Expected vs actual behavior
- Screenshots if applicable
- Your environment (OS, Node version, etc.)

## License

By contributing, you agree that your contributions will be licensed under the MIT License.