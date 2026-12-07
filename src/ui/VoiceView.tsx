import { useState } from 'react';
import { db, uid } from '../core/db';
import { BLANK_DNA, buildRefineMessages, CAL_ROUNDS, parseSuggestions, SAMPLE_POST, type Suggestion } from '../core/calibrate';
import { MOVE_LABEL } from '../core/draft';
import { routeCompletion } from '../core/llm/router';
import type { Move, Receipt, Settings, VoiceDna, VoiceSettings } from '../core/types';
import { addToBank, computeDna, newEntry, pendingReview, PROMOTE_AT, REVIEW_EVERY } from '../core/voice';
import { ensureRouteAccess, getKey, updateSettings } from './state';

const setVoice = (patch: Partial<VoiceSettings> | ((v: VoiceSettings) => Partial<VoiceSettings>)) =>
  updateSettings((s) => ({ ...s, voice: { ...s.voice, ...(typeof patch === 'function' ? patch(s.voice) : patch) } }));

export function VoiceView({ settings }: { settings: Settings }) {
  const v = settings.voice;
  return (
    <>
      {!v.dna && v.bank.length === 0 && <Calibrate />}
      <section>
        <h3>Who you are</h3>
        <label>Who you are and who you help
          <textarea rows={3} defaultValue={v.about} onBlur={(e) => setVoice({ about: e.target.value })}
            placeholder="Data scientist in Nairobi. I build ML and AI agents for businesses. I write plainly and like specific numbers." />
        </label>
        <p className="muted">Drafts pull from these only when they fit the post.</p>
        <label>What you are building now
          <input defaultValue={v.worldview.building} onBlur={(e) => setVoice((x) => ({ worldview: { ...x.worldview, building: e.target.value } }))} />
        </label>
        <label>Two or three opinions you hold
          <textarea rows={2} defaultValue={v.worldview.opinions} onBlur={(e) => setVoice((x) => ({ worldview: { ...x.worldview, opinions: e.target.value } }))} />
        </label>
        <label>Real experiences and lessons you draw on
          <textarea rows={2} defaultValue={v.worldview.experiences} onBlur={(e) => setVoice((x) => ({ worldview: { ...x.worldview, experiences: e.target.value } }))} />
        </label>
      </section>
      <DnaCard v={v} />
      <Refine settings={settings} />
      <Bank v={v} />
      {(v.dna || v.bank.length > 0) && (
        <details className="section-like">
          <summary>Run calibration again</summary>
          <Calibrate />
        </details>
      )}
      <Style v={v} />
    </>
  );
}

// ---------- cold start ----------

function Calibrate() {
  const [path, setPath] = useState<'a' | 'b' | null>(null);
  const [pasted, setPasted] = useState(['', '', '']);
  const [round, setRound] = useState(0);
  const [dna, setDna] = useState<VoiceDna>(BLANK_DNA);
  const [done, setDone] = useState('');

  async function finishA() {
    const texts = pasted.map((t) => t.trim()).filter((t) => t.split(/\s+/).length >= 4);
    if (texts.length < 2) return setDone('Paste at least two comments or messages you wrote, four words or more each.');
    await setVoice((x) => {
      let bank = x.bank;
      texts.forEach((t) => (bank = addToBank(bank, newEntry(t, 'own'))));
      return { bank, dna: computeDna(bank.map((b) => b.text), x.dna?.habits ?? []) };
    });
    setDone(`Voice card built from ${texts.length} of your own comments. They also seed your comment bank.`);
  }

  async function pick(apply: (d: VoiceDna) => VoiceDna) {
    const next = apply(dna);
    if (round + 1 < CAL_ROUNDS.length) {
      setDna(next);
      setRound(round + 1);
      return;
    }
    await setVoice({ dna: next });
    setDone('Voice card set from your picks. Paste a few real comments later to sharpen it.');
  }

  return (
    <section className="calibrate">
      <h3>Teach touch-base your voice (90 seconds)</h3>
      {done ? (
        <div className="note">{done}</div>
      ) : path === null ? (
        <div className="row">
          <button className="primary" onClick={() => setPath('a')}>Paste 3 things I wrote</button>
          <button onClick={() => setPath('b')}>I have nothing yet, let me pick</button>
        </div>
      ) : path === 'a' ? (
        <>
          <p className="muted">Paste real comments, replies or messages you wrote yourself. Not AI drafts.</p>
          {pasted.map((t, i) => (
            <textarea key={i} rows={2} value={t} placeholder={`Comment ${i + 1}`} onChange={(e) => setPasted(pasted.map((x, j) => (j === i ? e.target.value : x)))} />
          ))}
          <div className="row"><button className="primary" onClick={finishA}>Build my voice card</button><button className="ghost" onClick={() => setPath(null)}>Back</button></div>
        </>
      ) : (
        <>
          <p className="muted">Round {round + 1} of {CAL_ROUNDS.length}. Sample post: "{SAMPLE_POST.split('\n')[0]}"</p>
          <b>{CAL_ROUNDS[round].question}</b>
          {CAL_ROUNDS[round].options.map((o) => (
            <button key={o.label} className="option" onClick={() => pick(o.apply)}><b>{o.label}</b> {o.text}</button>
          ))}
        </>
      )}
    </section>
  );
}

