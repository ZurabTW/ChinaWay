'use client';

import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { roles, type Account } from '../lib/api';

type App = 'uchet' | 'poisk';
type Tab = [id: string, label: string];

export function Workspace({ app, account }: { app: App; account: Account }) {
  const root = useRef<HTMLDivElement>(null);
  const [tabs, setTabs] = useState<{ items: Tab[]; active: string }>({ items: [], active: '' });
  const [markup, setMarkup] = useState('');
  const [header, setHeader] = useState({ title: app === 'uchet' ? 'Trust Way · Учёт' : 'Поиск товара', language: 'ru', role: roles[account.role] });
  const [status, setStatus] = useState({ text: 'Подключаюсь к базе…', warn: false });

  useEffect(() => {
    const controller = new AbortController();
    let dispose: (() => void) | undefined;
    const workspace = root.current!;
    const loader = app === 'uchet' ? import('../features/accounting.js') : import('../features/search.js');
    loader.then(({ mount }) => {
      if (controller.signal.aborted) return;
      dispose = mount(workspace, {
        setTabs: (items: Tab[], active: string) => setTabs({ items, active }),
        setMain: (value: string) => flushSync(() => setMarkup(value)),
        setHeader,
        setStatus: (text: string, warn: boolean) => setStatus({ text, warn }),
      }, account, controller.signal);
    }).catch(() => {
      if (!controller.signal.aborted) setStatus({ text: 'Не удалось открыть раздел.', warn: true });
    });
    return () => { controller.abort(); dispose?.(); };
  }, [app, account]);

  return <div className={`app workspace-${app}`} ref={root}>
    <link rel="stylesheet" href={`/workspace/${app}.css`} precedence={app} />
    <div className="top">
      <div className="brand"><h1>{header.title}</h1><span className="who">{account.name}</span></div>
      <span className="role">{header.role}</span>
      {app === 'poisk' && <><span className="spacer" /><div className="lang" role="group" aria-label="Язык / 语言">
        <button type="button" data-lang="ru" aria-pressed={header.language === 'ru'}>RU</button>
        <button type="button" data-lang="zh" aria-pressed={header.language === 'zh'}>中文</button>
      </div></>}
    </div>
    <nav className="tabs" id="tabs" role="tablist" aria-label="Разделы" hidden={tabs.items.length < 2}>
      {tabs.items.map(([id, label]) => <button type="button" key={id} className="tab" role="tab" data-tab={id} aria-selected={tabs.active === id}>{label}</button>)}
    </nav>
    <div id="status" role="status" className={`notice${status.warn ? ' warn' : ''}`} hidden={!status.text}>{status.text}</div>
    <main id="main" dangerouslySetInnerHTML={{ __html: markup }} />
  </div>;
}
