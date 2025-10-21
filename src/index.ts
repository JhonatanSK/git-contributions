#!/usr/bin/env node

import * as path from 'path';
import yargs from 'yargs';
import { hideBin } from 'yargs/helpers';
import { loadEnv } from './env';
import { Logger, logger } from './logger';
import { listCommits, createDummyCommit, validateRepository } from './git';
import { generateReplicaHash, readExistingHashes } from './hasher';
import { FileLock } from './filelock';

interface CliArgs {
  dryRun?: boolean;
}

async function main() {
  // Parse CLI args
  const argv = yargs(hideBin(process.argv))
    .option('dry-run', {
      type: 'boolean',
      description: 'Simula execução sem fazer alterações',
      default: undefined,
    })
    .help()
    .alias('help', 'h')
    .parseSync() as CliArgs;

  // Load environment
  const config = loadEnv();

  // Override dry-run from CLI if provided
  if (argv.dryRun !== undefined) {
    config.dryRun = argv.dryRun;
  }

  // Reinitialize logger with correct level
  const log = new Logger(config.logLevel);
  Object.assign(logger, log);

  logger.info('=== Git Contributions Replicator ===');
  logger.info(`Modo: ${config.dryRun ? 'DRY-RUN' : 'PRODUÇÃO'}`);
  logger.info(`Origem: ${config.sourceRepoPath}`);
  logger.info(`Destino: ${config.targetRepoPath}`);
  logger.info('');

  // Validate repositories
  try {
    validateRepository(config.sourceRepoPath, 'Repositório de origem');
    validateRepository(config.targetRepoPath, 'Repositório de destino');
  } catch (error) {
    process.exit(1);
  }

  // Acquire lock
  const hashFilePath = path.join(config.targetRepoPath, config.hashFile);
  const lock = new FileLock(hashFilePath);

  if (!config.dryRun && !lock.acquire()) {
    process.exit(1);
  }

  try {
    // Read existing hashes
    const existingHashes = readExistingHashes(hashFilePath);
    logger.info(`Hashes já replicados: ${existingHashes.size}`);

    // List commits from source
    logger.info(`Listando até ${config.maxCommits} commits da origem...`);
    const commits = listCommits(
      config.sourceRepoPath,
      config.maxCommits,
      config.filterAuthorEmails,
      config.filterAuthorNames
    );

    logger.info(`Commits encontrados após filtro: ${commits.length}`);

    if (commits.length === 0) {
      logger.info('Nenhum commit elegível encontrado.');
      return;
    }

    // Process commits
    let replicatedCount = 0;
    let skippedCount = 0;

    for (const commit of commits) {
      const replicaHash = generateReplicaHash(commit);

      if (existingHashes.has(replicaHash)) {
        logger.debug(`Pulando hash já replicado: ${replicaHash}`);
        skippedCount++;
        continue;
      }

      logger.info(`Replicando: ${commit.hash.substring(0, 7)} (${commit.authorDate})`);

      createDummyCommit(
        config.targetRepoPath,
        config.dummyFile,
        config.hashFile,
        replicaHash,
        commit.authorDate,
        config.commitAuthorName,
        config.commitAuthorEmails[0], // Use first email
        config.dryRun
      );

      if (!config.dryRun) {
        existingHashes.add(replicaHash);
      }

      replicatedCount++;
    }

    // Summary
    logger.info('');
    logger.info('=== Resumo ===');
    logger.info(`Total avaliado: ${commits.length}`);
    logger.info(`Replicados: ${replicatedCount}`);
    logger.info(`Ignorados (já existentes): ${skippedCount}`);

    if (config.dryRun) {
      logger.info('');
      logger.info('Modo DRY-RUN: nenhuma alteração foi feita.');
      logger.info('Execute sem --dry-run para aplicar as mudanças.');
    }
  } finally {
    lock.release();
  }
}

main().catch((error) => {
  logger.error('Erro fatal:', error);
  process.exit(1);
});