// ---------- voice card ----------

function DnaCard({ v }: { v: VoiceSettings }) {
  const d = v.dna;
  const set = (patch: Partial<VoiceDna>) => setVoice((x) => ({ dna: { ...(x.dna ?? BLANK_DNA), ...patch } }));
  const recompute = () => setVoice((x) => ({ dna: computeDna(x.bank.map((b) => b.text), x.dna?.habits ?? []) }));
  return (
    <section>
      <div className="row between-static">
        <h3>Voice card</h3>
        {v.bank.length > 0 && <button className="ghost" onClick={recompute}>Re-measure from my comments</button>}
      </div>
      {!d ? (
        <p className="muted">No voice card yet. Run the calibration above, or add comments to your bank.</p>
      ) : (
        <>
          <p className="muted">Measured habits, sent with every draft. About 100 tokens.</p>
          <div className="grid3">
            <label>Typical words per comment<input className="num" type="number" min={8} value={d.targetWords} onChange={(e) => set({ targetWords: Math.max(8, +e.target.value) })} /></label>
            <label>Typical words per sentence<input className="num" type="number" min={3} value={d.sentenceWords} onChange={(e) => set({ sentenceWords: Math.max(3, +e.target.value) })} /></label>
            <label>Contractions
              <select value={d.contractions} onChange={(e) => set({ contractions: e.target.value as VoiceDna['contractions'] })}><option value="often">often</option><option value="rarely">rarely</option></select>
            </label>
            <label>Questions
              <select value={d.questions} onChange={(e) => set({ questions: e.target.value as VoiceDna['questions'] })}><option value="often">often</option><option value="rarely">rarely</option></select>
            </label>
          </div>
          <label>Openings<input defaultValue={d.openers} key={d.openers} onBlur={(e) => set({ openers: e.target.value.trim() })} /></label>
          <label>Habits, one per line
            <textarea rows={3} defaultValue={d.habits.join('\n')} key={d.habits.join('|')} onBlur={(e) => set({ habits: e.target.value.split('\n').map((x) => x.trim()).filter(Boolean) })} />
          </label>
        </>
      )}
    </section>
  );
}

// ---------- learning loop ----------

function Refine({ settings }: { settings: Settings }) {
  const v = settings.voice;
  const pending = pendingReview(v);
  const [busy, setBusy] = useState(false);
  const [sugs, setSugs] = useState<Suggestion[]>([]);
  const [err, setErr] = useState('');
  const edited = v.edits.filter((e) => e.changed >= PROMOTE_AT);

  async function run() {
    setErr('');
    const route = settings.routes.comment;
    const denied = await ensureRouteAccess(settings.providers, route);
    const usable = route.filter((id) => getKey(id) && !denied.includes(settings.providers.find((p) => p.id === id)?.label ?? ''));
    if (!usable.length) return setErr('Add a working API key first.');
    setBusy(true);
    try {
      const r = await routeCompletion('comment', buildRefineMessages(edited.slice(0, REVIEW_EVERY), v.dna), {
        providers: settings.providers, route: usable, getKey, log: (c) => db.calls.add(c),
      });
      const list = parseSuggestions(r.text);
      setSugs(list);
      await setVoice((x) => ({ editsReviewed: x.edits.filter((e) => e.changed >= PROMOTE_AT).length }));
      if (!list.length) setErr('No clear pattern yet. Keep editing drafts your way.');
    } catch (e: any) {
      setErr(e.message ?? String(e));
    } finally {
      setBusy(false);
    }
  }

  const accept = (s: Suggestion) => {
    setVoice((x) => ({ dna: { ...(x.dna ?? BLANK_DNA), habits: [...(x.dna?.habits ?? []), s.habit] } }));
    setSugs(sugs.filter((y) => y !== s));
  };

  return (
    <section>
      <h3>Learn from my edits</h3>
      <p className="muted">
        When you rewrite at least {Math.round(PROMOTE_AT * 100)}% of a draft before posting, your version joins your comment bank. Untouched AI drafts never do, so your voice stays yours.
        {' '}{edited.length} edited so far.
      </p>
      {pending >= REVIEW_EVERY ? (
        <button className="primary" disabled={busy} onClick={run}>{busy ? 'Reading your edits…' : `Refine my voice card (${pending} new edits)`}</button>
      ) : (
        <div className="meter"><div style={{ width: `${Math.max(0, Math.min(100, (pending / REVIEW_EVERY) * 100))}%` }} /><span>{Math.max(0, pending)}/{REVIEW_EVERY} edits to the next voice review</span></div>
      )}
      {err && <div className="error">{err}</div>}
      {sugs.map((s, i) => (
        <div key={i} className="card">
          <b>{s.habit}</b>
          <div className="muted">{s.why}</div>
          <div className="row"><button className="primary" onClick={() => accept(s)}>Accept</button><button className="ghost" onClick={() => setSugs(sugs.filter((y) => y !== s))}>Dismiss</button></div>
        </div>
      ))}
    </section>
  );
}

