import {
  BadRequestException, Body, ConflictException, Controller, ForbiddenException, Get, Injectable,
  Module, NotFoundException, Param, Patch, Post, Req, Res, UnauthorizedException, UseGuards,
  type CanActivate, type ExecutionContext,
} from '@nestjs/common';
import { hash, verify, argon2id } from 'argon2';
import { randomUUID, timingSafeEqual } from 'node:crypto';
import type { Request, Response } from 'express';
import { Database } from './database';

export type Role = 'owner' | 'ru' | 'cn';
export type Account = { id: string; email: string; name: string; role: Role; active: boolean };
export const FIRST_OWNER_ID = 'local-owner';
export const SESSION_COOKIE = 'trust_way.sid';
type AccountWithPassword = Account & { password_hash: string };

declare module 'express-session' {
  interface SessionData { userId: string }
}

export type AuthenticatedRequest = Request & { account: Account };

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new BadRequestException('Некорректные данные.');
  return value as Record<string, unknown>;
}

function credentials(body: Record<string, unknown>, create = false) {
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 || !password || password.length > 256) {
    throw new BadRequestException('Укажите корректную почту и пароль.');
  }
  if (create && password.length < 12) throw new BadRequestException('Пароль должен содержать не меньше 12 символов.');
  return { email, password };
}

function nameOf(body: Record<string, unknown>) {
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (!name || name.length > 120) throw new BadRequestException('Укажите имя.');
  return name;
}

function matchingToken(value: unknown) {
  const token = process.env.OWNER_SETUP_TOKEN;
  if (typeof value !== 'string' || !token || token.length < 32) return false;
  const actual = Buffer.from(value);
  const expected = Buffer.from(token);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

async function sessionFor(request: Request, id: string) {
  await new Promise<void>((resolve, reject) => request.session.regenerate((error) => error ? reject(error) : resolve()));
  request.session.userId = id;
  await new Promise<void>((resolve, reject) => request.session.save((error) => error ? reject(error) : resolve()));
}

@Injectable()
export class SignedIn implements CanActivate {
  constructor(private readonly db: Database) {}

  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!request.session.userId) throw new UnauthorizedException('Войдите в Trust Way.');
    const { rows: [account] } = await this.db.query<Account>(
      'SELECT id, email, name, role, active FROM accounts WHERE id = $1 AND active', [request.session.userId],
    );
    if (!account) throw new UnauthorizedException('Войдите в Trust Way.');
    request.account = account;
    return true;
  }
}

@Controller('auth')
class AuthController {
  constructor(private readonly db: Database) {}

  @Get('setup')
  async setupStatus() {
    const { rowCount } = await this.db.query("SELECT 1 FROM accounts WHERE role = 'owner' LIMIT 1");
    return { required: rowCount === 0 };
  }

  @Post('setup')
  async setup(@Body() input: unknown, @Req() request: Request) {
    const body = object(input);
    if (!matchingToken(body.token)) throw new ForbiddenException('Код настройки недействителен.');
    const { email, password } = credentials(body, true);
    const name = nameOf(body);
    const passwordHash = await hash(password, { type: argon2id });
    await this.db.transaction(async (client) => {
      await client.query('SELECT pg_advisory_xact_lock(841172602)');
      const { rowCount } = await client.query("SELECT 1 FROM accounts WHERE role = 'owner' LIMIT 1");
      if (rowCount) throw new ConflictException('Владелец уже зарегистрирован.');
      await client.query('INSERT INTO accounts (id, email, name, password_hash, role) VALUES ($1, $2, $3, $4, $5)',
        [FIRST_OWNER_ID, email, name, passwordHash, 'owner']);
    });
    await sessionFor(request, FIRST_OWNER_ID);
    return { id: FIRST_OWNER_ID, email, name, role: 'owner', active: true };
  }

  @Post('login')
  async login(@Body() input: unknown, @Req() request: Request) {
    const { email, password } = credentials(object(input));
    const { rows: [account] } = await this.db.query<AccountWithPassword>(
      'SELECT id, email, name, role, active, password_hash FROM accounts WHERE email = $1', [email],
    );
    if (!account || !account.active || !(await verify(account.password_hash, password))) {
      throw new UnauthorizedException('Проверьте почту и пароль.');
    }
    await sessionFor(request, account.id);
    return { id: account.id, email: account.email, name: account.name, role: account.role, active: account.active };
  }

  @Post('logout')
  async logout(@Req() request: Request, @Res({ passthrough: true }) response: Response) {
    await new Promise<void>((resolve, reject) => request.session.destroy((error) => error ? reject(error) : resolve()));
    response.clearCookie(SESSION_COOKIE, { path: '/' });
    return { ok: true };
  }

  @UseGuards(SignedIn)
  @Get('me')
  me(@Req() request: AuthenticatedRequest) { return request.account; }
}

@UseGuards(SignedIn)
@Controller('users')
class UsersController {
  constructor(private readonly db: Database) {}

  @Get()
  async list(@Req() request: AuthenticatedRequest) {
    this.requireOwner(request);
    return (await this.db.query<Account>('SELECT id, email, name, role, active FROM accounts ORDER BY name, id')).rows;
  }

  @Post()
  async create(@Req() request: AuthenticatedRequest, @Body() input: unknown) {
    this.requireOwner(request);
    const body = object(input);
    const { email, password } = credentials(body, true);
    const name = nameOf(body);
    if (body.role !== 'ru' && body.role !== 'cn') throw new BadRequestException('Укажите роль менеджера.');
    const { rows: [account] } = await this.db.query<Account>(
      `INSERT INTO accounts (id, email, name, password_hash, role) VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (email) DO NOTHING RETURNING id, email, name, role, active`,
      [randomUUID(), email, name, await hash(password, { type: argon2id }), body.role],
    );
    if (!account) throw new ConflictException('Эта почта уже используется.');
    return account;
  }

  @Patch(':id')
  async update(@Req() request: AuthenticatedRequest, @Param('id') id: string, @Body() input: unknown) {
    this.requireOwner(request);
    const body = object(input);
    if (typeof body.active !== 'boolean') throw new BadRequestException('Укажите статус доступа.');
    return this.db.transaction(async (client) => {
      const { rows: [account] } = await client.query<Account>(
        "UPDATE accounts SET active = $2 WHERE id = $1 AND role <> 'owner' RETURNING id, email, name, role, active",
        [id, body.active],
      );
      if (!account) throw new NotFoundException('Менеджер не найден.');
      if (!account.active) await client.query("DELETE FROM sessions WHERE sess->>'userId' = $1", [id]);
      return account;
    });
  }

  private requireOwner(request: AuthenticatedRequest) {
    if (request.account.role !== 'owner') throw new ForbiddenException('Доступ только для владельца.');
  }
}

@Module({ providers: [SignedIn], controllers: [AuthController, UsersController], exports: [SignedIn] })
export class AuthModule {}
