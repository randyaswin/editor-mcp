# Implementation Plan: MCP Code Agent (Docker + Tunnel)

## Overview
Build a secure Model Context Protocol (MCP) server providing code editor capability (`read_file`, `write_file`, `list_dir`, `search_files`, `set_workspace`, `run_command`, `git_status`, `git_diff`). The server will run in Docker, expose HTTP transport with Bearer token authentication via Cloudflare Tunnel, and execute commands in an isolated workspace container to minimize host attack vectors.

## Architecture Decisions
- **SDK & Transport:** Node.js/TypeScript using `@modelcontextprotocol/sdk` with Streamable HTTP transport.
- **Isolations:** Sibling container architecture via Docker API (`dockerode`). Main MCP server handles files and dispatches `run_command` execution to an isolated workspace container.
- **Security:** Bearer token authentication middleware, strict path normalization & whitelist validation against path traversal attacks.

## Task List

### Phase 0: Requirement & Threat Model Setup
- [ ] Task 1: Initialize Project & Security Guidelines (`tasks/plan.md`, `.env.example`, `package.json`)

### Phase 1: Skeleton MCP Server & Transport Foundation
- [ ] Task 2: Implement Stdio & Streamable HTTP Server Skeleton with Bearer Token Auth (`src/index.ts`, `src/auth.ts`)

### Checkpoint: Foundation
- [ ] Stdio and HTTP endpoints initialize cleanly
- [ ] Unauthorized HTTP requests are rejected with 401 Unauthorized

### Phase 2: Filesystem & Workspace Management Tools
- [ ] Task 3: Implement Workspace State & Path Traversal Guard (`src/workspace-manager.ts`)
- [ ] Task 4: Implement File Operations Tools (`src/tools/fs.ts` for `read_file`, `write_file`, `list_dir`, `search_files`)

### Checkpoint: Filesystem Sandbox
- [ ] Filesystem operations succeed inside the workspace
- [ ] Path traversal attempts (`../`, symlinks) strictly throw error

### Phase 3: Isolated Command Execution Engine
- [ ] Task 5: Setup Workspace Docker Image & Dockerode Wrapper (`Dockerfile.workspace`, `src/docker/executor.ts`)
- [ ] Task 6: Implement Command & Git Execution Tools (`src/tools/exec.ts`, `src/tools/git.ts`)

### Checkpoint: Isolated Execution
- [ ] `run_command` runs inside the workspace container with timeout limits
- [ ] Output formatting correctly isolates stdout, stderr, and exit codes

### Phase 4: Containerization & Cloudflare Tunnel Deployment
- [ ] Task 7: Setup Docker Compose & Dockerfile Server (`Dockerfile.server`, `docker-compose.yml`)
- [ ] Task 8: Configure Cloudflare Tunnel integration & logging (`logs/`, audit middleware)

### Checkpoint: Production Readiness & End-to-End
- [ ] Docker Compose starts all services (`mcp-server`, `cloudflared`) cleanly
- [ ] Verification tests pass through external network / tunnel endpoint

## Risks and Mitigations
| Risk | Impact | Mitigation |
|------|--------|------------|
| Path Traversal escape via symlink/`..` | High | Strict path resolving via `path.resolve` and verification against `allowedWorkspaceRoot` |
| RCE / Arbitrary command execution on host | High | Delegate command execution to isolated Docker container without host access |
| Unauthorized public access via Tunnel | High | Mandatory static/rotating Bearer token authentication middleware on all MCP HTTP endpoints |

## Open Questions
- Should workspace execution container allow outgoing network access (e.g. for `npm install`), or be full offline sandbox by default?
