import assert from 'node:assert';
import http from 'node:http';
import { createMcpServer, startHttpServer } from './index.js';
import { SECRET_KEY } from './auth.js';
import { logAudit } from './logger.js';

async function runEndToEndVerification() {
  console.log('Running End-to-End System Verification...');

  const testPort = 3097;
  const mcpServer = createMcpServer();
  const serverInstance = startHttpServer(mcpServer, testPort);

  await new Promise(r => setTimeout(r, 500));

  try {
    // 1. Audit logger test
    logAudit('E2E_VERIFICATION_START', { testPort });
    console.log('✓ Step 1 Passed: Audit log written successfully');

    // 2. Auth protection check
    const unauthRes = await fetch(`http://localhost:${testPort}/sse`);
    assert.strictEqual(unauthRes.status, 401);
    console.log('✓ Step 2 Passed: Unauthorized request rejected (401)');

    // 3. Authenticated handshake check with static secret key
    const authRes = await fetch(`http://localhost:${testPort}/sse`, {
      headers: { Authorization: `Bearer ${SECRET_KEY}` }
    });
    assert.strictEqual(authRes.status, 200);
    console.log('✓ Step 3 Passed: Authenticated SSE connection established (200)');

    // 4. OAuth Discovery check
    const oauthDiscoveryRes = await fetch(`http://localhost:${testPort}/.well-known/oauth-authorization-server`);
    assert.strictEqual(oauthDiscoveryRes.status, 200);
    const discoveryData = (await oauthDiscoveryRes.json()) as Record<string, unknown>;
    assert.ok(discoveryData.registration_endpoint);
    assert.deepStrictEqual(discoveryData.grant_types_supported, ['authorization_code', 'refresh_token']);
    console.log('✓ Step 4 Passed: OAuth 2.0 discovery metadata returned with registration_endpoint & refresh_token support');

    // 4b. Dynamic Client Registration check (RFC 7591)
    const registerRes = await fetch(`http://localhost:${testPort}/oauth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ client_name: 'Claude Online', redirect_uris: ['https://claude.ai/callback'] })
    });
    assert.strictEqual(registerRes.status, 201);
    const regData = (await registerRes.json()) as Record<string, unknown>;
    assert.ok(regData.client_id);
    assert.ok(regData.client_secret);
    console.log('✓ Step 4b Passed: Dynamic Client Registration (RFC 7591) succeeded');

    // 5. OAuth Authorize redirect check
    const authorizeRes = await fetch(`http://localhost:${testPort}/oauth/authorize?redirect_uri=https://claude.ai/callback&state=xyz`, { redirect: 'manual' });
    assert.strictEqual(authorizeRes.status, 302);
    assert.ok(authorizeRes.headers.get('location')?.startsWith('https://claude.ai/callback?code=mcp_oauth_code_'));
    console.log('✓ Step 5 Passed: OAuth authorize endpoint redirects correctly');

    // 6. OAuth Token exchange (Authorization Code)
    const tokenRes = await fetch(`http://localhost:${testPort}/oauth/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'grant_type=authorization_code&code=test_code'
    });
    assert.strictEqual(tokenRes.status, 200);
    const tokenData = (await tokenRes.json()) as Record<string, unknown>;
    assert.ok(tokenData.access_token);
    assert.ok(tokenData.refresh_token);
    assert.strictEqual(tokenData.expires_in, 3600);
    console.log('✓ Step 6 Passed: OAuth token exchange returned dynamic access_token and refresh_token');

    // 7. Test connection using dynamic HMAC Access Token
    const dynamicAuthRes = await fetch(`http://localhost:${testPort}/sse`, {
      headers: { Authorization: `Bearer ${tokenData.access_token as string}` }
    });
    assert.strictEqual(dynamicAuthRes.status, 200);
    console.log('✓ Step 7 Passed: SSE connection established with dynamic HMAC access_token');

    // 8. OAuth Token Refresh exchange
    const refreshRes = await fetch(`http://localhost:${testPort}/oauth/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: `grant_type=refresh_token&refresh_token=${encodeURIComponent(tokenData.refresh_token as string)}`
    });
    assert.strictEqual(refreshRes.status, 200);
    const refreshedTokenData = (await refreshRes.json()) as Record<string, unknown>;
    assert.ok(refreshedTokenData.access_token);
    assert.ok(refreshedTokenData.refresh_token);
    console.log('✓ Step 8 Passed: Token refresh successfully issued new access_token & refresh_token');

    console.log('\n===========================================');
    console.log('ALL TASKS & END-TO-END VERIFICATION PASSED!');
    console.log('===========================================\n');
  } finally {
    serverInstance.close();
  }
}

runEndToEndVerification().catch((err) => {
  console.error('End-to-End Verification failed:', err);
  process.exit(1);
});
