import http from 'node:http';
import { createMcpServer, startHttpServer } from '../src/index.js';

async function runTest() {
  console.log('Starting foundation test runner...');
  const testPort = 3098;
  const mcpServer = createMcpServer();
  const serverInstance = startHttpServer(mcpServer, testPort);

  await new Promise(r => setTimeout(r, 500));

  try {
    // Test 1: /health without auth -> 200
    const resHealth = await fetch(`http://localhost:${testPort}/health`);
    if (resHealth.status !== 200) {
      throw new Error(`Expected 200 for /health, got ${resHealth.status}`);
    }
    console.log('✓ Test 1 Passed: /health returns 200');

    // Test 2: /sse without auth -> 401
    const resSseNoAuth = await fetch(`http://localhost:${testPort}/sse`);
    if (resSseNoAuth.status !== 401) {
      throw new Error(`Expected 401 for /sse without token, got ${resSseNoAuth.status}`);
    }
    console.log('✓ Test 2 Passed: /sse rejects unauthorized request with 401');

    // Test 3: /message without auth -> 401
    const resMsgNoAuth = await fetch(`http://localhost:${testPort}/message`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({})
    });
    if (resMsgNoAuth.status !== 401) {
      throw new Error(`Expected 401 for /message without token, got ${resMsgNoAuth.status}`);
    }
    console.log('✓ Test 3 Passed: /message rejects unauthorized request with 401');

    console.log('ALL FOUNDATION TESTS PASSED!');
  } finally {
    serverInstance.close();
  }
}

runTest().catch((err) => {
  console.error('Test runner failed:', err);
  process.exit(1);
});
