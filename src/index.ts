import express, { Request, Response } from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { SSEServerTransport } from '@modelcontextprotocol/sdk/server/sse.js';
import { z } from 'zod';
import { authenticateBearerToken, generateTokenPair, verifySignedToken } from './auth.js';

import { registerFsTools } from './tools/fs.js';
import { registerExecTools } from './tools/exec.js';
import { registerGitTools } from './tools/git.js';
import { registerAdvancedTools } from './tools/advanced.js';
import { registerBrowserTools } from './tools/browser.js';

dotenv.config();

const PORT = parseInt(process.env.PORT || '3000', 10);

export function createMcpServer(): McpServer {
  const server = new McpServer({
    name: 'editor-mcp',
    version: '1.0.0'
  });

  // Register all tool suites
  registerFsTools(server);
  registerExecTools(server);
  registerGitTools(server);
  registerAdvancedTools(server);
  registerBrowserTools(server);

  server.tool(
    'ping',
    'Health check and sanity test tool',
    { message: z.string().optional() },
    async (args) => {
      return {
        content: [
          {
            type: 'text',
            text: `pong: ${args.message || 'Server is healthy'}`
          }
        ]
      };
    }
  );

  return server;
}

export function startHttpServer(server: McpServer, port: number = PORT) {
  const app = express();
  app.use(cors());
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  // Debug logging middleware
  app.use((req: Request, res: Response, next) => {
    const timestamp = new Date().toISOString();
    console.log(`\n[${timestamp}] DEBUG HTTP ${req.method} ${req.url}`);
    console.log('Headers:', JSON.stringify(req.headers, null, 2));
    if (req.body && Object.keys(req.body).length > 0) {
      console.log('Body:', JSON.stringify(req.body, null, 2));
    }
    
    const originalSend = res.send;
    res.send = function (body) {
      console.log(`[${timestamp}] DEBUG RESPONSE ${req.method} ${req.url} -> Status: ${res.statusCode}`);
      return originalSend.call(this, body);
    };

    next();
  });

  let sseTransport: SSEServerTransport | null = null;

  app.get('/health', (req: Request, res: Response) => {
    res.json({ status: 'ok', server: 'editor-mcp' });
  });

  // OAuth 2.0 Discovery Endpoint for Claude Online
  app.get('/.well-known/oauth-authorization-server', (req: Request, res: Response) => {
    const host = req.get('host') || `localhost:${port}`;
    const protocol = req.headers['x-forwarded-proto'] || req.protocol || 'https';
    const baseUrl = `${protocol}://${host}`;

    res.json({
      issuer: baseUrl,
      authorization_endpoint: `${baseUrl}/oauth/authorize`,
      token_endpoint: `${baseUrl}/oauth/token`,
      registration_endpoint: `${baseUrl}/oauth/register`,
      response_types_supported: ['code'],
      grant_types_supported: ['authorization_code', 'refresh_token'],
      token_endpoint_auth_methods_supported: ['client_secret_post', 'client_secret_basic', 'none']
    });
  });

  // OAuth 2.0 Protected Resource Metadata for Gemini
  app.get('/.well-known/oauth-protected-resource', (req: Request, res: Response) => {
    const host = req.get('host') || `localhost:${port}`;
    const protocol = req.headers['x-forwarded-proto'] || req.protocol || 'https';
    const baseUrl = `${protocol}://${host}`;

    res.json({
      resource: baseUrl,
      authorization_servers: [ baseUrl ]
    });
  });

  // Dynamic Client Registration Endpoint (RFC 7591)
  app.post('/oauth/register', (req: Request, res: Response) => {
    const clientName = req.body.client_name || 'Claude Connector';
    const redirectUris = req.body.redirect_uris || [];

    const clientId = process.env.OAUTH_CLIENT_ID || ('claude-online-client-id-' + Math.random().toString(36).substring(2, 10));
    const clientSecret = process.env.OAUTH_CLIENT_SECRET || ('claude-online-client-secret-' + Math.random().toString(36).substring(2, 15));

    res.status(201).json({
      client_id: clientId,
      client_secret: clientSecret,
      client_name: clientName,
      redirect_uris: redirectUris,
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code']
    });
  });

  // OAuth 2.0 Authorization Endpoint
  app.get('/oauth/authorize', (req: Request, res: Response) => {
    const redirectUri = req.query.redirect_uri as string;
    const state = req.query.state as string;

    if (!redirectUri) {
      res.status(400).json({ error: 'Missing redirect_uri parameter' });
      return;
    }

    // Auto-approve and redirect back to Claude client with mock authorization code
    const code = 'mcp_oauth_code_' + Math.random().toString(36).substring(2, 15);
    const redirectUrl = new URL(redirectUri);
    redirectUrl.searchParams.set('code', code);
    if (state) {
      redirectUrl.searchParams.set('state', state);
    }

    res.redirect(redirectUrl.toString());
  });

  // OAuth 2.0 Token Exchange Endpoint (Authorization Code & Refresh Token)
  app.post('/oauth/token', (req: Request, res: Response) => {
    const grantType = req.body.grant_type;

    if (grantType === 'refresh_token') {
      const refreshToken = req.body.refresh_token as string;
      if (!refreshToken || !verifySignedToken(refreshToken, 'refresh')) {
        res.status(400).json({ error: 'invalid_grant', error_description: 'Invalid or expired refresh token' });
        return;
      }

      const tokens = generateTokenPair();
      res.json({
        access_token: tokens.accessToken,
        token_type: 'Bearer',
        expires_in: tokens.expiresIn,
        refresh_token: tokens.refreshToken
      });
      return;
    }

    if (grantType === 'authorization_code' || !grantType) {
      const tokens = generateTokenPair();
      res.json({
        access_token: tokens.accessToken,
        token_type: 'Bearer',
        expires_in: tokens.expiresIn,
        refresh_token: tokens.refreshToken
      });
      return;
    }

    res.status(400).json({ error: 'unsupported_grant_type' });
  });

  const sseTransports = new Map<string, SSEServerTransport>();

  // Root POST & GET for Streamable HTTP / Stateless MCP Transport (MCP 2024-11-05 & 2025-11-25)
  app.post('/', async (req: Request, res: Response) => {
    const { jsonrpc, id, method, params } = req.body || {};

    if (jsonrpc === '2.0' && method === 'initialize') {
      res.json({
        jsonrpc: '2.0',
        id: id ?? 1,
        result: {
          protocolVersion: params?.protocolVersion || '2024-11-05',
          capabilities: {
            logging: {},
            tools: {}
          },
          serverInfo: {
            name: 'editor-mcp',
            version: '1.0.0'
          }
        }
      });
      return;
    }

    // Protect all subsequent methods
    authenticateBearerToken(req, res, async () => {
      if (jsonrpc === '2.0' && method === 'notifications/initialized') {
        res.status(204).end();
        return;
      }

      if (jsonrpc === '2.0' && method === 'tools/list') {
      const registeredToolsMap = (server as any)._registeredTools || {};
      const toolsList = Object.entries(registeredToolsMap).map(([name, tool]: [string, any]) => ({
        name,
        description: tool.description || `Tool ${name}`,
        inputSchema: tool.inputSchema || { type: 'object', properties: {} }
      }));

      res.json({
        jsonrpc: '2.0',
        id: id ?? 2,
        result: {
          tools: toolsList
        }
      });
      return;
    }

    if (jsonrpc === '2.0' && method === 'tools/call') {
      const toolName = params?.name;
      const toolArgs = params?.arguments || {};

      try {
        // Execute tool directly using registered McpServer tools map
        const toolHandler = (server as any)._registeredTools?.[toolName];
        if (!toolHandler) {
          res.json({
            jsonrpc: '2.0',
            id: id ?? 3,
            error: { code: -32601, message: `Tool not found: ${toolName}` }
          });
          return;
        }

        const executionResult = await toolHandler.handler(toolArgs);
        res.json({
          jsonrpc: '2.0',
          id: id ?? 3,
          result: executionResult
        });
        return;
      } catch (err: any) {
        console.error(`[TOOLS CALL ERROR] Exception running ${toolName}:`, err);
        res.json({
          jsonrpc: '2.0',
          id: id ?? 3,
          error: { code: -32603, message: err.message || `Failed to execute ${toolName}` }
        });
        return;
      }
    }

    res.status(404).json({ error: 'Method not supported on stateless transport' });
    });
  });

  app.get('/', (req: Request, res: Response) => {
    res.json({ status: 'ok', server: 'editor-mcp', mcp_version: '2024-11-05' });
  });

  app.get('/sse', authenticateBearerToken, async (req: Request, res: Response) => {
    console.log('[DEBUG SSE] Client connected to /sse');
    const transport = new SSEServerTransport('/message', res);
    const sessionId = transport.sessionId;
    sseTransports.set(sessionId, transport);
    console.log(`[DEBUG SSE] Registered sessionId: ${sessionId} (Active sessions: ${sseTransports.size})`);

    req.on('close', () => {
      console.log(`[DEBUG SSE] Client closed connection for sessionId: ${sessionId}`);
      sseTransports.delete(sessionId);
    });

    await server.connect(transport);
  });

  app.post('/message', authenticateBearerToken, async (req: Request, res: Response) => {
    const sessionId = req.query.sessionId as string;
    console.log(`[DEBUG MESSAGE] Received /message request for sessionId: ${sessionId || 'none'}`);
    let transport: SSEServerTransport | undefined;

    if (sessionId) {
      transport = sseTransports.get(sessionId);
    } else if (sseTransports.size === 1) {
      transport = sseTransports.values().next().value;
    }

    if (!transport) {
      console.error(`[DEBUG MESSAGE ERROR] Session not found! Requested sessionId: ${sessionId}, Active sessions: ${Array.from(sseTransports.keys()).join(', ')}`);
      res.status(400).json({ error: 'SSE session not found or not established. Connect to /sse first.' });
      return;
    }

    await transport.handlePostMessage(req, res);
  });

  return app.listen(port, () => {
    console.log(`MCP Code Agent server listening on HTTP port ${port}`);
  });
}

// Start in stdio mode if run directly via CLI without HTTP flag
if (process.argv.includes('--stdio')) {
  const server = createMcpServer();
  const transport = new StdioServerTransport();
  server.connect(transport).catch(console.error);
} else if (process.env.NODE_ENV !== 'test' && !process.env.VITEST && process.argv[1]?.endsWith('index.js')) {
  const server = createMcpServer();
  startHttpServer(server);
}
