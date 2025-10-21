import * as fs from 'fs';
import { logger } from './logger';

export class FileLock {
  private lockPath: string;
  private acquired = false;

  constructor(filePath: string) {
    this.lockPath = `${filePath}.lock`;
  }

  acquire(): boolean {
    if (fs.existsSync(this.lockPath)) {
      logger.error(`Lock file já existe: ${this.lockPath}`);
      logger.error('Outra instância pode estar rodando ou o lock não foi removido.');
      return false;
    }

    try {
      fs.writeFileSync(this.lockPath, process.pid.toString(), 'utf-8');
      this.acquired = true;
      return true;
    } catch (error) {
      logger.error(`Erro ao criar lock file: ${error}`);
      return false;
    }
  }

  release(): void {
    if (!this.acquired) {
      return;
    }

    try {
      if (fs.existsSync(this.lockPath)) {
        fs.unlinkSync(this.lockPath);
      }
      this.acquired = false;
    } catch (error) {
      logger.warn(`Erro ao remover lock file: ${error}`);
    }
  }
}
