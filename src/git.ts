import { execSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import { logger } from './logger';
import { CommitInfo } from './types';

/**
 * Lists commits from a Git repository
 */
export function listCommits(
  repoPath: string,
  maxCommits: number,
  filterEmails: string[],
  filterNames?: string[]
): CommitInfo[] {
  try {
    const format = '%H|%ae|%an|%aI';
    const cmd = `git -C "${repoPath}" log --pretty=format:"${format}" -n ${maxCommits}`;

    logger.debug(`Executando: ${cmd}`);
    const output = execSync(cmd, { encoding: 'utf-8' });

    const lines = output.trim().split('\n');
    const commits: CommitInfo[] = [];

    for (const line of lines) {
      if (!line.trim()) continue;

      const parts = line.split('|');
      if (parts.length < 4) continue;

      const [hash, authorEmail, authorName, authorDate] = parts;

      // Filter by email (OR condition)
      const emailMatch = filterEmails.some(
        (filterEmail) => authorEmail.toLowerCase() === filterEmail.toLowerCase()
      );

      if (!emailMatch) {
        continue;
      }

      // Filter by name (AND condition if provided)
      if (filterNames && filterNames.length > 0) {
        const nameMatch = filterNames.some(
          (filterName) => authorName.toLowerCase() === filterName.toLowerCase()
        );

        if (!nameMatch) {
          continue;
        }
      }

      commits.push({
        hash,
        authorEmail,
        authorName,
        authorDate,
      });
    }

    return commits;
  } catch (error) {
    logger.error(`Erro ao listar commits de ${repoPath}: ${error}`);
    throw error;
  }
}

/**
 * Creates a dummy commit in the target repository
 */
export function createDummyCommit(
  repoPath: string,
  dummyFile: string,
  hashFile: string,
  replicaHash: string,
  originalDate: string,
  authorName: string,
  authorEmail: string,
  dryRun: boolean
): void {
  const dummyFilePath = path.join(repoPath, dummyFile);
  const hashFilePath = path.join(repoPath, hashFile);

  if (dryRun) {
    logger.info(`[DRY-RUN] Criaria commit com hash: ${replicaHash}`);
    logger.info(`[DRY-RUN] Data: ${originalDate}`);
    logger.info(`[DRY-RUN] Autor: ${authorName} <${authorEmail}>`);
    return;
  }

  try {
    // Ensure files exist
    if (!fs.existsSync(dummyFilePath)) {
      fs.writeFileSync(dummyFilePath, '# Dummy file for contribution replication\n', 'utf-8');
    }

    if (!fs.existsSync(hashFilePath)) {
      fs.writeFileSync(hashFilePath, '', 'utf-8');
    }

    // Append to dummy file
    fs.appendFileSync(dummyFilePath, `Replicated: ${replicaHash}\n`, 'utf-8');

    // Append to hash file
    fs.appendFileSync(hashFilePath, `${replicaHash}\n`, 'utf-8');

    // Stage files
    const addCmd = `git -C "${repoPath}" add "${dummyFile}" "${hashFile}"`;
    logger.debug(`Executando: ${addCmd}`);
    execSync(addCmd, { encoding: 'utf-8' });

    // Create commit with original date
    const commitMsg = `Dummy commit replicado: ${replicaHash}`;
    const commitCmd = `git -C "${repoPath}" -c user.name="${authorName}" -c user.email="${authorEmail}" commit -m "${commitMsg}"`;

    logger.debug(`Executando: ${commitCmd}`);
    execSync(commitCmd, {
      encoding: 'utf-8',
      env: {
        ...process.env,
        GIT_AUTHOR_DATE: originalDate,
        GIT_COMMITTER_DATE: originalDate,
      },
    });

    logger.info(`Commit criado: ${replicaHash} (${originalDate})`);
  } catch (error) {
    logger.error(`Erro ao criar commit: ${error}`);
    throw error;
  }
}

/**
 * Validates that a repository path has a current branch
 */
export function validateRepository(repoPath: string, label: string): void {
  try {
    const cmd = `git -C "${repoPath}" rev-parse --abbrev-ref HEAD`;
    logger.debug(`Validando ${label}: ${cmd}`);
    const branch = execSync(cmd, { encoding: 'utf-8' }).trim();

    if (branch === 'HEAD') {
      const errorMsg = `${label} está em estado detached HEAD. Execute: git checkout -b <branch-name>`;
      logger.error(errorMsg);
      throw new Error(errorMsg);
    }

    logger.debug(`${label} na branch: ${branch}`);
  } catch (error) {
    logger.error(`Erro ao validar repositório ${label}: ${error}`);
    throw error;
  }
}
