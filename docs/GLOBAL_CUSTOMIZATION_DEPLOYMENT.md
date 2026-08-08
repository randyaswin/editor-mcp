# Portable Global Customization Package for Editor MCP

This document provides instructions for deploying the `editor-mcp` **Global Customization** package onto external machines or AI agent environments (such as Claude Code, Cursor, Antigravity CLI on target servers, etc.).

---

## 📂 Target File Structure for Deployment

On the target machine or external environment, construct the following folder hierarchy inside the global agent configuration directory (typically `~/.gemini/config` or `~/.claude`):

```
<GLOBAL_CONFIG_ROOT>/
├── mcp_config.json
├── skills/
│   └── editor-mcp/
│       └── SKILL.md
└── rules/
    └── editor-mcp.md
```

---

## 1. File `mcp_config.json` (MCP Server Registration)

Save or merge the following configuration into `<GLOBAL_CONFIG_ROOT>/mcp_config.json`:

```json
{
  "mcpServers": {
    "editor-mcp": {
      "url": "https://<YOUR-TUNNEL-SUBDOMAIN>.yourdomain.com/sse",
      "headers": {
        "Authorization": "Bearer <YOUR_AUTH_TOKEN>"
      }
    }
  }
}
```

---

## 2. File `skills/editor-mcp/SKILL.md` (Global Skill)

Copy the contents of [`skills/editor-mcp/SKILL.md`](file:///mnt/data/REPO/editor-mcp/skills/editor-mcp/SKILL.md) from this project to `<GLOBAL_CONFIG_ROOT>/skills/editor-mcp/SKILL.md` on the target machine.

---

## 3. File `rules/editor-mcp.md` (Global Safety Rules)

Create `<GLOBAL_CONFIG_ROOT>/rules/editor-mcp.md` on the target machine with the following content:

```markdown
# Editor MCP — Safety & Operational Protocol

- **Workspace Boundary:** All file and CLI operations via `editor-mcp` must remain strictly within the active workspace root. Path traversal (`../`) and external symlink targets are forbidden.
- **Read Before Overwrite:** Always call `read_file` prior to modifying files with `write_file(..., mode="overwrite")`.
- **Destructive Command Warning:** Always inform the user and request approval before running destructive shell commands via `run_command` (e.g., `rm -rf`, `git reset --hard`, `DROP TABLE`).
```
