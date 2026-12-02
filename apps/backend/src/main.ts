import 'reflect-metadata';
import { Controller, Get, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ExpressAdapter, type NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import connectPgSimple from 'connect-pg-simple';
import express, { type NextFunction, type Request, type Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import session from 'express-session';
import { AuthModule, SESSION_COOKIE } from './auth';
import { Database, DatabaseModule } from './database';
import { RecordsModule } from './records';

@Controller('health')
class HealthController {
  constructor(private readonly db: Database) {}

  @Get()
  async health() {
    await this.db.query('SELECT 1 FROM schema_migrations LIMIT 1');
    return { status: 'ok', database: 'postgresql' };
  }
}

@Module({ imports: [DatabaseModule, AuthModule, RecordsModule], controllers: [HealthController] })
class AppModule {}

async function bootstrap() {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) throw new Error('SESSION_SECRET must contain at least 32 characters');
  const origin = process.env.APP_ORIGIN ?? 'http://127.0.0.1:8765';
  const httpServer = express();
  const app = await NestFactory.create<NestExpressApplication>(AppModule, new ExpressAdapter(httpServer), { bodyParser: false });
  app.setGlobalPrefix('api/v1');
  app.enableShutdownHooks();
  app.disable('x-powered-by');
  if (process.env.SECURE_COOKIES === 'true') app.set('trust proxy', 'loopback');

  app.use('/api/v1', (req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Cache-Control', 'private, no-store');
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method) || req.get('Origin') === origin) return next();
    res.status(403).json({ message: 'Запрос должен исходить со страницы Trust Way.' });
  });
  app.use('/api/v1/auth/login', rateLimit({ windowMs: 15 * 60_000, limit: 15, skipSuccessfulRequests: true, legacyHeaders: false }));
  app.use('/api/v1/auth/setup', rateLimit({ windowMs: 15 * 60_000, limit: 15, skipSuccessfulRequests: true, legacyHeaders: false }));
  app.use(express.json({ limit: '4mb' }));
  const Store = connectPgSimple(session);
  app.use(session({
    name: SESSION_COOKIE,
    secret,
    store: new Store({ pool: app.get(Database), tableName: 'sessions' }),
    resave: false,
    saveUninitialized: false,
    cookie: { httpOnly: true, sameSite: 'lax', secure: process.env.SECURE_COOKIES === 'true', maxAge: 12 * 60 * 60_000 },
  }));
  const spec = SwaggerModule.createDocument(app, new DocumentBuilder().setTitle('Trust Way API').setVersion('1').addCookieAuth(SESSION_COOKIE).build());
  httpServer.get('/api/v1/openapi.json', (_req, res) => res.json(spec));
  await app.listen(Number(process.env.BACKEND_PORT ?? 8768), '127.0.0.1');
}

bootstrap().catch((error) => { console.error(error.message); process.exit(1); });
