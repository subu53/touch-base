import { useEffect, useState } from 'react';
import { exportAll, importAll, uid } from '../core/db';
import type { ProviderConfig, Receipt, Settings, Task } from '../core/types';
import { lockVault, saveVault, unlockVault, updateSettings, useVault } from './state';

export function SettingsView({ settings }: { settings: Settings }) {
  return (
    <div className="stack">
      <Keys settings={settings} />
      <Voice settings={settings} />
      <Rules settings={settings} />
      <Backup />
    </div>
  );
}

function Keys({ settings }: { settings: Settings }) {
  const [state, keys] = useVault();
  const [pass, setPass] = useState('');
  const [draftKeys, setDraftKeys] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState('');
  const [routes, setRoutes] = useState(() => routeText(settings));

  useEffect(() => setDraftKeys(keys), [state]);
  useEffect(() => setRoutes(routeText(settings)), [settings.routes]);

  const editProvider = (id: string, patch: Partial<ProviderConfig>) =>
    updateSettings((s) => ({ ...s, providers: s.providers.map((p) => (p.id === id ? { ...p, ...patch } : p)) }));

  if (state === 'loading') return null;

  if (state === 'locked') {
    return (
      <section>
        <h3>API keys</h3>
        <p className="muted">Your keys are encrypted on this device. Enter your passphrase to unlock them.</p>
        <div className="row">
          <input type="password" value={pass} onChange={(e) => setPass(e.target.value)} placeholder="Passphrase" autoComplete="current-password"
            onKeyDown={(e) => e.key === 'Enter' && unlockVault(pass).then(() => setMsg('')).catch((er) => setMsg(er.message))} />
          <button className="primary" onClick={() => unlockVault(pass).then(() => setMsg('')).catch((er) => setMsg(er.message))}>Unlock</button>
        </div>
        {msg && <div className="error">{msg}</div>}
      </section>
    );
  }

  return (
    <section>
      <h3>API keys and models</h3>
      <p className="muted">Keys never leave this device except to the provider you call. They are encrypted with your passphrase.</p>
      {settings.providers.map((p) => (
        <div key={p.id} className="provider">
          <b>{p.label}</b>
          <input type="password" autoComplete="off" value={draftKeys[p.id] ?? ''} placeholder="API key"
            onChange={(e) => setDraftKeys({ ...draftKeys, [p.id]: e.target.value })} />
          <div className="row">
            <input value={p.model} onChange={(e) => editProvider(p.id, { model: e.target.value })} title="Model" />
            <input className="num" type="number" step="0.01" value={p.priceInPerM ?? ''} placeholder="$ in/M" title="Price per million input tokens, USD"
              onChange={(e) => editProvider(p.id, { priceInPerM: e.target.value === '' ? undefined : Number(e.target.value) })} />
            <input className="num" type="number" step="0.01" value={p.priceOutPerM ?? ''} placeholder="$ out/M" title="Price per million output tokens, USD"
              onChange={(e) => editProvider(p.id, { priceOutPerM: e.target.value === '' ? undefined : Number(e.target.value) })} />
          </div>
        </div>
      ))}
      <label>{state === 'none' ? 'Choose a passphrase (8+ characters)' : 'Passphrase to save changes'}
        <input type="password" value={pass} onChange={(e) => setPass(e.target.value)} autoComplete="new-password" />
      </label>
      <div className="row">
        <button className="primary" onClick={async () => {
          if (pass.length < 8) return setMsg('Use a passphrase of 8 characters or more.');
          await saveVault(draftKeys, pass);
          setPass('');
          setMsg('Keys saved and encrypted.');
        }}>Save keys</button>
        {state === 'open' && <button className="ghost" onClick={() => lockVault()}>Lock</button>}
      </div>
      {msg && <div className="note">{msg}</div>}

      <h4>Model routes</h4>
      <p className="muted">Provider ids in the order to try. The app moves to the next one on a missing key, rate limit or outage. Ids: {settings.providers.map((p) => p.id).join(', ')}</p>
      {(Object.keys(routes) as Task[]).map((task) => (
        <label key={task}>{task}
          <input value={routes[task]} onChange={(e) => setRoutes({ ...routes, [task]: e.target.value })}
            onBlur={() => updateSettings((s) => ({ ...s, routes: { ...s.routes, [task]: routes[task].split(',').map((x) => x.trim()).filter(Boolean) } }))} />
        </label>
      ))}
    </section>
  );
}

