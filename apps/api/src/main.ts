import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { configureApp } from './app.setup.js';
import type { EnvConfig } from './config/env.config.js';
import { createAppLogger } from './shared/infrastructure/logger/logger.config.js';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, {
    logger: createAppLogger(),
  });

  configureApp(app);

  const configService = app.get(ConfigService<EnvConfig, true>);
  const port =
    configService.get('PORT', { infer: true }) ??
    configService.get('API_PORT', { infer: true });

  await app.listen(port, '0.0.0.0');
}

void bootstrap();
