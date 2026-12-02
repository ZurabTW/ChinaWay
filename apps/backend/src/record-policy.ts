import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import type { PoolClient } from 'pg';
import { randomUUID } from 'node:crypto';
import type { Account } from './auth';
import { type App, type Data, type Location, readOne, writeOne } from './catalog';

export function checkApp(app: App, account: Account) {
  if (app === 'uchet' && account.role === 'cn') throw new ForbiddenException('Доступ к учёту ограничен.');
}

export function checkAccounting(account: Account, location: Location, write: boolean) {
  if (account.role === 'owner') return;
  const { table, scope, id } = location;
  if (['orders', 'entries', 'manager_transfers'].includes(table) && scope === account.id) return;
  if (!write && (table === 'rates' || (table === 'bonuses' && id === account.id))) return;
  throw new ForbiddenException('Нет доступа к записи учёта.');
}

export function canReadRequest(account: Account, request: Data) {
  return account.role !== 'ru' || request.createdBy === account.id;
}

const requestLocation = (id: string): Location => ({ table: 'search_requests', scope: '', id });

export async function visibleRequest(db: PoolClient, account: Account, id: string) {
  const request = await readOne(db, requestLocation(id));
  if (!request || !canReadRequest(account, request)) throw new NotFoundException('Заявка не найдена.');
  return request;
}

export async function recordSearchEvent(db: PoolClient, account: Account, id: string, type: string, note?: unknown) {
  await writeOne(db, { table: 'search_events', scope: '', id: randomUUID() }, {
    reqId: id, type, uid: account.id, ts: Date.now(), ...(typeof note === 'string' && note ? { note: note.slice(0, 300) } : {}),
  });
}

const searchStatus: Record<string, { previous: string[]; side: 'ru' | 'cn'; event: string }> = {
  work: { previous: ['new', 'rework'], side: 'cn', event: 'taken' },
  review: { previous: ['work'], side: 'cn', event: 'delivered' },
  done: { previous: ['review'], side: 'ru', event: 'accepted' },
  bad: { previous: ['review'], side: 'ru', event: 'rejected' },
  rework: { previous: ['review'], side: 'ru', event: 'reworked' },
  off: { previous: ['new', 'work', 'rework'], side: 'ru', event: 'cancelled' },
};

function allowedOnly(data: Data, fields: string[]) {
  if (Object.keys(data).some((key) => !fields.includes(key))) throw new BadRequestException('Некорректные поля записи.');
}

function stringFields(data: Data, fields: Record<string, number>) {
  const normalized: Data = {};
  for (const [key, limit] of Object.entries(fields)) {
    if (!(key in data)) continue;
    const value = data[key];
    if (typeof value !== 'string' || value.length > limit) throw new BadRequestException(`Некорректное поле ${key}.`);
    normalized[key] = value.trim();
  }
  return normalized;
}

