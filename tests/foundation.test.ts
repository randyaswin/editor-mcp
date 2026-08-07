import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import express from 'express';
import { Server } from 'http';
import { createMcpServer, startHttpServer } from '../src/index.js';
import { AUTH_TOKEN } from '../src/auth.js';

describe('MCP Server Foundation & Auth', () => {
  let serverInstance: Server;
  const testPort = 3099;

  beforeAll(() => {
    const mcpServer = createMcpServer();
    serverInstance = startHttpServer(mcpServer, testPort);
  });

  afterAll(() => {
    return new Promise<void>((resolve) => {
      serverInstance.close(() => resolve());
    });
  });

  it('should return 401 Unauthorized for /sse without Bearer token', async () => {
    const res = await fetch(`http://localhost:${testPort}/sse`);
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error).toContain('Unauthorized');
  });

  it('should return 401 Unauthorized for /message without Bearer token', async () => {
    const res = await fetch(`http://localhost:${testPort}/message`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({})
    });
    expect(res.status).toBe(401);
  });

  it('should allow /health check without auth', async () => {
    const res = await fetch(`http://localhost:${testPort}/health`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe('ok');
  });
});
