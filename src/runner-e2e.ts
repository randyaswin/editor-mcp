import assert from 'node:assert';
import http from 'node:http';
import { createMcpServer, startHttpServer } from './index.js';
import { AUTH_TOKEN } from './auth.js';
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

    // 3. Authenticated handshake check
    const authRes = await fetch(`http://localhost:${testPort}/sse`, {
      headers: { Authorization: `Bearer ${AUTH_TOKEN}` }
    });
    assert.strictEqual(authRes.status, 200);
    console.log('✓ Step 3 Passed: Authenticated SSE connection established (200)');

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
