export type Role = 'owner' | 'ru' | 'cn';
export type Account = { id: string; name: string; email: string; role: Role; active: boolean };

export const roles: Record<Role, string> = { owner: 'Владелец', ru: 'Менеджер в России', cn: 'Менеджер в Китае' };

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`/api/v1${path}`, { cache: 'no-store', ...options });
  if (!response.ok) {
    const error = await response.json().catch(() => null);
    const message = typeof error?.message === 'string' ? error.message : 'Сервер не смог выполнить запрос.';
    throw new ApiError(response.status, message);
  }
  return response.json() as Promise<T>;
}

export function jsonRequest(method: string, body?: object): RequestInit {
  return { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body ?? {}) };
}
