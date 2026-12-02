import { BadRequestException } from '@nestjs/common';
import Decimal from 'decimal.js';
import type { PoolClient } from 'pg';

export type App = 'uchet' | 'poisk';
export type Data = Record<string, unknown>;
export type Location = { table: string; scope: string; id?: string };
const keyPattern = /^[a-zA-Z0-9_-]{1,128}$/;

export function appOf(value: string): App {
  if (value === 'uchet' || value === 'poisk') return value;
  throw new BadRequestException('Неизвестное приложение.');
}

export function locate(app: App, path: unknown, document: boolean): Location {
  if (typeof path !== 'string') throw new BadRequestException('Укажите путь записи.');
  const parts = path.split('/');
  if (!parts.every((part) => keyPattern.test(part)) || Boolean(parts.length % 2) === document) {
    throw new BadRequestException('Некорректный путь записи.');
  }
  const id = document ? parts.pop() : undefined;
  const [family, scope, nested] = parts;
  let table: string | undefined;
  if (app === 'uchet') {
    if (parts.length === 1) table = ({ deals: 'accounts', rates: 'rates', bonus: 'bonuses' } as Record<string, string>)[family];
    if (parts.length === 3 && family === 'deals') {
      table = ({ orders: 'orders', entries: 'entries', transfers: 'manager_transfers' } as Record<string, string>)[nested];
    }
    if (parts.length === 3 && family === 'company' && scope === 'main') {
      table = ({ general: 'company_expenses', exchanges: 'company_exchanges' } as Record<string, string>)[nested];
    }
  } else {
    if (parts.length === 1) table = ({ requests: 'search_requests', events: 'search_events' } as Record<string, string>)[family];
    if (parts.length === 3 && family === 'requests' && nested === 'options') table = 'search_options';
  }
  if (typeof table !== 'string') throw new BadRequestException('Неизвестный раздел.');
  return { table, scope: scope ?? '', id };
}

export function asData(input: unknown): Data {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new BadRequestException('Ожидается объект.');
  return input as Data;
}

export async function readOne(db: PoolClient, { table, scope, id }: Location): Promise<Data | null> {
  const { rows: [row] } = await db.query<{ data: Data }>(`SELECT data FROM ${table} WHERE scope = $1 AND id = $2`, [scope, id]);
  return row?.data ?? null;
}

export async function writeOne(db: PoolClient, { table, scope, id }: Location, data: Data | null, insertOnly = false) {
  if (data === null) {
    await db.query(`DELETE FROM ${table} WHERE scope = $1 AND id = $2`, [scope, id]);
    return;
  }
  await db.query(`INSERT INTO ${table} (scope, id, data) VALUES ($1, $2, $3)
    ON CONFLICT (scope, id) ${insertOnly ? 'DO NOTHING' : 'DO UPDATE SET data = EXCLUDED.data'}`, [scope, id, data]);
}

const moneyFields = ['amount', 'rate', 'cny', 'fromAmount', 'toAmount', 'applied', 'rubPerCny', 'cnyPerUsdt', 'cnyPerUsd', 'bonusPct', 'percent'];

export function normalizeMoney(data: Data, recalculate = false) {
  const result = { ...data };
  for (const field of moneyFields) {
    const value = result[field];
    if (value == null) continue;
    try {
      if (typeof value !== 'string' && typeof value !== 'number') throw new Error();
      const number = new Decimal(value);
      if (!number.isFinite() || number.abs().gte('1e18')) throw new Error();
      result[field] = number.toDecimalPlaces(12, Decimal.ROUND_HALF_UP).toFixed();
    } catch {
      throw new BadRequestException(`Некорректное значение ${field}.`);
    }
  }
  if (recalculate && typeof result.amount === 'string' && typeof result.rate === 'string') {
    const amount = new Decimal(result.amount);
    const rate = new Decimal(result.rate);
    if (!amount.gt(0) || !rate.gt(0) || !['RUB', 'CNY', 'USDT', 'USD'].includes(String(result.cur))) {
      throw new BadRequestException('Проверьте сумму, валюту и курс.');
    }
    const value = result.cur === 'RUB' ? amount.div(rate) : result.cur === 'CNY' ? amount : amount.mul(rate);
    result.cny = value.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed();
  }
  return result;
}
