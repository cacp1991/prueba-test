import { type INestApplication, ValidationPipe, VersioningType } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import type { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import type { EnvConfig } from './config/env.config.js';
import { GlobalExceptionFilter } from './shared/infrastructure/filters/global-exception.filter.js';
import { ResponseTransformInterceptor } from './shared/infrastructure/interceptors/response-transform.interceptor.js';

const PRIVATE_API_PREFIXES = [
  '/api/v1/auth',
  '/api/v1/attempts',
  '/api/v1/history',
  '/api/v1/content-ingestion',
];

export function configureApp(app: INestApplication): void {
  const configService = app.get(ConfigService<EnvConfig, true>);
  const webOrigin = configService.get('WEB_ORIGIN', { infer: true });
  const nodeEnv = configService.get('NODE_ENV', { infer: true });

  // Respect Render/reverse-proxy X-Forwarded-For so ThrottlerGuard scopes per real client IP.
  const httpInstance = app.getHttpAdapter().getInstance() as {
    set?: (key: string, value: unknown) => void;
  };
  httpInstance.set?.('trust proxy', 1);

  app.use(
    helmet({
      referrerPolicy: { policy: 'no-referrer' },
      frameguard: { action: 'deny' },
      crossOriginResourcePolicy: { policy: 'same-origin' },
    }),
  );
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (PRIVATE_API_PREFIXES.some((prefix) => req.path.startsWith(prefix))) {
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Pragma', 'no-cache');
    }
    next();
  });
  app.setGlobalPrefix('api');
  app.enableVersioning({
    type: VersioningType.URI,
    defaultVersion: '1',
  });
  const allowedOrigins = webOrigin
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  app.enableCors({
    origin: allowedOrigins,
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Authorization', 'Content-Type'],
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.useGlobalFilters(new GlobalExceptionFilter());
  app.useGlobalInterceptors(new ResponseTransformInterceptor());

  if (nodeEnv !== 'production' && nodeEnv !== 'test') {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('Monolith API')
      .setDescription('Modular Monolith API with Clean Architecture & Supabase')
      .setVersion('1.0')
      .addBearerAuth()
      .build();

    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup('api/docs', app, document);
  }
}
