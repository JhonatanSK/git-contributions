import * as dotenv from 'dotenv';
import * as fs from 'fs';
import * as path from 'path';
import { logger } from './logger';
import { RunConfig } from './types';

export interface EnvConfig {
  sourceRepoPath: string;
  targetRepoPath: string;
  filterAuthorEmails: string[];
  filterAuthorNames?: string[];
  commitAuthorName: string;
  commitAuthorEmails: string[];
  maxCommits: number;
  hashFile: string;
  dummyFile: string;
  dryRun: boolean;
  logLevel: string;
}

export function loadEnv(): EnvConfig {
  // Load .env file
  dotenv.config();

  // Required fields
  const sourceRepoPath = process.env.SOURCE_REPO_PATH;
  const targetRepoPath = process.env.TARGET_REPO_PATH;
  const filterAuthorEmailsStr = process.env.FILTER_AUTHOR_EMAILS;
  const commitAuthorName = process.env.COMMIT_AUTHOR_NAME;
  const commitAuthorEmailsStr = process.env.COMMIT_AUTHOR_EMAILS;

  // Validation
  const errors: string[] = [];

  if (!sourceRepoPath) {
    errors.push('SOURCE_REPO_PATH é obrigatório');
  } else if (!fs.existsSync(sourceRepoPath)) {
    errors.push(`SOURCE_REPO_PATH não existe: ${sourceRepoPath}`);
  } else if (!fs.existsSync(path.join(sourceRepoPath, '.git'))) {
    errors.push(`SOURCE_REPO_PATH não contém .git: ${sourceRepoPath}`);
  }

  if (!targetRepoPath) {
    errors.push('TARGET_REPO_PATH é obrigatório');
  } else if (!fs.existsSync(targetRepoPath)) {
    errors.push(`TARGET_REPO_PATH não existe: ${targetRepoPath}`);
  } else if (!fs.existsSync(path.join(targetRepoPath, '.git'))) {
    errors.push(`TARGET_REPO_PATH não contém .git: ${targetRepoPath}`);
  }

  if (!filterAuthorEmailsStr || filterAuthorEmailsStr.trim() === '') {
    errors.push('FILTER_AUTHOR_EMAILS é obrigatório');
  }

  if (!commitAuthorName || commitAuthorName.trim() === '') {
    errors.push('COMMIT_AUTHOR_NAME é obrigatório');
  }

  if (!commitAuthorEmailsStr || commitAuthorEmailsStr.trim() === '') {
    errors.push('COMMIT_AUTHOR_EMAILS é obrigatório');
  }

  if (errors.length > 0) {
    logger.error('Erros de validação do .env:');
    errors.forEach((err) => logger.error(`  - ${err}`));
    logger.error('\nCrie um arquivo .env baseado no .env.example');
    throw new Error(`Erros de validação: ${errors.join(', ')}`);
  }

  // Parse arrays
  const filterAuthorEmails = filterAuthorEmailsStr!
    .split(',')
    .map((e) => e.trim())
    .filter((e) => e.length > 0);

  const commitAuthorEmails = commitAuthorEmailsStr!
    .split(',')
    .map((e) => e.trim())
    .filter((e) => e.length > 0);

  const filterAuthorNamesStr = process.env.FILTER_AUTHOR_NAMES;
  const filterAuthorNames = filterAuthorNamesStr
    ? filterAuthorNamesStr
        .split(',')
        .map((n) => n.trim())
        .filter((n) => n.length > 0)
    : undefined;

  // Optional parameters with defaults
  const maxCommitsStr = process.env.MAX_COMMITS || '100';
  const maxCommits = parseInt(maxCommitsStr, 10) || 100;

  const hashFile = process.env.HASH_FILE || 'hashes.txt';
  const dummyFile = process.env.DUMMY_FILE || 'sample.txt';
  const dryRun = process.env.DRY_RUN === 'true';
  const logLevel = process.env.LOG_LEVEL || 'info';

  return {
    sourceRepoPath: sourceRepoPath!,
    targetRepoPath: targetRepoPath!,
    filterAuthorEmails,
    filterAuthorNames,
    commitAuthorName: commitAuthorName!,
    commitAuthorEmails,
    maxCommits,
    hashFile,
    dummyFile,
    dryRun,
    logLevel,
  };
}

/**
 * Converts EnvConfig to RunConfig for core module compatibility
 */
export function envConfigToRunConfig(envConfig: EnvConfig): RunConfig {
  return {
    sourceRepoPath: envConfig.sourceRepoPath,
    targetRepoPath: envConfig.targetRepoPath,
    filterAuthorEmails: envConfig.filterAuthorEmails,
    filterAuthorNames: envConfig.filterAuthorNames,
    commitAuthorName: envConfig.commitAuthorName,
    commitAuthorEmails: envConfig.commitAuthorEmails,
    maxCommits: envConfig.maxCommits,
    hashFile: envConfig.hashFile,
    dummyFile: envConfig.dummyFile,
    dryRun: envConfig.dryRun,
    logLevel: envConfig.logLevel as 'debug' | 'info' | 'warn' | 'error',
  };
}
