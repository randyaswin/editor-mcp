import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { executeInContainer } from '../docker/executor.js';

export function registerExecTools(server: McpServer): void {
  server.tool(
    'run_command',
    'Execute flexible arbitrary CLI shell commands inside isolated workspace container',
    {
      command: z.string().describe('Shell command to execute (supports pipes, chaining && ||, etc.)'),
      workingDir: z.string().optional().default('.').describe('Subdirectory inside workspace to run command in'),
      env: z.record(z.string()).optional().describe('Optional environment variables for command execution'),
      timeoutMs: z.number().optional().default(60000).describe('Timeout in milliseconds')
    },
    async (args) => {
      const result = await executeInContainer(args.command, args.workingDir, args.timeoutMs, args.env);
      const textOutput = `Exit Code: ${result.exitCode}\n--- STDOUT ---\n${result.stdout || '(empty)'}\n--- STDERR ---\n${result.stderr || '(empty)'}`;

      return {
        isError: result.exitCode !== 0,
        content: [{ type: 'text', text: textOutput }]
      };
    }
  );
}
