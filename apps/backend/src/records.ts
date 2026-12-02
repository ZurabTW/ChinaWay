import {
  BadRequestException, Body, ConflictException, Controller, Delete, ForbiddenException, Get, HttpException,
  Module, NotFoundException, Param, Post, Query, Req, Res, StreamableFile, UploadedFile, UseGuards, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import type { Response } from 'express';
import type { PoolClient } from 'pg';
import { AttachmentStorage } from './attachment-storage';
import { AuthModule, SignedIn, type Account, type AuthenticatedRequest } from './auth';
import { appOf, asData, locate, normalizeMoney, readOne, writeOne, type App, type Data, type Location } from './catalog';
import { Database } from './database';
import { canReadRequest, changeSearchRecord, checkAccounting, checkApp, recordSearchEvent, updateOptionCount, visibleRequest } from './record-policy';

const FILE_LIMIT = 20 * 1024 * 1024;
const IMAGE_MIME = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/avif']);
const fileIdPattern = /^[a-f0-9-]{32,36}$/i;
const appLock: Record<App, number> = { uchet: 841172603, poisk: 841172604 };

function strings(value: unknown): string[] {
  const values = value === undefined ? [] : typeof value === 'string' ? [value] : value;
  if (!Array.isArray(values) || values.length > 250 || values.some((item) => typeof item !== 'string')) {
    throw new BadRequestException('Некорректный список подписок.');
  }
  return values;
}

function references(data: Data | null): string[] {
  const values = data ? [data.receipt, data.photo, ...(Array.isArray(data.photos) ? data.photos : [])] : [];
  return values.filter((item) => item != null).map((value) => {
    if (typeof value !== 'string' || !fileIdPattern.test(value)) throw new BadRequestException('Некорректное вложение.');
    return value;
  });
}

async function checkAttachments(db: PoolClient, app: App, account: Account, current: Data | null, data: Data | null) {
  const old = references(current);
  for (const id of references(data).filter((file) => !old.includes(file))) {
    const { rowCount } = await db.query('SELECT 1 FROM attachments WHERE id = $1 AND app = $2 AND uploader = $3 AND NOT deleting', [id, app, account.id]);
    if (!rowCount) throw new BadRequestException('Вложение не найдено.');
  }
}

async function readSnapshot(db: PoolClient, app: App, account: Account, location: Location) {
  const { table, scope, id } = location;
  if (app === 'uchet') checkAccounting(account, location, false);
  if (table === 'accounts') {
    if (id) throw new BadRequestException('Ожидается список сотрудников.');
    const { rows } = await db.query<{ id: string; name: string }>("SELECT id, name FROM accounts WHERE role IN ('ru', 'owner') ORDER BY name");
    return rows.map((row) => [row.id, { name: row.name }]);
  }
  if (table === 'search_options') await visibleRequest(db, account, scope);
  if (id) {
    const value = await readOne(db, location);
    if (table === 'search_requests' && value && !canReadRequest(account, value)) return null;
    if (table === 'search_events' && value) await visibleRequest(db, account, String(value.reqId));
    return value;
  }
  let where = 'scope = $1';
  const args = [scope];
  if (account.role === 'ru' && table === 'search_requests') {
    where += " AND data->>'createdBy' = $2";
    args.push(account.id);
  }
  if (account.role === 'ru' && table === 'search_events') {
    where += " AND data->>'reqId' IN (SELECT id FROM search_requests WHERE data->>'createdBy' = $2)";
    args.push(account.id);
  }
  const { rows } = await db.query<{ id: string; data: Data }>(`SELECT id, data FROM ${table} WHERE ${where} ORDER BY id`, args);
  return rows.map((row) => [row.id, row.data]);
}

async function accountingChange(
  db: PoolClient, account: Account, location: Location, current: Data | null, patch: Data | null,
): Promise<Data | null> {
  const { table, scope, id } = location;
  if (table === 'accounts') throw new ForbiddenException('Используйте управление сотрудниками.');
  checkAccounting(account, location, true);
  if (account.role === 'ru') {
    if (!patch && table === 'orders') throw new ForbiddenException('Сделку может удалить владелец.');
    if (current && ['entries', 'manager_transfers'].includes(table) &&
      (current.createdBy !== account.id || Date.now() - Number(current.createdAt) >= 30 * 864e5)) {
      throw new ForbiddenException('Срок редактирования записи истёк или запись создана другим сотрудником.');
    }
  }
  if (!patch) {
    if (table === 'orders') await db.query("DELETE FROM entries WHERE scope = $1 AND data->>'orderId' = $2", [scope, id]);
    return null;
  }
  const data = { ...current, ...patch };
  delete data.id;
  if (['orders', 'entries', 'manager_transfers', 'company_expenses', 'company_exchanges'].includes(table)) {
    data.createdBy = current?.createdBy ?? account.id;
    data.createdAt = current?.createdAt ?? Date.now();
    data.updatedAt = Date.now();
  }
  if (table === 'orders') {
    const { rowCount } = await db.query("SELECT 1 FROM accounts WHERE id = $1 AND role IN ('owner', 'ru')", [scope]);
    if (!rowCount) throw new BadRequestException('Сотрудник учёта не найден.');
    if (typeof data.client !== 'string' || !data.client.trim() || data.client.length > 120 ||
      typeof data.clientCode !== 'string' || !data.clientCode.trim() || data.clientCode.length > 60) {
      throw new BadRequestException('Укажите имя и код клиента.');
    }
    if (data.status === 'request') data.status = 'payment';
    if (!['payment', 'buyout', 'warehouse', 'transit', 'moscow', 'done', 'cancelled'].includes(String(data.status))) {
      throw new BadRequestException('Укажите допустимый этап сделки.');
    }
    data.code = id;
  }
  if (table === 'entries') {
    if (current && data.orderId !== current.orderId) throw new BadRequestException('Сделку записи менять нельзя.');
    if (!(await readOne(db, { table: 'orders', scope, id: String(data.orderId) }))) throw new BadRequestException('Сделка не найдена.');
  }
  return normalizeMoney(data, ['entries', 'company_expenses'].includes(table));
}

async function canAccessFile(db: PoolClient, app: App, account: Account, id: string) {
  if (account.role === 'owner') return true;
  if (app === 'uchet') {
    const { rowCount } = await db.query("SELECT 1 FROM entries WHERE scope = $1 AND data->>'receipt' = $2 LIMIT 1", [account.id, id]);
    return Boolean(rowCount);
  }
  const { rowCount } = await db.query(`SELECT 1 FROM search_requests AS r WHERE
    ($2 <> 'ru' OR r.data->>'createdBy' = $3) AND
    ((r.data->'photos') ? $1 OR EXISTS (SELECT 1 FROM search_options o WHERE o.scope = r.id AND o.data->>'photo' = $1))
    LIMIT 1`, [id, account.role, account.id]);
  return Boolean(rowCount);
}

@ApiTags('CRM')
@ApiCookieAuth()
@UseGuards(SignedIn)
@Controller(':app')
class RecordsController {
  constructor(private readonly db: Database, private readonly storage: AttachmentStorage) {}

  @Get('snapshot')
  async snapshot(@Param('app') name: string, @Req() request: AuthenticatedRequest, @Query('doc') documents?: unknown, @Query('collection') collections?: unknown) {
    const app = appOf(name);
    checkApp(app, request.account);
    const doc = strings(documents).map((path) => locate(app, path, true));
    const collection = strings(collections).map((path) => locate(app, path, false));
    return this.db.transaction(async (db) => {
      const result = { doc: [] as unknown[], collection: [] as unknown[] };
      for (const location of doc) result.doc.push(await readSnapshot(db, app, request.account, location));
      for (const location of collection) result.collection.push(await readSnapshot(db, app, request.account, location));
      return result;
    }, true);
  }

  @Post('write')
  async write(@Param('app') name: string, @Req() request: AuthenticatedRequest, @Body() body: unknown) {
    const app = appOf(name);
    checkApp(app, request.account);
    if (!Array.isArray(body) || !body.length || body.length > 500) throw new BadRequestException('Некорректный пакет изменений.');
    const changes = body.map((item) => {
      const { action, path, data, expect } = asData(item);
      if (!['create', 'update', 'set', 'delete'].includes(String(action))) throw new BadRequestException('Некорректное действие.');
      return { location: locate(app, path, true), action, patch: action === 'delete' ? null : asData(data), expect };
    });
    await this.db.transaction(async (db) => {
      await db.query('SELECT pg_advisory_xact_lock($1)', [appLock[app]]);
      for (const { location, action, patch, expect } of changes) {
        if (location.table === 'accounts') throw new ForbiddenException('Используйте управление сотрудниками.');
        if (app === 'uchet') checkAccounting(request.account, location, true);
        const current = await readOne(db, location);
        if (action === 'create' && current) throw new ConflictException('Запись уже создана.');
        if (action === 'update' && !current) throw new NotFoundException('Запись не найдена.');
        if (expect && Object.entries(asData(expect)).some(([field, value]) => !isDeepStrictEqual(current?.[field] ?? null, value))) {
          throw new ConflictException('Данные изменились. Обновите страницу и повторите действие.');
        }
        if (app === 'uchet') {
          const data = await accountingChange(db, request.account, location, current, patch);
          await checkAttachments(db, app, request.account, current, data);
          await writeOne(db, location, data);
        } else {
          const result = await changeSearchRecord(db, request.account, location, current, patch);
          await checkAttachments(db, app, request.account, current, result.data);
          await writeOne(db, location, result.data);
          if (result.recalculate) await updateOptionCount(db, location.scope);
          if (result.event) await recordSearchEvent(db, request.account, location.scope || location.id!, result.event, result.note);
        }
      }
    });
    return { ok: true };
  }

  @Post('files')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: FILE_LIMIT, files: 1 } }))
  async upload(@Param('app') name: string, @Req() request: AuthenticatedRequest, @UploadedFile() file?: Express.Multer.File) {
    const app = appOf(name);
    checkApp(app, request.account);
    if (!file?.size || (!IMAGE_MIME.has(file.mimetype) && !(app === 'uchet' && file.mimetype === 'application/pdf'))) {
      throw new HttpException('Неподдерживаемый тип файла.', 415);
    }
    const id = randomUUID();
    const key = this.storage.enabled ? `attachments/${app}/${id}` : null;
    try {
      if (key) await this.storage.put(key, file.mimetype, file.buffer);
      await this.db.query('INSERT INTO attachments (id, app, uploader, mime, content, object_key) VALUES ($1, $2, $3, $4, $5, $6)',
        [id, app, request.account.id, file.mimetype, key ? null : file.buffer, key]);
    } catch (error) {
      if (key) {
        // A dropped PostgreSQL connection can leave the INSERT outcome unknown.
        // Remove the object only after confirming the row is absent.
        const row = await this.db.query('SELECT 1 FROM attachments WHERE id = $1', [id]).catch(() => null);
        if (row?.rowCount === 0) await this.storage.delete(key).catch(() => undefined);
      }
      throw error;
    }
    return { id, contentType: file.mimetype };
  }

  @Get('files/:id')
  async file(@Param('app') name: string, @Param('id') id: string, @Req() request: AuthenticatedRequest, @Res({ passthrough: true }) response: Response) {
    const app = appOf(name);
    checkApp(app, request.account);
    const file = await this.db.transaction(async (db) => {
      const { rows: [record] } = await db.query<{ mime: string; content: Buffer | null; object_key: string | null; uploader: string }>(
        'SELECT mime, content, object_key, uploader FROM attachments WHERE id = $1 AND app = $2 AND NOT deleting', [id, app],
      );
      if (!record || (record.uploader !== request.account.id && !(await canAccessFile(db, app, request.account, id)))) {
        throw new NotFoundException('Вложение не найдено.');
      }
      return record;
    }, true);
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    if (file.object_key) {
      const { stream, length } = await this.storage.get(file.object_key);
      return new StreamableFile(stream, { type: file.mime, length });
    }
    return new StreamableFile(file.content!, { type: file.mime });
  }

  @Delete('files/:id')
  async deleteFile(@Param('app') name: string, @Param('id') id: string, @Req() request: AuthenticatedRequest) {
    const app = appOf(name);
    checkApp(app, request.account);
    const referenced = app === 'uchet'
      ? "SELECT 1 FROM entries WHERE data->>'receipt' = $1 UNION ALL SELECT 1 FROM company_expenses WHERE data->>'receipt' = $1"
      : "SELECT 1 FROM search_requests WHERE (data->'photos') ? $1 UNION ALL SELECT 1 FROM search_options WHERE data->>'photo' = $1";
    const key = await this.db.transaction(async (db) => {
      await db.query('SELECT pg_advisory_xact_lock($1)', [appLock[app]]);
      const allowed = `id = $1 AND app = $2 AND ($3 OR uploader = $4) AND NOT EXISTS (${referenced})`;
      const params = [id, app, request.account.role === 'owner', request.account.id];
      const { rows: [attachment] } = await db.query<{ object_key: string }>(
        `UPDATE attachments SET deleting = true WHERE ${allowed} AND object_key IS NOT NULL RETURNING object_key`, params,
      );
      if (attachment) return attachment.object_key;
      await db.query(`DELETE FROM attachments WHERE ${allowed} AND object_key IS NULL`, params);
      return null;
    });
    if (key) {
      // Keep the row out of reads and writes while the external deletion can be retried.
      await this.storage.delete(key);
      await this.db.query('DELETE FROM attachments WHERE id = $1 AND app = $2 AND object_key = $3 AND deleting', [id, app, key]);
    }
    return { ok: true };
  }
}

@Module({ imports: [AuthModule], controllers: [RecordsController], providers: [AttachmentStorage] })
export class RecordsModule {}