// ---------- comment bank ----------

const MOVES: Move[] = ['experience', 'question', 'tension', 'story'];

function Bank({ v }: { v: VoiceSettings }) {
  const [text, setText] = useState('');
  const [move, setMove] = useState<Move>('experience');
  const add = async () => {
    if (text.trim().split(/\s+/).length < 4) return;
    await setVoice((x) => ({ bank: addToBank(x.bank, newEntry(text, 'own', move)) }));
    setText('');
  };
  return (
    <section>
      <h3>Comment bank ({v.bank.length})</h3>
      <p className="muted">Your real comments. Each draft gets the 3 closest ones as examples, so prompts stay short. Aim for 8 to 20.</p>
      <textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste a comment you wrote yourself" />
      <div className="row">
        <select value={move} onChange={(e) => setMove(e.target.value as Move)}>{MOVES.map((m) => <option key={m} value={m}>{MOVE_LABEL[m]}</option>)}</select>
        <button onClick={add}>Add to bank</button>
      </div>
      <ul className="bank">
        {v.bank.map((b) => (
          <li key={b.id}>
            <div className="row between-static">
              <span className="tag">{MOVE_LABEL[b.move]}</span>
              <span className="muted">{b.source === 'own' ? 'written by you' : 'your edit'}</span>
              <button className="ghost danger" onClick={() => setVoice((x) => ({ bank: x.bank.filter((y) => y.id !== b.id) }))}>Remove</button>
            </div>
            <div className="quote">{b.text}</div>
          </li>
        ))}
      </ul>
    </section>
  );
}

// ---------- style rules and receipts ----------

function Style({ v }: { v: VoiceSettings }) {
  const receiptsText = v.receipts.map((r) => `${r.label} | ${r.text}`).join('\n');
  return (
    <section>
      <h3>Style rules and receipts</h3>
      <label>Receipts: pieces of your work, one per line as "label | short description"
        <textarea rows={3} defaultValue={receiptsText} onBlur={(e) => {
          const prev = new Map(v.receipts.map((r) => [r.label, r]));
          const receipts: Receipt[] = e.target.value.split('\n').map((line) => {
            const [label, ...rest] = line.split('|');
            const l = label.trim();
            return { id: prev.get(l)?.id ?? uid(), label: l, text: rest.join('|').trim() || l, lastUsed: prev.get(l)?.lastUsed };
          }).filter((r) => r.label);
          setVoice({ receipts });
        }} />
      </label>
      <label>Use a receipt in one comment out of every
        <input className="num" type="number" min={1} onWheel={(e) => e.currentTarget.blur()} value={v.receiptEvery} onChange={(e) => setVoice({ receiptEvery: Math.max(1, Number(e.target.value)) })} />
      </label>
      <label>Banned words and phrases (comma separated)
        <textarea rows={4} defaultValue={v.bannedWords.join(', ')} onBlur={(e) => setVoice({ bannedWords: e.target.value.split(',').map((x) => x.trim()).filter(Boolean) })} />
      </label>
      <label>Banned patterns (regular expressions, one per line)
        <textarea rows={4} defaultValue={v.bannedPatterns.join('\n')} onBlur={(e) => setVoice({ bannedPatterns: e.target.value.split('\n').map((x) => x.trim()).filter(Boolean) })} />
      </label>
    </section>
  );
}
