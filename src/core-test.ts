#!/usr/bin/env node

/**
 * Test file for core module - validates that replicate() works independently
 * This demonstrates how the core can be used without CLI dependencies
 */

import { replicate } from './core';
import { RunConfig, Hooks } from './types';

// Example configuration (replace with your actual paths)
const testConfig: RunConfig = {
  sourceRepoPath: '/path/to/source-repo',
  targetRepoPath: '/path/to/target-repo',
  filterAuthorEmails: ['test@example.com'],
  filterAuthorNames: ['Test User'],
  commitAuthorName: 'Test Replicator',
  commitAuthorEmails: ['replicator@example.com'],
  maxCommits: 10,
  hashFile: 'test-hashes.txt',
  dummyFile: 'test-sample.txt',
  dryRun: true, // Always use dry-run for testing
  logLevel: 'debug'
};

// Test hooks that log everything
const testHooks: Hooks = {
  onLog: (level, message) => {
    console.log(`[${level.toUpperCase()}] ${message}`);
  },
  onProgress: (current, total) => {
    console.log(`[PROGRESS] ${current}/${total} (${((current/total)*100).toFixed(1)}%)`);
  }
};

async function testCore() {
  console.log('=== Testing Core Module ===');
  console.log('This test validates that the replicate() function works independently');
  console.log('Make sure to update the paths in testConfig before running');
  console.log('');

  try {
    const summary = await replicate(testConfig, testHooks);
    
    console.log('');
    console.log('=== Test Results ===');
    console.log(`Total evaluated: ${summary.totalEvaluated}`);
    console.log(`Replicated: ${summary.replicated}`);
    console.log(`Skipped: ${summary.skipped}`);
    console.log(`Errors: ${summary.errors.length}`);
    
    if (summary.errors.length > 0) {
      console.log('');
      console.log('Errors:');
      summary.errors.forEach(error => console.log(`  - ${error}`));
    }
    
    console.log('');
    console.log('✅ Core module test completed successfully!');
    
  } catch (error) {
    console.error('❌ Core module test failed:', error);
    process.exit(1);
  }
}

// Only run if this file is executed directly
if (require.main === module) {
  testCore();
}

export { testCore, testConfig, testHooks };
