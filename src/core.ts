import * as path from 'path';
import { RunConfig, Hooks, Summary } from './types';
import { listCommits, createDummyCommit, validateRepository } from './git';
import { generateReplicaHash, readExistingHashes } from './hasher';
import { FileLock } from './filelock';

/**
 * Main replication function - core module for Tauri integration
 * This function contains all the replication logic but doesn't call process.exit()
 * or read .env files directly
 */
export async function replicate(config: RunConfig, hooks?: Hooks): Promise<Summary> {
  const errors: string[] = [];
  let replicatedCount = 0;
  let skippedCount = 0;

  // Log initial information
  hooks?.onLog?.('info', '=== Git Contributions Replicator ===');
  hooks?.onLog?.('info', `Modo: ${config.dryRun ? 'DRY-RUN' : 'PRODUÇÃO'}`);
  hooks?.onLog?.('info', `Origem: ${config.sourceRepoPath}`);
  hooks?.onLog?.('info', `Destino: ${config.targetRepoPath}`);
  hooks?.onLog?.('info', '');

  try {
    // Validate repositories
    try {
      validateRepository(config.sourceRepoPath, 'Repositório de origem');
      validateRepository(config.targetRepoPath, 'Repositório de destino');
    } catch (error) {
      const errorMsg = `Erro de validação: ${error}`;
      hooks?.onLog?.('error', errorMsg);
      errors.push(errorMsg);
      throw new Error(errorMsg);
    }

    // Acquire lock
    const hashFilePath = path.join(config.targetRepoPath, config.hashFile);
    const lock = new FileLock(hashFilePath);

    if (!config.dryRun && !lock.acquire()) {
      const errorMsg = 'Não foi possível adquirir lock do arquivo de hashes';
      hooks?.onLog?.('error', errorMsg);
      errors.push(errorMsg);
      throw new Error(errorMsg);
    }

    try {
      // Read existing hashes
      const existingHashes = readExistingHashes(hashFilePath);
      hooks?.onLog?.('info', `Hashes já replicados: ${existingHashes.size}`);

      // List commits from source
      hooks?.onLog?.('info', `Listando até ${config.maxCommits} commits da origem...`);
      const commits = listCommits(
        config.sourceRepoPath,
        config.maxCommits,
        config.filterAuthorEmails,
        config.filterAuthorNames
      );

      hooks?.onLog?.('info', `Commits encontrados após filtro: ${commits.length}`);

      if (commits.length === 0) {
        hooks?.onLog?.('info', 'Nenhum commit elegível encontrado.');
        return {
          totalEvaluated: 0,
          replicated: 0,
          skipped: 0,
          errors: []
        };
      }

      // Process commits
      for (let i = 0; i < commits.length; i++) {
        const commit = commits[i];
        
        // Report progress
        hooks?.onProgress?.(i + 1, commits.length);

        try {
          const replicaHash = generateReplicaHash(commit);

          if (existingHashes.has(replicaHash)) {
            hooks?.onLog?.('debug', `Pulando hash já replicado: ${replicaHash}`);
            skippedCount++;
            continue;
          }

          hooks?.onLog?.('info', `Replicando: ${commit.hash.substring(0, 7)} (${commit.authorDate})`);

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
        } catch (error) {
          const errorMsg = `Erro ao processar commit ${commit.hash}: ${error}`;
          hooks?.onLog?.('error', errorMsg);
          errors.push(errorMsg);
        }
      }

      // Summary
      hooks?.onLog?.('info', '');
      hooks?.onLog?.('info', '=== Resumo ===');
      hooks?.onLog?.('info', `Total avaliado: ${commits.length}`);
      hooks?.onLog?.('info', `Replicados: ${replicatedCount}`);
      hooks?.onLog?.('info', `Ignorados (já existentes): ${skippedCount}`);

      if (config.dryRun) {
        hooks?.onLog?.('info', '');
        hooks?.onLog?.('info', 'Modo DRY-RUN: nenhuma alteração foi feita.');
        hooks?.onLog?.('info', 'Execute sem --dry-run para aplicar as mudanças.');
      }

      return {
        totalEvaluated: commits.length,
        replicated: replicatedCount,
        skipped: skippedCount,
        errors
      };

    } finally {
      lock.release();
    }

  } catch (error) {
    const errorMsg = `Erro fatal: ${error}`;
    hooks?.onLog?.('error', errorMsg);
    errors.push(errorMsg);
    
    return {
      totalEvaluated: 0,
      replicated: replicatedCount,
      skipped: skippedCount,
      errors
    };
  }
}
