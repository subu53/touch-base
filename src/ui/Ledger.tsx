import { useState } from 'react';
import { db, findOrCreatePerson, uid } from '../core/db';
import { dueToday } from '../core/rules';
import { conversationsStarted } from '../core/voice';
import type { Person, Settings, Tier, Touch } from '../core/types';
import { ago, useLive } from './state';

const TIERS: Tier[] = ['buyer', 'aspirational', 'peer', 'other'];
const LABEL: Record<Touch['type'], string> = {
  like: 'Liked', comment: 'Commented', reply: 'Replied', question: 'Asked', author_reply: 'They replied',
  request: 'Connection request', dm: 'DM',
};

export function Ledger({ settings }: { settings: Settings }) {
  const people = useLive(() => db.people.orderBy('name').toArray(), [], [] as Person[]);
  const touches = useLive(() => db.touches.toArray(), [], [] as Touch[]);
  const [open, setOpen] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const [filter, setFilter] = useState('');

  const due = dueToday(people, touches, settings.rules);
  const month = Date.now() - 30 * 86_400_000;

  const log = (personId: string, type: Touch['type']) => db.touches.add({ id: uid(), personId, type, at: Date.now() });
  const update = (id: string, patch: Partial<Person>) => db.people.update(id, patch);

  async function add() {
    if (!newName.trim()) return;
    await findOrCreatePerson(newName);
    setNewName('');
  }

  async function remove(p: Person) {
    if (!confirm(`Delete ${p.name} and all touches with them? This cannot be undone.`)) return;
    await db.transaction('rw', [db.people, db.touches, db.posts], async () => {
      await db.touches.where('personId').equals(p.id).delete();
      await db.posts.where('personId').equals(p.id).delete();
      await db.people.delete(p.id);
    });
  }

  const shown = people.filter((p) => !filter || p.name.toLowerCase().includes(filter.toLowerCase()));

  const started30 = conversationsStarted(touches, month);
  const startedAll = conversationsStarted(touches);
  const commented30 = new Set(touches.filter((t) => t.type === 'comment' && t.at >= month).map((t) => t.postId)).size;

  return (
    <div className="stack">
      <div className="grid3">
        <div className="stat headline"><div className="muted">Conversations started, 30d</div><b>{started30}</b></div>
        <div className="stat"><div className="muted">Reply rate, 30d</div><b>{commented30 ? `${Math.round((started30 / commented30) * 100)}%` : 'n/a'}</b></div>
        <div className="stat"><div className="muted">Conversations, all time</div><b>{startedAll}</b></div>
      </div>
      <h3>Due today ({due.length})</h3>
      {due.length === 0 && <div className="muted">Nothing due. Add people you want to warm up below.</div>}
      {due.slice(0, 25).map((d) => (
        <div key={d.person.id + d.kind} className={`due ${d.kind}`}>
          <div>
            <b>{d.person.name}</b> <span className="tag">{d.person.tier}</span>
            <div className="muted">{d.note}</div>
            {(d.person.focus || d.person.detail) && (
              <div className="memory">{d.person.focus && <>Focused on: {d.person.focus}. </>}{d.person.detail && <>They shared: {d.person.detail}.</>}</div>
            )}
          </div>
          {d.kind === 'request' ? (
            <div className="row">
              <button onClick={() => log(d.person.id, 'request')}>Request sent</button>
              <button className="ghost" onClick={() => update(d.person.id, { connected: true })}>Already connected</button>
            </div>
          ) : (
            d.person.profileUrl && <a href={`${d.person.profileUrl.replace(/\/$/, '')}/recent-activity/all/`} target="_blank" rel="noreferrer">Latest posts</a>
          )}
        </div>
      ))}

      <h3>People ({people.length})</h3>
      <div className="row">
        <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Add a person by name" onKeyDown={(e) => e.key === 'Enter' && add()} />
        <button onClick={add}>Add</button>
      </div>
      {people.length > 8 && <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter by name" />}

      {shown.map((p) => {
        const theirs = touches.filter((t) => t.personId === p.id).sort((a, b) => b.at - a.at);
        const recent = theirs.filter((t) => t.at > month && t.type !== 'author_reply').length;
        return (
          <div key={p.id} className="person">
            <div className="row between" onClick={() => setOpen(open === p.id ? null : p.id)}>
              <div><b>{p.name}</b> <span className="tag">{p.tier}</span>{p.connected && <span className="tag ok">connected</span>}</div>
              <div className="muted">{recent} in 30d · {theirs[0] ? ago(theirs[0].at) : 'never'}</div>
            </div>
            {open === p.id && (
              <div className="stack inner">
                <div className="row">
                  <select value={p.tier} onChange={(e) => update(p.id, { tier: e.target.value as Tier })}>
                    {TIERS.map((t) => <option key={t} value={t}>{t}</option>)}
                  </select>
                  <label className="inline"><input type="checkbox" checked={p.connected} onChange={(e) => update(p.id, { connected: e.target.checked })} /> connected</label>
                </div>
                <input defaultValue={p.profileUrl ?? ''} placeholder="Profile URL" onBlur={(e) => update(p.id, { profileUrl: e.target.value.trim() || undefined })} />
                <input defaultValue={p.focus ?? ''} placeholder="What they are focused on right now" onBlur={(e) => update(p.id, { focus: e.target.value.trim() || undefined })} />
                <input defaultValue={p.detail ?? ''} placeholder="A real detail they shared" onBlur={(e) => update(p.id, { detail: e.target.value.trim() || undefined })} />
                <input defaultValue={p.respect ?? ''} placeholder="Why you respect them" onBlur={(e) => update(p.id, { respect: e.target.value.trim() || undefined })} />
                <textarea rows={2} defaultValue={p.notes ?? ''} placeholder="Other notes: what they sell, what they care about" onBlur={(e) => update(p.id, { notes: e.target.value })} />
                <div className="row">
                  <button onClick={() => log(p.id, 'like')}>+ Like</button>
                  <button onClick={() => log(p.id, 'request')}>+ Request</button>
                  <button onClick={() => log(p.id, 'dm')}>+ DM</button>
                  <button className="ghost danger" onClick={() => remove(p)}>Delete</button>
                </div>
                <ul className="timeline">
                  {theirs.map((t) => (
                    <li key={t.id}>
                      <span className="muted">{new Date(t.at).toLocaleDateString()}</span> {LABEL[t.type]}
                      {t.text && <div className="quote">{t.text}</div>}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
