import { getCurrentWorkspace } from './src/workspace-manager.js';
console.log('Current workspace:', getCurrentWorkspace());
const hostWorkspaceRoot = process.env.HOST_WORKSPACE_ROOT || process.env.WORKSPACE_ROOT || '/mnt/data/REPO/editor-mcp/workspaces';
console.log('hostWorkspaceRoot:', hostWorkspaceRoot);
console.log('hostWorkspacePath:', getCurrentWorkspace().replace(/^\/app\/workspaces/, hostWorkspaceRoot));
