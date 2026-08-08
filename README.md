# Editor MCP — Model Context Protocol Code Agent

A secure, isolated, and feature-complete Model Context Protocol (MCP) server providing full code editor functionality (`read_file`, `write_file`, `list_dir`, `search_files`, `set_workspace`, `run_command`, `git_status`, `git_diff`).

Designed to run inside Docker and be exposed securely via Cloudflare Tunnel for remote AI pair programming from any MCP-compatible LLM client (Claude, Cursor, Antigravity, etc.).

---

## 🇲🇨 Ringkasan (Bahasa Indonesia)

Editor MCP ini memberikan akses terkontrol dan aman bagi AI agent/LLM untuk melakukan aktivitas coding langsung di direktori lokal user:
- **Keamanan Sandbox:** File di luar workspace dilindungi oleh guard path traversal & symlink.
- **Eksekusi CLI Terisolasi:** Perintah `run_command` tidak berjalan di host utama melainkan di *sibling container* terpisah (`mcp-workspace:latest`) dengan batas CPU/RAM.
- **Perkakas Developer Lengkap:** Container eksekusi sudah dilengkapi dengan toolchain lengkap (`bash`, `git`, `nodejs`, `npm`, `python3`, `pip`, `curl`, `wget`, `jq`, `ripgrep`, `build-base`/gcc/make, `tar`, `zip`, `unzip`, `openssh`).
- **Eksekusi Fleksibel:** Mendukung perintah shell kompleks (piping `|`, chaining `&&`/`||`, redirect `>`) dan passing environment variable kustom (`env`).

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
- **Path Traversal Guard:** All file operations validate resolved paths against designated `WORKSPACE_ROOT` whitelist. Symlinks pointing outside the workspace root are automatically blocked.
- **Isolated & Flexible CLI Execution:** `run_command` executes arbitrary, complex shell commands (chaining `&&`, `||`, pipes `|`, redirects) inside a dedicated sibling Docker container (`mcp-workspace:latest`).
- **Rich Developer Toolset:** The workspace container includes `bash`, `git`, `node`, `npm`, `python3`, `pip`, `curl`, `wget`, `jq`, `ripgrep`, `build-base` (gcc/g++/make), `tar`, `zip`, `unzip`, and `openssh-client`.
- **Custom Environment Variables:** `run_command` supports passing dynamic key-value environment variables per execution.
- **Audit Logging:** Every tool call is logged with timestamps to `logs/audit.log`.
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
- `WORKSPACE_ROOT`: Directory path on host storing target projects (default `./workspaces`)
- `DEFAULT_WORKSPACE`: Subfolder name inside `WORKSPACE_ROOT` (default `default`)
- `WORKSPACE_IMAGE`: Docker image name for execution container (default `mcp-workspace:latest`)
- `TUNNEL_TOKEN`: Cloudflare Tunnel token

### 3. Local Development & Testing

Build TypeScript source files:
```bash
npm run build
```

Run test suites:
```bash
# Security & path traversal tests
node dist/runner-fs.js

# Full End-to-End HTTP & Auth verification
node dist/runner-e2e.js
```

### 4. Docker Compose Deployment

Run both the MCP server and Cloudflare Tunnel:
```bash
docker compose up -d
```

---

## 🧰 Detailed MCP Tools Specification

| Tool Name | Description | Parameters |
|-----------|-------------|------------|
| `ping` | Health check and sanity test tool | `message` *(string, optional)* |
| `set_workspace` | Set or switch the active workspace subfolder | `path` *(string, required)* — relative path within workspace root |
| `read_file` | Read content of a file within active workspace (up to 5MB limit) | `filePath` *(string, required)* |
| `write_file` | Write, overwrite, or append content to a file | `filePath` *(string)*, `content` *(string)*, `mode` *(enum: `create` \| `overwrite` \| `append`, default: `overwrite`)* |
| `list_dir` | List files and subdirectories in a directory | `dirPath` *(string, optional, default: `.`)* |
| `search_files` | Search for text/patterns across workspace files using recursive grep | `query` *(string, required)*, `subDir` *(string, optional, default: `.`)* |
| `run_command` | Execute arbitrary CLI shell commands inside isolated workspace container | `command` *(string, required)*, `workingDir` *(string, optional, default: `.`)*, `env` *(object/map, optional)*, `timeoutMs` *(number, optional, default: `60000`)* |
| `git_status` | Get git repository status of active workspace | None |
| `git_diff` | Get uncommitted or staged git changes | `staged` *(boolean, optional, default: `false`)* |

---

## 📑 Governance & Guidelines
For LLM agent operational guidelines and behavioral rules, see [AGENT.md](file:///mnt/data/REPO/editor-mcp/AGENT.md).

---

## 📜 License
MIT

