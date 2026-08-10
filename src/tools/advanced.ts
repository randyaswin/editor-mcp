import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { resolveWorkspacePath, getCurrentWorkspace } from '../workspace-manager.js';
import { executeInContainer } from '../docker/executor.js';
import fs from 'fs';
import path from 'path';

export function registerAdvancedTools(server: McpServer): void {
  // 1. replace_file_content (Single contiguous string replacement)
  server.tool(
    'replace_file_content',
    'Edit an existing file by replacing exact target string with replacement string',
    {
      filePath: z.string().describe('Relative file path within active workspace'),
      targetContent: z.string().describe('Exact target string to be replaced (must be unique)'),
      replacementContent: z.string().describe('Replacement content')
    },
    async (args) => {
      try {
        const targetStr = args.targetContent;
        const replaceStr = args.replacementContent;

        const fullPath = resolveWorkspacePath(args.filePath);
        if (!fs.existsSync(fullPath)) {
          return {
            isError: true,
            content: [{ type: 'text', text: `File not found: ${args.filePath}` }]
          };
        }

        const original = fs.readFileSync(fullPath, 'utf-8');
        const matchesCount = original.split(targetStr).length - 1;

        if (matchesCount === 0) {
          return {
            isError: true,
            content: [{ type: 'text', text: `Target content not found in file: ${args.filePath}` }]
          };
        }

        if (matchesCount > 1) {
          return {
            isError: true,
            content: [{ type: 'text', text: `Error: Target content appears ${matchesCount} times in ${args.filePath}. Please provide a more unique target string.` }]
          };
        }

        const updated = original.replace(targetStr, replaceStr);
        fs.writeFileSync(fullPath, updated, 'utf-8');

        return {
          content: [{ type: 'text', text: `Successfully updated ${args.filePath}` }]
        };
      } catch (err: any) {
        return {
          isError: true,
          content: [{ type: 'text', text: `Error replacing content: ${err.message}` }]
        };
      }
    }
  );

  // 2. ripgrep_search (Fast regex pattern search across workspace)
  server.tool(
    'ripgrep_search',
    'Perform high-speed regex or literal pattern search across files using ripgrep',
    {
      query: z.string().describe('Pattern or query string'),
      isRegex: z.boolean().optional().default(false).describe('Treat query as regular expression'),
      caseInsensitive: z.boolean().optional().default(true).describe('Case insensitive search'),
      subDir: z.string().optional().default('.').describe('Subdirectory relative path')
    },
    async (args) => {
      try {
        const flags = [];
        if (args.caseInsensitive) flags.push('-i');
        if (!args.isRegex) flags.push('-F');

        const queryStr = args.query || '.';
        const searchPath = args.subDir || '.';

        const cmd = `rg ${flags.join(' ')} -n --column -- ${JSON.stringify(queryStr)} ${JSON.stringify(searchPath)}`;
        const result = await executeInContainer(cmd);

        return {
          isError: result.exitCode !== 0 && result.exitCode !== 1, // 1 means no match in rg
          content: [{ type: 'text', text: result.stdout || 'No matching results found.' }]
        };
      } catch (err: any) {
        return {
          isError: true,
          content: [{ type: 'text', text: `Error executing ripgrep: ${err.message}` }]
        };
      }
    }
  );

  // 3. get_file_tree (Hierarchical directory tree structure)
  server.tool(
    'get_file_tree',
    'Generate a visual directory tree structure of workspace files',
    {
      dirPath: z.string().optional().default('.').describe('Relative directory path'),
      maxDepth: z.number().optional().default(3).describe('Maximum recursion depth')
    },
    async (args) => {
      try {
        const fullPath = resolveWorkspacePath(args.dirPath || '.');
        if (!fs.existsSync(fullPath)) {
          return {
            isError: true,
            content: [{ type: 'text', text: `Directory not found: ${args.dirPath}` }]
          };
        }

        function buildTree(currentDir: string, depth: number): string[] {
          if (depth > args.maxDepth) return ['... (max depth reached)'];
          const entries = fs.readdirSync(currentDir, { withFileTypes: true });
          const lines: string[] = [];

          for (const entry of entries) {
            if (entry.name === 'node_modules' || entry.name === '.git') continue;
            const isDir = entry.isDirectory();
            const prefix = '  '.repeat(depth) + (isDir ? '📁 ' : '📄 ');
            lines.push(`${prefix}${entry.name}`);

            if (isDir) {
              lines.push(...buildTree(path.join(currentDir, entry.name), depth + 1));
            }
          }
          return lines;
        }

        const treeLines = buildTree(fullPath, 0);
        return {
          content: [{ type: 'text', text: treeLines.join('\n') || '(empty directory)' }]
        };
      } catch (err: any) {
        return {
          isError: true,
          content: [{ type: 'text', text: `Error generating file tree: ${err.message}` }]
        };
      }
    }
  );

  // 4. get_environment_info (Runtime CLI tools & Environment Audit)
  server.tool(
    'get_environment_info',
    'Get version information for available CLI developer tools (node, npm, python, git, docker, gcc, etc.)',
    {},
    async () => {
      const cmd = `echo "--- Node ---" && node -v && echo "--- NPM ---" && npm -v && echo "--- Python ---" && python3 --version && echo "--- Git ---" && git --version && echo "--- Ripgrep ---" && rg --version | head -n 1 && echo "--- GCC ---" && gcc --version | head -n 1`;
      const result = await executeInContainer(cmd);

      return {
        content: [{ type: 'text', text: result.stdout || result.stderr }]
      };
    }
  );
}
