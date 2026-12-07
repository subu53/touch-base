import { useState } from 'react';
import { db } from '../core/db';
import type { LlmCall } from '../core/types';
import { Ledger } from './Ledger';
import { SettingsView } from './SettingsView';
import { Studio } from './Studio';
import { IS_EXT, SHELL, useKeys, useLive, useSettings } from './state';

export const STORE_URL = 'https://chromewebstore.google.com/detail/touch-base/dllbggopefeeoipkkkodkalabkigfmco';
const isMobile = () => typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);

type Tab = 'studio' | 'ledger' | 'usage' | 'settings';

export function App() {
  const settings = useSettings();
  const keys = useKeys();
  const hasKey = !!keys && Object.keys(keys).length > 0;
  const [tab, setTab] = useState<Tab>('studio');
  if (!settings) return <div className="pad muted">Loading…</div>;

  return (
    <div className={`app ${SHELL}`}>
      <header>
        <div className="brand">touch-base</div>
        <nav>
          {(['studio', 'ledger', 'usage', 'settings'] as Tab[]).map((t) => (
            <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>
              {t === 'studio' ? 'Draft' : t[0].toUpperCase() + t.slice(1)}
              {t === 'settings' && keys && !hasKey && <span className="dot" title="Add an API key" />}
            </button>
          ))}
        </nav>
      </header>
      {!IS_EXT && isMobile() && <MobileNote />}
      {!IS_EXT && !isMobile() && (
        <div className="banner">
          Works best as the Chrome extension: highlight a post, right-click, draft.{' '}
          <a href={`${STORE_URL}?utm_source=webapp&utm_medium=banner&utm_campaign=install`} target="_blank" rel="noreferrer">Add to Chrome</a>
        </div>
      )}
      <main>
        {tab === 'studio' && <Studio settings={settings} />}
        {tab === 'ledger' && <Ledger settings={settings} />}
        {tab === 'usage' && <Usage />}
        {tab === 'settings' && <SettingsView settings={settings} />}
      </main>
      <footer className="muted">You post on LinkedIn yourself. touch-base never reads or acts on LinkedIn for you.</footer>
    </div>
  );
}

function Usage() {
  const calls = useLive(() => db.calls.orderBy('at').reverse().limit(200).toArray(), [], [] as LlmCall[]);
  const day = Date.now() - 86_400_000;
  const month = Date.now() - 30 * 86_400_000;
  const sum = (from: number) => calls.filter((c) => c.at > from && c.ok).reduce(
    (a, c) => ({ n: a.n + 1, tin: a.tin + c.inTokens, tout: a.tout + c.outTokens, usd: a.usd + c.costUsd }),
    { n: 0, tin: 0, tout: 0, usd: 0 },
  );
  const d = sum(day);
  const m = sum(month);
  return (
    <div className="stack">
      <div className="grid3">
        <div className="stat"><div className="muted">Calls, 24h</div><b>{d.n}</b></div>
        <div className="stat"><div className="muted">Cost per draft, 30d</div><b>{m.n ? `$${(m.usd / m.n).toFixed(5)}` : 'n/a'}</b></div>
        <div className="stat"><div className="muted">Tokens, 24h</div><b>{(d.tin + d.tout).toLocaleString()}</b></div>
        <div className="stat"><div className="muted">Spend, 30d</div><b>${m.usd.toFixed(4)}</b></div>
      </div>
      <p className="muted">Costs use the prices under Settings, Model and prices. Starting prices ship with the app. Check them against your provider.</p>
      <table>
        <thead><tr><th>When</th><th>Task</th><th>Model</th><th>Tokens</th><th>ms</th><th></th></tr></thead>
        <tbody>
          {calls.map((c) => (
            <tr key={c.id} title={c.error ?? ''}>
              <td>{new Date(c.at).toLocaleString()}</td>
              <td>{c.task}</td>
              <td>{c.provider}/{c.model}</td>
              <td>{c.inTokens}+{c.outTokens}</td>
              <td>{c.ms}</td>
              <td>{c.ok ? 'ok' : 'failed'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function MobileNote() {
  const link = `${STORE_URL}?utm_source=webapp&utm_medium=mobile&utm_campaign=install`;
  const mail = `mailto:?subject=${encodeURIComponent('Install touch-base on my laptop')}&body=${encodeURIComponent(`Open this in Chrome on your computer:\n${link}`)}`;
  return (
    <div className="banner">
      touch-base is a Chrome extension for desktop. Send yourself the link for later.{' '}
      <a href={mail}>Email me the link</a>
    </div>
  );
}
