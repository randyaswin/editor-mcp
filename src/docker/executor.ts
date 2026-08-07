import Docker from 'dockerode';
import dotenv from 'dotenv';
import { getCurrentWorkspace } from '../workspace-manager.js';

dotenv.config();

const docker = new Docker({ socketPath: process.env.DOCKER_SOCKET || '/var/run/docker.sock' });
const WORKSPACE_IMAGE = process.env.WORKSPACE_IMAGE || 'mcp-workspace:latest';
const DEFAULT_TIMEOUT = parseInt(process.env.MAX_EXEC_TIMEOUT_MS || '60000', 10);

export interface ExecResult {
  exitCode: number;
  stdout: string;
  stderr: string;
}

export async function executeInContainer(
  command: string,
  workingDirRelative: string = '.',
  timeoutMs: number = DEFAULT_TIMEOUT,
  envVars?: Record<string, string>
): Promise<ExecResult> {
  const hostWorkspacePath = getCurrentWorkspace();

  let container: Docker.Container | null = null;
  try {
    // Spawn sibling workspace container
    container = await docker.createContainer({
      Image: WORKSPACE_IMAGE,
      Cmd: ['/bin/bash', '-c', command],
      WorkingDir: `/workspace/${workingDirRelative}`.replace(/\/+/g, '/'),
      Env: envVars ? Object.entries(envVars).map(([k, v]) => `${k}=${v}`) : [],
      HostConfig: {
        Binds: [`${hostWorkspacePath}:/workspace:rw`],
        Memory: 512 * 1024 * 1024, // 512MB RAM limit
        NanoCpus: 1000000000, // 1 CPU limit
        AutoRemove: true
      },
      Tty: false
    });

    await container.start();

    // Stream logs / output
    const logStream = await container.logs({
      follow: true,
      stdout: true,
      stderr: true
    });

    let stdout = '';
    let stderr = '';

    // Parse Docker multiplexed log stream
    logStream.on('data', (chunk: Buffer) => {
      let offset = 0;
      while (offset < chunk.length) {
        if (offset + 8 > chunk.length) break;
        const streamType = chunk.readUInt8(offset);
        const size = chunk.readUInt32BE(offset + 4);
        const content = chunk.subarray(offset + 8, offset + 8 + size).toString('utf-8');
        if (streamType === 1) stdout += content;
        else if (streamType === 2) stderr += content;
        offset += 8 + size;
      }
    });

    // Timeout safety race
    const waitPromise = container.wait();
    const timeoutPromise = new Promise<{ StatusCode: number }>((_, reject) =>
      setTimeout(() => reject(new Error(`Execution timed out after ${timeoutMs}ms`)), timeoutMs)
    );

    const result = await Promise.race([waitPromise, timeoutPromise]);

    return {
      exitCode: result.StatusCode,
      stdout: stdout.trim(),
      stderr: stderr.trim()
    };
  } catch (err: any) {
    if (container) {
      try {
        await container.kill();
      } catch {
        // Container might already be stopped/removed
      }
    }
    return {
      exitCode: 126,
      stdout: '',
      stderr: err.message || 'Execution error'
    };
  }
}
