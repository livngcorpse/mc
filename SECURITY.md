# Security Policy

## Supported Versions

We actively support the following versions with security updates:

| Version | Supported          |
| ------- | ------------------ |
| 0.1.x   | :white_check_mark: |

## Reporting a Vulnerability

If you discover a security vulnerability, please report it responsibly:

1. **Do not** create a public GitHub issue
2. Email security concerns to: [your-email@example.com]
3. Include detailed steps to reproduce the vulnerability
4. Allow reasonable time for response and fixes

We will:
- Acknowledge receipt within 48 hours
- Provide regular updates on our progress
- Credit you (if desired) once the issue is resolved

## Security Considerations

This application handles:
- Firebase Realtime Database connections
- File system access to Minecraft server directories
- Network tunneling via playit.gg
- Local backup storage

Please ensure:
- Firebase credentials are kept secure
- Server directories contain only intended files
- Network configurations follow your security policies