# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

vibe-view is a cloud-based Agent operation dashboard with a 3-tier architecture:
- **web-client**: React + Ant Design frontend
- **server**: Go + Gin backend with WebSocket support
- **agent-link**: Agent connection tool (Claude Code/Codex support)

## Common Commands

### Backend (server/)
```bash
cd server
make build          # Build the Go binary
make run            # Run the server locally
make test           # Run tests
make install        # Install Go dependencies
make build-all      # Cross-platform build
```

### Frontend (web-client/)
```bash
cd web-client
npm run dev         # Start dev server (port 5173)
npm run build      # Production build
npm run lint       # Run ESLint
npm run test       # Run Vitest tests
```

### Docker
```bash
docker-compose up -d                    # Start all services
docker-compose --profile agent up -d     # Include agent-link containers
docker-compose logs -f                   # View logs
```

## Architecture

### Backend (Go)
- **Layered architecture**: handlers → services → repository → models
- **Database**: GORM with MySQL 8.0
- **API**: RESTful with `/api/v1/*` prefix
- **WebSocket**: gorilla/websocket at `/ws` endpoint
- **Auth**: JWT tokens with bcrypt password hashing

Key files:
- `server/cmd/server/main.go` - Entry point, dependency injection
- `server/internal/handlers/handlers.go` - HTTP handlers (all entities)
- `server/internal/services/services.go` - Business logic
- `server/internal/repository/repository.go` - Data access
- `server/internal/models/models.go` - GORM models
- `server/internal/websocket/websocket.go` - WebSocket hub

### Frontend (React + TypeScript)
- **Routing**: React Router v6
- **State**: Zustand stores
- **UI**: Ant Design 5.x with dark/light theme support
- **i18n**: i18next (zh-CN, en-US)
- **Terminal**: xterm.js for task interaction

Key files:
- `web-client/src/App.tsx` - Router and theme config
- `web-client/src/stores/authStore.ts` - Auth state (NOTE: currently uses mock data)
- `web-client/src/api/` - API clients
- `web-client/src/pages/` - Page components

## Database

Tables: users, groups, group_members, namespaces, agents, tasks, task_logs, agent_sessions, daily_stats

Migration files in `server/migrations/`.

## Security Notes

- CORS is currently permissive (allows all origins) - restrict in production
- WebSocket origin check is disabled - enable for production
- JWT secret in config.yaml should use environment variables in production

## Task Status Values

- `todo` - Not started
- `in_progress` - Currently being worked on
- `blocked` - Waiting for intervention
- `completed` - Finished

## Priority Values

- `low`, `medium`, `high`
