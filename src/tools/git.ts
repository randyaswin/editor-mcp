import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { executeInContainer } from '../docker/executor.js';

export function registerGitTools(server: McpServer): void {
  server.tool(
    'git_status',
    'Get git status of active workspace repository',
    {},
    async () => {
      const result = await executeInContainer('git status');
      return {
        isError: result.exitCode !== 0,
        content: [{ type: 'text', text: result.stdout || result.stderr || 'Git status executed' }]
      };
    }
  );

  server.tool(
    'git_diff',
    'Get git diff of changes in active workspace repository',
    { staged: z.boolean().optional().default(false).describe('Show staged changes') },
    async (args) => {
      const cmd = args.staged ? 'git diff --staged' : 'git diff';
      const result = await executeInContainer(cmd);
      return {
        isError: result.exitCode !== 0,
        content: [{ type: 'text', text: result.stdout || result.stderr || 'No changes detected' }]
      };
    }
  );
}
