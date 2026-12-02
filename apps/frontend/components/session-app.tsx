'use client';

import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import { api, ApiError, jsonRequest, roles, type Account } from '../lib/api';
import { Workspace } from './workspace';

type Section = 'uchet' | 'poisk' | 'team';
const sections: Record<Section, { url: string; label: string }> = {
  uchet: { url: '/uchet.html', label: 'Учёт' },
  poisk: { url: '/poisk.html', label: 'Поиск товара' },
  team: { url: '/team', label: 'Сотрудники' },
};

function problem(error: unknown) {
  return error instanceof ApiError ? error.message : 'Не удалось связаться с сервером Trust Way.';
}

function SignIn({ setup, onSignIn }: { setup: boolean; onSignIn: (account: Account) => void }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    const values = Object.fromEntries(new FormData(event.currentTarget));
    try {
      onSignIn(await api<Account>(`/auth/${setup ? 'setup' : 'login'}`, jsonRequest('POST', values)));
    } catch (reason) { setError(problem(reason)); }
    finally { setBusy(false); }
  }

  return <main className="shell-auth">
    <h1>{setup ? 'Создать профиль владельца' : 'Вход в Trust Way'}</h1>
    {error && <p className="shell-error" role="alert">{error}</p>}
    <form onSubmit={submit}>
      {setup && <label>Имя<input name="name" autoComplete="name" maxLength={120} required /></label>}
      <label>Рабочая почта<input name="email" type="email" autoComplete="username" maxLength={254} required /></label>
      <label>Пароль<input name="password" type="password" autoComplete={setup ? 'new-password' : 'current-password'} minLength={setup ? 12 : undefined} maxLength={256} required /></label>
      {setup && <label>Код настройки<input name="token" type="password" autoComplete="off" required /></label>}
      <button className="shell-submit" disabled={busy}>{setup ? 'Создать профиль и войти' : 'Войти'}</button>
    </form>
  </main>;
}

function Team() {
  const [members, setMembers] = useState<Account[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    api<Account[]>('/users', { signal: controller.signal }).then(setMembers).catch((reason) => {
      if (!controller.signal.aborted) setError(problem(reason));
    });
    return () => controller.abort();
  }, []);

  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setError('');
    setBusy(true);
    try {
      const account = await api<Account>('/users', jsonRequest('POST', Object.fromEntries(new FormData(form))));
      setMembers((list) => [...list, account]);
      form.reset();
    } catch (reason) { setError(problem(reason)); }
    finally { setBusy(false); }
  }

  async function toggle(account: Account) {
    setError('');
    setBusy(true);
    try {
      const updated = await api<Account>(`/users/${encodeURIComponent(account.id)}`, jsonRequest('PATCH', { active: !account.active }));
      setMembers((list) => list.map((item) => item.id === updated.id ? updated : item));
    } catch (reason) { setError(problem(reason)); }
    finally { setBusy(false); }
  }

  return <main>
    <h1>Сотрудники</h1>
    {error && <p className="shell-error" role="alert">{error}</p>}
    <section className="shell-card" aria-label="Доступ сотрудников">
      {members.map((account) => <div className="shell-account" key={account.id}>
        <div><strong>{account.name}</strong><span>{account.email} · {roles[account.role]}{account.active ? '' : ' · Доступ отключён'}</span></div>
        {account.role !== 'owner' && <button className="shell-submit" disabled={busy} onClick={() => toggle(account)}>{account.active ? 'Отключить' : 'Включить'}</button>}
      </div>)}
    </section>
    <section className="shell-card">
      <h2>Добавить сотрудника</h2>
      <form className="shell-form" onSubmit={add}>
        <label>Имя<input name="name" maxLength={120} required /></label>
        <label>Рабочая почта<input name="email" type="email" autoComplete="username" maxLength={254} required /></label>
        <label>Роль<select name="role"><option value="ru">{roles.ru}</option><option value="cn">{roles.cn}</option></select></label>
        <label>Пароль<input name="password" type="password" autoComplete="new-password" minLength={12} maxLength={256} required /></label>
        <button className="shell-submit" disabled={busy}>Добавить сотрудника</button>
      </form>
    </section>
  </main>;
}

export function SessionApp({ section = 'uchet' }: { section?: Section }) {
  const [account, setAccount] = useState<Account | null>(null);
  const [setup, setSetup] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        try { setAccount(await api<Account>('/auth/me', { signal: controller.signal })); }
        catch (reason) {
          if (!(reason instanceof ApiError) || reason.status !== 401) throw reason;
          const status = await api<{ required: boolean }>('/auth/setup', { signal: controller.signal });
          setSetup(status.required);
        }
      } catch (reason) { if (!controller.signal.aborted) setError(problem(reason)); }
      finally { if (!controller.signal.aborted) setLoading(false); }
    }
    void load();
    return () => controller.abort();
  }, []);

  async function logout() {
    try {
      await api('/auth/logout', jsonRequest('POST'));
      setSetup(false);
      setAccount(null);
      setError('');
    } catch (reason) { setError(problem(reason)); }
  }

  if (loading) return <div className="shell shell-status" role="status">Проверяю вход…</div>;
  if (error && !account) return <div className="shell shell-status" role="alert">{error}</div>;
  if (!account) return <div className="shell"><SignIn setup={setup} onSignIn={setAccount} /></div>;

  const allowed: Section[] = account.role === 'owner' ? ['uchet', 'poisk', 'team'] : account.role === 'ru' ? ['uchet', 'poisk'] : ['poisk'];
  const active = allowed.includes(section) ? section : allowed[0];
  return <div className="shell">
    <nav className="shell-nav" aria-label="Приложения Trust Way">
      {allowed.map((id) => <Link key={id} href={sections[id].url} aria-current={id === active ? 'page' : undefined}>{sections[id].label}</Link>)}
      <button type="button" onClick={logout}>Выйти</button>
    </nav>
    {error && <p className="shell-error" role="alert">{error}</p>}
    {active === 'team' ? <Team /> : <Workspace key={active} app={active} account={account} />}
  </div>;
}
