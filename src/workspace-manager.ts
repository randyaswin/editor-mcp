import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';

dotenv.config();

const ALLOWED_ROOT = path.resolve(process.env.WORKSPACE_ROOT || path.join(process.cwd(), 'workspaces'));

let currentWorkspaceDir = path.join(ALLOWED_ROOT, process.env.DEFAULT_WORKSPACE || 'default');

// Ensure root and default workspace directory exist
if (!fs.existsSync(ALLOWED_ROOT)) {
  fs.mkdirSync(ALLOWED_ROOT, { recursive: true });
}
if (!fs.existsSync(currentWorkspaceDir)) {
  fs.mkdirSync(currentWorkspaceDir, { recursive: true });
}

export function getAllowedRoot(): string {
  return ALLOWED_ROOT;
}

export function getCurrentWorkspace(): string {
  return currentWorkspaceDir;
}

export function setWorkspace(targetPath: string): string {
  const resolved = path.resolve(ALLOWED_ROOT, targetPath);

  // Path Traversal Security Guard
  if (!resolved.startsWith(ALLOWED_ROOT)) {
    throw new Error(`Security Violation: Target workspace path '${targetPath}' is outside the allowed root directory.`);
  }

  if (!fs.existsSync(resolved)) {
    fs.mkdirSync(resolved, { recursive: true });
  }

  const stat = fs.statSync(resolved);
  if (!stat.isDirectory()) {
    throw new Error(`Invalid workspace path: '${targetPath}' is not a directory.`);
  }

  currentWorkspaceDir = resolved;
  return currentWorkspaceDir;
}

export function resolveWorkspacePath(relativePath: string): string {
  const resolvedPath = path.resolve(currentWorkspaceDir, relativePath);

  // Prevent path traversal outside of the current active workspace
  if (!resolvedPath.startsWith(currentWorkspaceDir)) {
    throw new Error(`Security Violation: Access denied for path '${relativePath}' outside active workspace.`);
  }

  // Symlink Guard
  if (fs.existsSync(resolvedPath)) {
    const realPath = fs.realpathSync(resolvedPath);
    if (!realPath.startsWith(ALLOWED_ROOT)) {
      throw new Error(`Security Violation: Symlink target '${realPath}' points outside the allowed root directory.`);
    }
  }

  return resolvedPath;
}
