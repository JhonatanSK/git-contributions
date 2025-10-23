export type RunConfig = {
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
  logLevel: 'debug' | 'info' | 'warn' | 'error';
};

export type Hooks = {
  onLog?: (level: 'debug' | 'info' | 'warn' | 'error', message: string) => void;
  onProgress?: (current: number, total: number) => void;
};

export type Summary = {
  totalEvaluated: number;
  replicated: number;
  skipped: number;
  errors: string[];
};

export interface CommitInfo {
  hash: string;
  authorEmail: string;
  authorName: string;
  authorDate: string;
}
