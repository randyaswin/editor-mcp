# Task List: MCP Code Agent (Docker + Tunnel)

- [x] ## Task 1: Initialize Project & Security Guidelines
  **Description:** Initialize TypeScript project with Node.js, `@modelcontextprotocol/sdk`, `zod`, and create `.env.example` with auth configuration.
  **Acceptance criteria:**
  - [x] `package.json` created with required dependencies
  - [x] `tsconfig.json` configured for ESNext/Node20 target
  - [x] `.env.example` contains sample tokens and paths
  **Verification:**
  - [x] `npm run build` or `npx tsc --noEmit` succeeds
  **Dependencies:** None
  **Files likely touched:**
  - `package.json`
  - `tsconfig.json`
  - `.env.example`
  **Estimated scope:** S

- [x] ## Task 2: Implement Stdio & Streamable HTTP Server Skeleton with Auth
  **Description:** Create entrypoint setting up `@modelcontextprotocol/sdk` supporting both stdio and HTTP transports with Bearer token authentication middleware.
  **Acceptance criteria:**
  - [x] Server initializes ping/health check tool
  - [x] HTTP endpoint requires `Authorization: Bearer <TOKEN>`
  - [x] Requests without valid token receive 401 response
  **Verification:**
  - [x] Automated test or curl request to HTTP port returns 401 without token and 200/MCP response with token
  **Dependencies:** Task 1
  **Files likely touched:**
  - `src/index.ts`
  - `src/auth.ts`
  **Estimated scope:** M

- [x] ## Checkpoint: Foundation
  - [x] Server builds and starts cleanly
  - [x] Auth middleware blocks unauthorized HTTP requests

- [x] ## Task 3: Implement Workspace State & Path Traversal Guard
  **Description:** Create workspace manager validating and normalizing paths to prevent any escape outside designated workspace root.
  **Acceptance criteria:**
  - [x] `set_workspace(path)` enforces path inside root whitelist
  - [x] `resolveWorkspacePath(relativePath)` throws error on `../` traversal or symlink escaping root
  **Verification:**
  - [x] Unit test verifies path traversal attempts fail safely
  **Dependencies:** Task 1
  **Files likely touched:**
  - `src/workspace-manager.ts`
  - `tests/workspace-manager.test.ts`
  **Estimated scope:** S

- [x] ## Task 4: Implement File Operations Tools
  **Description:** Expose file management tools (`read_file`, `write_file`, `list_dir`, `search_files`) mapped safely via `workspace-manager`.
  **Acceptance criteria:**
  - [x] `read_file` returns file contents up to size limit
  - [x] `write_file` supports create, overwrite, and append modes
  - [x] `list_dir` returns directory contents
  - [x] `search_files` greps pattern within workspace limits
  **Verification:**
  - [x] Integration tests verify reading and writing valid files inside workspace
  **Dependencies:** Task 3
  **Files likely touched:**
  - `src/tools/fs.ts`
  - `tests/fs-tools.test.ts`
  **Estimated scope:** M

- [x] ## Checkpoint: Filesystem Sandbox
  - [x] All filesystem operations function correctly inside workspace
  - [x] Path traversal attacks are rejected

- [x] ## Task 5: Setup Workspace Docker Image & Dockerode Wrapper
  **Description:** Define `Dockerfile.workspace` and implement `executor.ts` using `dockerode` to run commands inside an isolated sibling container.
  **Acceptance criteria:**
  - [x] `Dockerfile.workspace` includes required runtime tools (git, node, python)
  - [x] `executor.ts` executes commands via `docker exec` with timeout and resource constraints
  **Verification:**
  - [x] Test script runs command in container and captures stdout/stderr/exitCode
  **Dependencies:** Task 1
  **Files likely touched:**
  - `Dockerfile.workspace`
  - `src/docker/executor.ts`
  **Estimated scope:** M

- [x] ## Task 6: Implement Command & Git Execution Tools
  **Description:** Create tools for `run_command`, `git_status`, and `git_diff` using the Docker executor backend.
  **Acceptance criteria:**
  - [x] `run_command` executes command in `/workspace` directory of container
  - [x] Output includes stdout, stderr, and numeric exit code
  - [x] `git_status` and `git_diff` helper tools format output cleanly
  **Verification:**
  - [x] Tool execution test returns expected command output and exit codes
  **Dependencies:** Task 5
  **Files likely touched:**
  - `src/tools/exec.ts`
  - `src/tools/git.ts`
  **Estimated scope:** S

- [x] ## Checkpoint: Isolated Execution
  - [x] Commands run safely within workspace container
  - [x] Timeouts and non-zero exit codes are handled gracefully

- [x] ## Task 7: Setup Docker Compose & Server Dockerfile
  **Description:** Create `Dockerfile.server` and `docker-compose.yml` linking MCP server, Docker socket proxy, and workspace container setup.
  **Acceptance criteria:**
  - [x] `docker-compose.yml` defines `mcp-server` and `cloudflared` services
  - [x] Mounts workspace directory and Docker socket appropriately
  **Verification:**
  - [x] `docker compose config` validates without errors
  **Dependencies:** Task 2, Task 5
  **Files likely touched:**
  - `Dockerfile.server`
  - `docker-compose.yml`
  **Estimated scope:** S

- [x] ## Task 8: Configure Cloudflare Tunnel Integration & Audit Logging
  **Description:** Add logging middleware for tool audit trail (`logs/`) and complete `cloudflared` tunnel setup configuration.
  **Acceptance criteria:**
  - [x] Tool invocations are logged with timestamp, tool name, and success status
  - [x] `cloudflared` service connects to specified tunnel token
  **Verification:**
  - [x] System end-to-end verification via HTTP transport and tunnel endpoint
  **Dependencies:** Task 7
  **Files likely touched:**
  - `src/logger.ts`
  - `docker-compose.yml`
  **Estimated scope:** S

- [x] ## Checkpoint: Complete
  - [x] Full MCP server runs in Docker container
  - [x] Authenticated requests over Tunnel work end-to-end