const routeText = (s: Settings) =>
  Object.fromEntries(Object.entries(s.routes).map(([k, v]) => [k, v.join(', ')])) as Record<Task, string>;

function Voice({ settings }: { settings: Settings }) {
  const v = settings.voice;
  const set = (patch: Partial<Settings['voice']>) => updateSettings((s) => ({ ...s, voice: { ...s.voice, ...patch } }));
  const receiptsText = v.receipts.map((r) => `${r.label} | ${r.text}`).join('\n');
  return (
    <section>
      <h3>Your voice</h3>
      <label>Who you are and who you help
        <textarea rows={4} defaultValue={v.about} onBlur={(e) => set({ about: e.target.value })}
          placeholder="Data scientist in Nairobi. I build ML and AI agents for businesses. I write plainly and like specific numbers." />
      </label>
      <label>Examples of your own comments (one per line)
        <textarea rows={4} defaultValue={v.samples.join('\n')} onBlur={(e) => set({ samples: e.target.value.split('\n').map((x) => x.trim()).filter(Boolean) })} />
      </label>
      <label>Receipts: pieces of your work, one per line as "label | short description"
        <textarea rows={3} defaultValue={receiptsText} onBlur={(e) => {
          const prev = new Map(v.receipts.map((r) => [r.label, r]));
          const receipts: Receipt[] = e.target.value.split('\n').map((line) => {
            const [label, ...rest] = line.split('|');
            const l = label.trim();
            return { id: prev.get(l)?.id ?? uid(), label: l, text: rest.join('|').trim() || l, lastUsed: prev.get(l)?.lastUsed };
          }).filter((r) => r.label);
          set({ receipts });
        }} />
      </label>
      <label>Use a receipt in one comment out of every
        <input className="num" type="number" min={1} value={v.receiptEvery} onChange={(e) => set({ receiptEvery: Math.max(1, Number(e.target.value)) })} />
      </label>
      <label>Banned words and phrases (comma separated)
        <textarea rows={4} defaultValue={v.bannedWords.join(', ')} onBlur={(e) => set({ bannedWords: e.target.value.split(',').map((x) => x.trim()).filter(Boolean) })} />
      </label>
      <label>Banned patterns (regular expressions, one per line)
        <textarea rows={4} defaultValue={v.bannedPatterns.join('\n')} onBlur={(e) => set({ bannedPatterns: e.target.value.split('\n').map((x) => x.trim()).filter(Boolean) })} />
      </label>
    </section>
  );
}

function Rules({ settings }: { settings: Settings }) {
  const r = settings.rules;
  const set = (k: keyof Settings['rules'], n: number) => updateSettings((s) => ({ ...s, rules: { ...s.rules, [k]: Math.max(0, n) } }));
  return (
    <section>
      <h3>Engagement rules</h3>
      <div className="grid3">
        <label>Comments per thread<input className="num" type="number" value={r.maxCommentsPerThread} onChange={(e) => set('maxCommentsPerThread', +e.target.value)} /></label>
        <label>Replies per thread<input className="num" type="number" value={r.maxRepliesPerThread} onChange={(e) => set('maxRepliesPerThread', +e.target.value)} /></label>
        <label>Touches per person per 30 days<input className="num" type="number" value={r.maxTouchesPerMonth} onChange={(e) => set('maxTouchesPerMonth', +e.target.value)} /></label>
      </div>
    </section>
  );
}

function Backup() {
  const [msg, setMsg] = useState('');
  async function doExport() {
    const blob = new Blob([await exportAll()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `touch-base-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  }
  return (
    <section>
      <h3>Backup</h3>
      <p className="muted">Everything lives in this browser only. Export a backup each week. Backups leave your API keys out.</p>
      <div className="row">
        <button onClick={doExport}>Export backup</button>
        <label className="button">Import backup or profile
          <input type="file" accept="application/json" hidden onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            try {
              await importAll(await f.text());
              setMsg('Imported. Reloading…');
              setTimeout(() => location.reload(), 600);
            } catch (er: any) {
              setMsg(er.message);
            }
          }} />
        </label>
      </div>
      {msg && <div className="note">{msg}</div>}
    </section>
  );
}
