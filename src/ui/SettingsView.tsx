import { useEffect, useState } from 'react';
import { exportAll, importAll, uid } from '../core/db';
import type { ProviderConfig, Receipt, Settings, Task } from '../core/types';
import { complete } from '../core/llm/providers';
import { cleanKey, keyProblem } from '../core/vault';
import { setKey, updateSettings, useKeys } from './state';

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
  const keys = useKeys();
  const [routes, setRoutes] = useState(() => routeText(settings));
  useEffect(() => setRoutes(routeText(settings)), [settings.routes]);
  if (!keys) return null;

  const editProvider = (id: string, patch: Partial<ProviderConfig>) =>
    updateSettings((s) => ({ ...s, providers: s.providers.map((p) => (p.id === id ? { ...p, ...patch } : p)) }));
  const price = (v: string) => (v === '' || Number(v) < 0 ? undefined : Number(v));

  return (
    <section>
      <h3>API keys</h3>
      <p className="muted">Paste a key and click Save. Click Test to check it with one tiny call. Keys are encrypted on this device and only go to the provider you call.</p>
      {settings.providers.map((p) => (
        <ProviderRow key={p.id} p={p} saved={keys[p.id]} onEdit={editProvider} price={price} />
      ))}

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

function ProviderRow({ p, saved, onEdit, price }: {
  p: ProviderConfig;
  saved?: string;
  onEdit: (id: string, patch: Partial<ProviderConfig>) => void;
  price: (v: string) => number | undefined;
}) {
  const [value, setValue] = useState(saved ?? '');
  const [show, setShow] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => setValue(saved ?? ''), [saved]);
  const dirty = cleanKey(value) !== (saved ?? '');

  async function save() {
    const problem = keyProblem(p.id, value);
    if (problem) return setStatus({ ok: false, text: problem });
    try {
      await setKey(p.id, value);
      setStatus({ ok: true, text: cleanKey(value) ? 'Saved.' : 'Key removed.' });
    } catch (e: any) {
      setStatus({ ok: false, text: `Could not save: ${e?.message ?? e}` });
    }
  }

  async function test() {
    const k = cleanKey(value);
    if (!k) return setStatus({ ok: false, text: 'Paste a key first.' });
    const problem = keyProblem(p.id, k);
    if (problem) return setStatus({ ok: false, text: problem });
    setBusy(true);
    setStatus(null);
    const t0 = performance.now();
    try {
      await complete(p, k, [{ role: 'user', content: 'Reply with the single word OK.' }], 5);
      if (dirty) await setKey(p.id, k);
      setStatus({ ok: true, text: `Key works. ${p.model} answered in ${Math.round(performance.now() - t0)} ms.${dirty ? ' Saved.' : ''}` });
    } catch (e: any) {
      setStatus({ ok: false, text: e?.message ?? String(e) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="provider">
      <div className="row between-static"><b>{p.label}</b>{saved && <span className="tag ok">key saved</span>}</div>
      <div className="row nowrap">
        <input className={show ? '' : 'masked'} type="text" value={value} placeholder="Paste API key"
          autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} data-1p-ignore data-lpignore="true"
          onChange={(e) => setValue(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && save()} />
        <button className="ghost" onClick={() => setShow(!show)}>{show ? 'Hide' : 'Show'}</button>
      </div>
      <div className="row">
        <button className={dirty ? 'primary' : ''} onClick={save}>Save</button>
        <button onClick={test} disabled={busy}>{busy ? 'Testing…' : 'Test'}</button>
      </div>
      {status && <div className={status.ok ? 'note' : 'error'}>{status.text}</div>}
      <details>
        <summary>Model and prices</summary>
        <label>Model<input value={p.model} onChange={(e) => onEdit(p.id, { model: e.target.value.trim() })} /></label>
        <div className="row">
          <label>USD per 1M input tokens
            <input className="num" type="number" min={0} step="0.01" value={p.priceInPerM ?? ''} onWheel={(e) => e.currentTarget.blur()}
              onChange={(e) => onEdit(p.id, { priceInPerM: price(e.target.value) })} />
          </label>
          <label>USD per 1M output tokens
            <input className="num" type="number" min={0} step="0.01" value={p.priceOutPerM ?? ''} onWheel={(e) => e.currentTarget.blur()}
              onChange={(e) => onEdit(p.id, { priceOutPerM: price(e.target.value) })} />
          </label>
        </div>
      </details>
    </div>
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
        <input className="num" type="number" min={1} onWheel={(e) => e.currentTarget.blur()} value={v.receiptEvery} onChange={(e) => set({ receiptEvery: Math.max(1, Number(e.target.value)) })} />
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