export async function changeSearchRecord(
  db: PoolClient, account: Account, location: Location, current: Data | null, patch: Data | null,
) {
  const { table, scope, id } = location;
  if (table === 'search_requests') {
    if (!patch) throw new ForbiddenException('Заявку можно отменить в интерфейсе.');
    if (!current) {
      if (account.role === 'cn') throw new ForbiddenException('Создание заявок доступно менеджеру в России.');
      const fields = stringFields(patch, { title: 200, code: 60, qty: 80, price: 80, details: 2000, link: 500 });
      if (!fields.title || !Array.isArray(patch.photos) || patch.photos.length > 6) throw new BadRequestException('Укажите название заявки и проверьте фотографии.');
      return { data: { ...fields, photos: patch.photos, createdBy: account.id, createdAt: Date.now(), updatedAt: Date.now(), status: 'new', reworks: 0, optCount: 0 }, event: 'created' };
    }
    if (!canReadRequest(account, current)) throw new ForbiddenException('Нет доступа к заявке.');
    if ('photos' in patch) {
      allowedOnly(patch, ['photos']);
      if (account.role !== 'owner' && (account.role !== 'ru' || current.createdBy !== account.id)) {
        throw new ForbiddenException('Фотографии может удалить автор заявки или владелец.');
      }
      const previous = Array.isArray(current.photos) ? current.photos : [];
      const photos = patch.photos;
      if (!Array.isArray(photos) || photos.length >= previous.length || photos.some((photo) => !previous.includes(photo)) || new Set(photos).size !== photos.length) {
        throw new BadRequestException('Некорректный список фотографий.');
      }
      return { data: { ...current, photos, updatedAt: Date.now() } };
    }
    if ('status' in patch) {
      const status = String(patch.status);
      const transition = Object.hasOwn(searchStatus, status) ? searchStatus[status] : undefined;
      if (!transition?.previous.includes(String(current.status))) throw new ConflictException('Этап заявки изменился.');
      if (account.role !== 'owner' && account.role !== transition.side) throw new ForbiddenException('Действие недоступно этой роли.');
      if (status === 'review' && (Number(current.optCount) < 1 || (account.role !== 'owner' && current.takenBy !== account.id))) {
        throw new ConflictException('Заявка должна быть у вас в работе и содержать варианты.');
      }
      const note = typeof patch.comment === 'string' ? patch.comment.trim().slice(0, 2000) : '';
      if (status === 'rework' && !note) throw new BadRequestException('Укажите, что нужно искать дальше.');
      const now = Date.now();
      const data: Data = { ...current, status, updatedAt: now };
      if (status === 'work') Object.assign(data, { takenBy: account.id, takenAt: current.takenAt ?? now });
      if (status === 'review') data.deliveredAt = now;
      if (['done', 'bad', 'off'].includes(status)) data.closedAt = now;
      if (['done', 'bad', 'rework'].includes(status)) data.reviewedAt = now;
      if (['bad', 'rework'].includes(status)) Object.assign(data, { comment: note, commentZh: '' });
      if (status === 'rework') Object.assign(data, { reworkAt: now, reworks: Number(current.reworks || 0) + 1 });
      return { data, event: transition.event, note };
    }
    allowedOnly(patch, ['titleZh', 'detailsZh', 'commentZh']);
    return { data: { ...current, ...stringFields(patch, { titleZh: 300, detailsZh: 3000, commentZh: 1000 }) } };
  }
  if (table !== 'search_options') throw new ForbiddenException('Журнал действий заполняется автоматически.');
  const request = await visibleRequest(db, account, scope);
  if (current && patch && !('photo' in patch)) {
    allowedOnly(patch, ['titleRu', 'noteRu']);
    return { data: { ...current, ...stringFields(patch, { titleRu: 300, noteRu: 2000 }) } };
  }
  if (request.status !== 'work' || (account.role !== 'owner' && (account.role !== 'cn' || request.takenBy !== account.id))) {
    throw new ForbiddenException('Варианты может менять исполнитель заявки.');
  }
  if (current && patch) {
    allowedOnly(patch, ['photo']);
    if (patch.photo !== null) throw new BadRequestException('Некорректное вложение.');
    return { data: { ...current, photo: null } };
  }
  if (!patch) return { data: null, recalculate: true };
  const fields = stringFields(patch, { title: 200, price: 60, moq: 60, lead: 60, link: 500, note: 1500 });
  if (!fields.title) throw new BadRequestException('Укажите, что нашли.');
  return { data: { ...fields, photo: patch.photo ?? null, createdBy: account.id, createdAt: Date.now() }, event: 'optAdded', note: fields.title, recalculate: true };
}

export async function updateOptionCount(db: PoolClient, id: string) {
  const { rows: [row] } = await db.query<{ count: number }>('SELECT count(*)::int AS count FROM search_options WHERE scope = $1', [id]);
  await db.query(`UPDATE search_requests SET data = data || jsonb_build_object('optCount', $2::int, 'updatedAt', $3::bigint)
     WHERE scope = '' AND id = $1`, [id, row.count, Date.now()]);
}
