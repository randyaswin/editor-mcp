import assert from 'node:assert';
import path from 'node:path';
import fs from 'node:fs';
import { resolveWorkspacePath, setWorkspace, getCurrentWorkspace, getAllowedRoot } from '../src/workspace-manager.js';

async function runFsTests() {
  console.log('Running filesystem & workspace manager security tests...');

  const activeWs = getCurrentWorkspace();
  console.log('Active Workspace:', activeWs);

  // Test 1: Resolve valid relative path
  const validPath = resolveWorkspacePath('test.txt');
  assert.strictEqual(validPath, path.join(activeWs, 'test.txt'));
  console.log('✓ Test 1 Passed: Valid relative path resolution');

  // Test 2: Reject path traversal via ../
  assert.throws(() => {
    resolveWorkspacePath('../../etc/passwd');
  }, /Security Violation/);
  console.log('✓ Test 2 Passed: Path traversal via ../ blocked');

  // Test 3: Reject absolute path outside workspace
  assert.throws(() => {
    resolveWorkspacePath('/etc/passwd');
  }, /Security Violation/);
  console.log('✓ Test 3 Passed: Path traversal via absolute path blocked');

  // Test 4: setWorkspace inside allowed root
  const subWs = setWorkspace('sub-project');
  assert.strictEqual(getCurrentWorkspace(), subWs);
  assert.ok(fs.existsSync(subWs));
  console.log('✓ Test 4 Passed: Switching workspace within root succeeds');

  // Test 5: setWorkspace outside root fails
  assert.throws(() => {
    setWorkspace('../outside-root');
  }, /Security Violation/);
  console.log('✓ Test 5 Passed: setWorkspace outside allowed root blocked');

  console.log('ALL FILESYSTEM & WORKSPACE SECURITY TESTS PASSED!');
}

runFsTests().catch((err) => {
  console.error('Test runner failed:', err);
  process.exit(1);
});
