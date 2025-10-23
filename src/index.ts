#!/usr/bin/env node

import yargs from 'yargs';
import { hideBin } from 'yargs/helpers';
import { loadEnv, envConfigToRunConfig } from './env';
import { Logger, logger } from './logger';
import { replicate } from './core';
import { Hooks } from './types';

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

  try {
    // Load environment
    const envConfig = loadEnv();

    // Override dry-run from CLI if provided
    if (argv.dryRun !== undefined) {
      envConfig.dryRun = argv.dryRun;
    }

    // Reinitialize logger with correct level
    const log = new Logger(envConfig.logLevel);
    Object.assign(logger, log);

    // Convert to RunConfig
    const config = envConfigToRunConfig(envConfig);

    // Create hooks for CLI logging
    const hooks: Hooks = {
      onLog: (level, message) => {
        switch (level) {
          case 'debug':
            logger.debug(message);
            break;
          case 'info':
            logger.info(message);
            break;
          case 'warn':
            logger.warn(message);
            break;
          case 'error':
            logger.error(message);
            break;
        }
      },
      onProgress: (current, total) => {
        logger.debug(`Progresso: ${current}/${total}`);
      }
    };

    // Run replication
    const summary = await replicate(config, hooks);

    // Handle errors
    if (summary.errors.length > 0) {
      logger.error('Erros encontrados durante a execução:');
      summary.errors.forEach(error => logger.error(`  - ${error}`));
      process.exit(1);
    }

    logger.info('Execução concluída com sucesso!');

  } catch (error) {
    logger.error('Erro fatal:', error);
    process.exit(1);
  }
}

main().catch((error) => {
  logger.error('Erro fatal:', error);
  process.exit(1);
});
