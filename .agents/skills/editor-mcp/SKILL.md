---
name: editor-mcp
description: Perform remote code editing, file manipulation, and isolated CLI command execution via the Editor MCP Server.
---

# Editor MCP Client Skill

Use this skill whenever you need to interact with the remote `editor-mcp` server to read/write files, list directories, search files, execute shell commands, or check git status in an isolated workspace.

---

## 🌐 Server Connection Configuration

To connect this skill to your live `editor-mcp` server endpoint, configure your MCP client or specify the connection details below:

- **Server URL (Cloudflare Tunnel / HTTP SSE):** `https://<YOUR-TUNNEL-SUBDOMAIN>.yourdomain.com/sse` *(or `http://localhost:3000/sse` for local test)*
- **Message Post Endpoint:** `https://<YOUR-TUNNEL-SUBDOMAIN>.yourdomain.com/message`
- **Authentication:** `Authorization: Bearer <YOUR_AUTH_TOKEN>` or standard OAuth 2.0 (for Gemini compatibility)

---

## 🔒 Security & Operational Rules

1. **Workspace Boundary:** All operations are relative to the active workspace. Never attempt path traversal (`../`) or symlinks pointing outside the designated root.
2. **Read Before Overwrite:** Always invoke `read_file` before overwriting an existing file using `write_file(..., mode="overwrite")`.
3. **Command Transparency:** Explain what command you are going to run before executing potentially destructive commands using `run_command`.

---

## 🧰 Available Tools Reference

### 1. Workspace Management
- `set_workspace(path)`: Switch or select active workspace subfolder.
  - `path` *(string)*: Relative subfolder path within workspace root.

### 2. Filesystem Operations
- `read_file(filePath)`: Read file contents (up to 5MB limit).
  - `filePath` *(string)*: Relative path to file.
- `write_file(filePath, content, mode)`: Write file contents.
  - `filePath` *(string)*: Target file path.
  - `content` *(string)*: Content string.
  - `mode` *(string)*: `"create"` | `"overwrite"` | `"append"` (default: `"overwrite"`).
- `list_dir(dirPath)`: List directory contents.
  - `dirPath` *(string, optional)*: Target directory (default: `"."`).
- `search_files(query, subDir)`: Search text patterns across files.
  - `query` *(string)*: Text string to search for.
  - `subDir` *(string, optional)*: Subdirectory to limit search (default: `"."`).

### 3. Isolated CLI Command Execution
- `run_command(command, workingDir, env, timeoutMs)`: Execute shell commands inside isolated Docker container (`mcp-workspace:latest`).
  - `command` *(string)*: Arbitrary shell command (supports pipes `|`, chaining `&&`/`||`, redirects `>`).
  - `workingDir` *(string, optional)*: Subdirectory relative to workspace (default: `"."`).
  - `env` *(object, optional)*: Key-value map of custom environment variables.
  - `timeoutMs` *(number, optional)*: Max execution timeout in ms (default: `60000`).

### 4. Git Version Control Tools
- `git_status()`: Get git repository status.
- `git_diff(staged)`: Get git diff.
  - `staged` *(boolean, optional)*: Set `true` for staged changes.

---

## 💡 Typical Workflow Example

1. **Check active workspace:**
   ```json
   set_workspace({"path": "default"})
   ```

2. **Inspect directory structure:**
   ```json
   list_dir({"dirPath": "."})
   ```

3. **Read existing file before modifying:**
   ```json
   read_file({"filePath": "src/index.ts"})
   ```

4. **Modify file:**
   ```json
   write_file({"filePath": "src/index.ts", "content": "...", "mode": "overwrite"})
   ```

5. **Run test / build command inside container:**
   ```json
   run_command({"command": "npm test && npm run build"})
   ```
