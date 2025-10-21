import * as crypto from 'crypto';
import * as fs from 'fs';

export interface CommitInfo {
  hash: string;
  authorEmail: string;
  authorName: string;
  authorDate: string;
}

/**
 * Generates a stable SHA-1 hash for a commit based on author email and date
 */
export function generateReplicaHash(commit: CommitInfo): string {
  const data = `${commit.authorEmail}|${commit.authorDate}`;
  return crypto.createHash('sha1').update(data).digest('hex');
}

/**
 * Reads existing hashes from the hash file
 */
export function readExistingHashes(hashFilePath: string): Set<string> {
  const hashes = new Set<string>();

  if (!fs.existsSync(hashFilePath)) {
    return hashes;
  }

  const content = fs.readFileSync(hashFilePath, 'utf-8');
  const lines = content.split('\n');

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.length > 0) {
      hashes.add(trimmed);
    }
  }

  return hashes;
}

/**
 * Appends a hash to the hash file
 */
export function appendHash(hashFilePath: string, hash: string): void {
  fs.appendFileSync(hashFilePath, `${hash}\n`, 'utf-8');
}
