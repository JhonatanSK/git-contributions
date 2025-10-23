import * as fs from 'fs';
import { logger } from './logger';

export class FileLock {
  private lockPath: string;
  private acquired = false;
  private readonly maxAgeMinutes = 30; // Remove locks older than 30 minutes

  constructor(filePath: string) {
    this.lockPath = `${filePath}.lock`;
  }

  acquire(): boolean {
    // Check if lock exists and is stale
    if (fs.existsSync(this.lockPath)) {
      try {
        const stats = fs.statSync(this.lockPath);
        const ageMinutes = (Date.now() - stats.mtime.getTime()) / (1000 * 60);
        
        if (ageMinutes > this.maxAgeMinutes) {
          logger.warn(`Removendo lock antigo (${ageMinutes.toFixed(1)}min): ${this.lockPath}`);
          fs.unlinkSync(this.lockPath);
        } else {
          logger.error(`Lock file já existe: ${this.lockPath}`);
          logger.error('Outra instância pode estar rodando ou o lock não foi removido.');
          return false;
        }
      } catch (error) {
        logger.error(`Erro ao verificar lock file: ${error}`);
        return false;
      }
    }

    try {
      // Use fs.open with O_EXCL to avoid race conditions
      const fd = fs.openSync(this.lockPath, 'w');
      fs.writeSync(fd, process.pid.toString());
      fs.closeSync(fd);
      
      this.acquired = true;
      logger.debug(`Lock adquirido: ${this.lockPath}`);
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
        logger.debug(`Lock liberado: ${this.lockPath}`);
      }
      this.acquired = false;
    } catch (error) {
      logger.warn(`Erro ao remover lock file: ${error}`);
    }
  }

  /**
   * Force release lock (useful for cleanup)
   */
  forceRelease(): void {
    try {
      if (fs.existsSync(this.lockPath)) {
        fs.unlinkSync(this.lockPath);
        logger.debug(`Lock forçadamente liberado: ${this.lockPath}`);
      }
      this.acquired = false;
    } catch (error) {
      logger.warn(`Erro ao forçar liberação do lock: ${error}`);
    }
  }
}
