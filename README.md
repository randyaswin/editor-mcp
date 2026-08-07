# Editor MCP — Model Context Protocol Code Agent

A secure, isolated Model Context Protocol (MCP) server providing code editor functionality (`read_file`, `write_file`, `list_dir`, `search_files`, `set_workspace`, `run_command`, `git_status`, `git_diff`). Designed to run in Docker and be exposed publicly via Cloudflare Tunnel for secure remote AI pair programming.

---

## 🏗 Architecture & Security Model

```
[LLM Client / Connector]
           │
           ▼  HTTPS (Streamable HTTP + Bearer Token Auth)
  [Cloudflare Tunnel]
           │
           ▼
 [MCP Server Container]  ──(bind mount)──► Host Workspace Files
           │
           ▼  (Docker Socket / API)
[Workspace Container]   ◄── Isolated CLI execution (`run_command`)
```

### Key Security & Capability Features
- **Path Traversal Protection:** All file operations validate resolved paths against designated `WORKSPACE_ROOT` whitelist. Symlinks pointing outside the workspace root are automatically blocked.
- **Isolated & Flexible CLI Execution:** `run_command` executes arbitrary, complex shell commands (chaining `&&`, `||`, pipes `|`, redirects) inside a dedicated sibling Docker container (`mcp-workspace:latest`).
- **Rich Developer Toolset:** The workspace container includes `bash`, `git`, `node`, `npm`, `python3`, `pip`, `curl`, `wget`, `jq`, `ripgrep`, `build-base` (gcc/g++/make), `tar`, `zip`, `unzip`, and `openssh-client`.
- **Custom Environment Variables:** `run_command` supports passing dynamic key-value environment variables per execution.
- **Bearer Token Auth:** Mandated Bearer token authentication on all HTTP/SSE MCP endpoints.

---

## 🛠 Quick Start

### 1. Requirements
- Node.js 20+
- Docker & Docker Compose

### 2. Environment Setup
Copy the sample environment file and adjust your settings:
```bash
cp .env.example .env
```

Key environment variables in `.env`:
- `PORT`: Server HTTP port (default `3000`)
- `AUTH_TOKEN`: Static Bearer token required for clients
- `WORKSPACE_ROOT`: Directory path on host storing target projects
- `TUNNEL_TOKEN`: Cloudflare Tunnel token

### 3. Local Development & Testing

Build TypeScript source files:
```bash
npm run build
```

Run test suite:
```bash
npm test
```

### 4. Docker Compose Deployment

Run both the MCP server and Cloudflare Tunnel:
```bash
docker compose up -d
```

---

## 🧰 Available MCP Tools

| Tool Name | Description | Key Parameters |
|-----------|-------------|----------------|
| `ping` | Health check tool | `message` (optional) |
| `set_workspace` | Set active subfolder workspace | `path` |
| `read_file` | Read file contents (up to 5MB) | `filePath` |
| `write_file` | Create/overwrite/append file | `filePath`, `content`, `mode` |
| `list_dir` | List files and directories | `dirPath` |
| `search_files` | Grep text pattern across workspace | `query`, `subDir` |
| `run_command` | Execute CLI command inside container | `command`, `workingDir`, `timeoutMs` |
| `git_status` | Get git repository status | None |
| `git_diff` | Get uncommitted or staged changes | `staged` (boolean) |

---

## 📜 License
MIT
