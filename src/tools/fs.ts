import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import fs from 'fs';
import path from 'path';
import { resolveWorkspacePath, setWorkspace, getCurrentWorkspace } from '../workspace-manager.js';

const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB limit for read_file

export function registerFsTools(server: McpServer): void {
  server.tool(
    'set_workspace',
    'Set or switch the active workspace directory',
    { path: z.string().describe('Relative path or subfolder name within allowed workspace root') },
    async (args) => {
      try {
        const newPath = setWorkspace(args.path);
        return {
          content: [{ type: 'text', text: `Active workspace successfully set to: ${newPath}` }]
        };
      } catch (err: any) {
        return {
          isError: true,
          content: [{ type: 'text', text: `Error setting workspace: ${err.message}` }]
        };
      }
    }
  );

  server.tool(
    'read_file',
    'Read content of a file within the workspace',
    { filePath: z.string().describe('Relative path of the file to read') },
    async (args) => {
      try {
        const fullPath = resolveWorkspacePath(args.filePath);
        if (!fs.existsSync(fullPath)) {
          return {
            isError: true,
            content: [{ type: 'text', text: `File not found: ${args.filePath}` }]
          };
        }

        const stat = fs.statSync(fullPath);
        if (stat.size > MAX_FILE_SIZE) {
          return {
            isError: true,
            content: [{ type: 'text', text: `File size exceeds 5MB limit: ${args.filePath}` }]
          };
        }

        const content = fs.readFileSync(fullPath, 'utf-8');
        return {
          content: [{ type: 'text', text: content }]
        };
      } catch (err: any) {
        return {
          isError: true,
          content: [{ type: 'text', text: `Error reading file: ${err.message}` }]
        };
      }
    }
  );

  server.tool(
    'write_file',
    'Write or update content of a file within the workspace',
    {
      filePath: z.string().describe('Relative path of the file to write'),
      content: z.string().describe('Content to write to the file'),
      mode: z.enum(['create', 'overwrite', 'append']).default('overwrite').describe('Write mode')
    },
    async (args) => {
      try {
        const fullPath = resolveWorkspacePath(args.filePath);
        const exists = fs.existsSync(fullPath);

        if (args.mode === 'create' && exists) {
          return {
            isError: true,
            content: [{ type: 'text', text: `File already exists: ${args.filePath}` }]
          };
        }

        const dir = path.dirname(fullPath);
        if (!fs.existsSync(dir)) {
          fs.mkdirSync(dir, { recursive: true });
        }

        if (args.mode === 'append') {
          fs.appendFileSync(fullPath, args.content, 'utf-8');
        } else {
          fs.writeFileSync(fullPath, args.content, 'utf-8');
        }

        return {
          content: [{ type: 'text', text: `Successfully wrote to ${args.filePath} (${args.mode})` }]
        };
      } catch (err: any) {
        return {
          isError: true,
          content: [{ type: 'text', text: `Error writing file: ${err.message}` }]
        };
      }
    }
  );

  server.tool(
    'list_dir',
    'List files and subdirectories in a workspace directory',
    { dirPath: z.string().optional().default('.').describe('Relative directory path') },
    async (args) => {
      try {
        const fullPath = resolveWorkspacePath(args.dirPath || '.');
        if (!fs.existsSync(fullPath)) {
          return {
            isError: true,
            content: [{ type: 'text', text: `Directory not found: ${args.dirPath}` }]
          };
        }

        const entries = fs.readdirSync(fullPath, { withFileTypes: true });
        const list = entries.map((e) => {
          const type = e.isDirectory() ? 'DIR' : 'FILE';
          return `[${type}] ${e.name}`;
        });

        return {
          content: [{ type: 'text', text: list.join('\n') || '(empty directory)' }]
        };
      } catch (err: any) {
        return {
          isError: true,
          content: [{ type: 'text', text: `Error listing directory: ${err.message}` }]
        };
      }
    }
  );

  server.tool(
    'search_files',
    'Search for text/patterns across workspace files',
    {
      query: z.string().describe('Search query text'),
      subDir: z.string().optional().default('.').describe('Subdirectory to search inside')
    },
    async (args) => {
      try {
        const fullPath = resolveWorkspacePath(args.subDir || '.');
        if (!fs.existsSync(fullPath)) {
          return {
            isError: true,
            content: [{ type: 'text', text: `Directory not found: ${args.subDir}` }]
          };
        }

        const results: string[] = [];

        function walk(currentDir: string) {
          const files = fs.readdirSync(currentDir, { withFileTypes: true });
          for (const file of files) {
            const p = path.join(currentDir, file.name);
            if (file.isDirectory()) {
              if (file.name !== 'node_modules' && file.name !== '.git') {
                walk(p);
              }
            } else if (file.isFile()) {
              try {
                const text = fs.readFileSync(p, 'utf-8');
                if (text.includes(args.query)) {
                  const rel = path.relative(getCurrentWorkspace(), p);
                  results.push(rel);
                }
              } catch {
                // Skip unreadable / binary files
              }
            }
          }
        }

        walk(fullPath);

        return {
          content: [{ type: 'text', text: results.length ? results.join('\n') : 'No matching files found' }]
        };
      } catch (err: any) {
        return {
          isError: true,
          content: [{ type: 'text', text: `Error searching files: ${err.message ? err.message.replace(getCurrentWorkspace(), '') : 'Search failed'}` }]
        };
      }
    }
  );
}
