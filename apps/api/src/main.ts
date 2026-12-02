import 'reflect-metadata';
import type { Server } from 'node:http';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { configureApp } from './app.factory';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  const { port, swaggerEnabled } = configureApp(app);

  await app.listen(port, '0.0.0.0');
  const httpServer = app.getHttpServer() as Server;
  // Exceed reverse-proxy (Render/Cloudflare) 60s idle timeout to prevent transient 502s
  httpServer.keepAliveTimeout = 65_000;
  httpServer.headersTimeout = 66_000;

  const logger = new Logger('Bootstrap');
  logger.log(
    `Aashvo API listening on port ${port} (swagger: ${swaggerEnabled ? '/api/docs' : 'disabled'})`,
  );
}

void bootstrap();

