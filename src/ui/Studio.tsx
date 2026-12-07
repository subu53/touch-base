import { useEffect, useMemo, useState } from 'react';
import { db, findOrCreatePerson, findOrCreatePost, uid } from '../core/db';
import { SAMPLE_AUTHOR, SAMPLE_DRAFTS, SAMPLE_POST } from '../core/calibrate';
import { draft, lintVariants, MOVE_LABEL, type Variant } from '../core/draft';
import { hasErrors, lint } from '../core/lint';
import { routeCompletion } from '../core/llm/router';
import { cadenceStatus, pickReceipt, threadStatus } from '../core/rules';
import type { Settings, Touch, VoiceSettings } from '../core/types';
import { recordEdit, warmthOf } from '../core/voice';
import { IS_EXT, copy, ensureRouteAccess, getFlag, getKey, setFlag, updateSettings, useLive } from './state';

type Mode = 'comment' | 'reply';

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');

export function Studio({ settings }: { settings: Settings }) {
  const [mode, setMode] = useState<Mode>('comment');
  const [author, setAuthor] = useState('');
  const [profileUrl, setProfileUrl] = useState('');
  const [postUrl, setPostUrl] = useState('');
  const [post, setPost] = useState('');
  const [myComment, setMyComment] = useState('');
  const [theirReply, setTheirReply] = useState('');
  const [variants, setVariants] = useState<Variant[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [usedReceiptId, setUsedReceiptId] = useState<string | undefined>();
  const [seed, setSeed] = useState('');
  const [usedSeed, setUsedSeed] = useState(false);
  const [sample, setSample] = useState(false);
  const [onboard, setOnboard] = useState(false);

  useEffect(() => { getFlag('onboarded').then((f) => setOnboard(!f)); }, []);
  const closeOnboard = () => { setOnboard(false); setFlag('onboarded'); };

  const people = useLive(() => db.people.toArray(), [], []);
  const posts = useLive(() => db.posts.toArray(), [], []);
  const touches = useLive(() => db.touches.toArray(), [], [] as Touch[]);

  // Text sent from the right-click menu in the extension.
  useEffect(() => {
    if (!IS_EXT) return;
    const take = async () => {
      const { incoming } = (await chrome.storage.session.get('incoming')) as { incoming?: { text?: string } };
      if (!incoming?.text) return;
      setPost(incoming.text);
      setVariants([]);
      setSample(false);
      setNote('Post text received from the page.');
      await chrome.storage.session.remove('incoming');
    };
    take();
    const onChange = (changes: Record<string, chrome.storage.StorageChange>) => {
      if (changes.incoming?.newValue) take();
    };
    chrome.storage.session.onChanged.addListener(onChange);
    return () => chrome.storage.session.onChanged.removeListener(onChange);
  }, []);

  const person = useMemo(
    () =>
      people.find((p) => profileUrl && p.profileUrl && norm(p.profileUrl) === norm(profileUrl)) ||
      people.find((p) => author && norm(p.name) === norm(author)),
    [people, author, profileUrl],
  );
  const existingPost = useMemo(() => {
    if (!person) return undefined;
    const head = norm(post).slice(0, 160);
    return posts.find((p) => p.personId === person.id && ((postUrl && p.url === postUrl) || (head && norm(p.text).slice(0, 160) === head)));
  }, [posts, person, post, postUrl]);

  const thread = threadStatus(existingPost?.id, touches, settings.rules);
  const cadence = person ? cadenceStatus(person.id, existingPost?.id, touches, posts, settings.rules) : null;
  const warmth = warmthOf(person, touches);

  // Prefill my comment when switching to reply mode on a known thread.
  useEffect(() => {
    if (mode !== 'reply' || myComment || !existingPost) return;
    const mine = touches.filter((t) => t.postId === existingPost.id && t.type === 'comment').sort((a, b) => b.at - a.at)[0];
    if (mine?.text) setMyComment(mine.text);
  }, [mode, existingPost, touches, myComment]);

  const blocked =
    mode === 'comment'
      ? (!thread.canComment && thread.reason) || (cadence && !cadence.allowed && cadence.reason) || ''
      : thread.comments > 0 && thread.replies >= settings.rules.maxRepliesPerThread
        ? thread.reason
        : '';

  async function run() {
    setError('');
    setNote('');
    if (!author.trim() || !post.trim()) return setError('Add the author name and the post text.');
    if (mode === 'reply' && !theirReply.trim()) return setError("Paste the author's reply to you.");
    const route = settings.routes[mode];
    if (!route.some((id) => getKey(id))) {
      return setError(`No API key saved for this route (${route.join(', ')}). Open Settings, paste your key, click Save, then Test. Or click "Try a sample" to see how it works first.`);
    }
    const denied = await ensureRouteAccess(settings.providers, route);
    const usable = route.filter((id) => getKey(id) && !denied.includes(settings.providers.find((p) => p.id === id)?.label ?? ''));
    if (!usable.length) return setError(`Chrome needs your OK to reach ${denied.join(', ')}. Click Draft again and choose Allow.`);
    setBusy(true);
    setVariants([]);
    setSample(false);
    try {
      const myComments = touches.filter((t) => t.type === 'comment');
      const receipt = mode === 'comment' ? pickReceipt(settings.voice.receipts, myComments, settings.voice.receiptEvery) : null;
      setUsedReceiptId(receipt?.id);
      const res = await draft(
        {
          mode,
          author,
          post,
          myComment,
          theirReply,
          receipt,
          repliesLeftAfterThis: settings.rules.maxRepliesPerThread - thread.replies - 1,
          seed,
          person,
          warmth,
        },
        settings.voice,
        async (messages) => (await routeCompletion(mode, messages, { providers: settings.providers, route: usable, getKey, log: (c) => db.calls.add(c) })).text,
      );
      setUsedSeed(!!seed.trim());
      const sorted = [...res.variants].sort((a, b) => Number(hasErrors(a.issues)) - Number(hasErrors(b.issues)));
      setVariants(sorted);
      if (res.retried) setNote('First drafts broke your rules, so the model got one retry. Flags show what is left.');
      if (receipt) setNote((n) => `${n} One draft slot carries the receipt "${receipt.label}".`.trim());
    } catch (e: any) {
      setError(e.message ?? String(e));
    } finally {
      setBusy(false);
    }
  }

  function trySample() {
    setMode('comment');
    setAuthor(SAMPLE_AUTHOR);
    setPost(SAMPLE_POST);
    setSeed('');
    setVariants(lintVariants(SAMPLE_DRAFTS, settings.voice));
    setSample(true);
    setError('');
    setNote('Sample drafts, made without an AI call. Edit one and watch the style checker react. Add a key in Settings for drafts on real posts.');
    closeOnboard();
  }

  async function logPosted(text: string, v: Variant) {
    if (sample) return setNote('This is a sample. Nothing to log.');
    await updateSettings((s) => ({ ...s, voice: recordEdit(s.voice, v.text, text, usedSeed, mode === 'comment' ? v.move : undefined) }));
    const p = await findOrCreatePerson(author, profileUrl || undefined);
    const ps = await findOrCreatePost(p.id, post, postUrl || undefined);
    const now = Date.now();
    if (mode === 'comment') {
      await db.touches.add({ id: uid(), personId: p.id, postId: ps.id, type: 'comment', text, receiptId: usedReceiptId, at: now });
      if (usedReceiptId) {
        await updateSettings((s) => ({
          ...s,
          voice: { ...s.voice, receipts: s.voice.receipts.map((r) => (r.id === usedReceiptId ? { ...r, lastUsed: now } : r)) },
        }));
      }
      setNote('Logged. Wait for the author to reply, then come back in Reply mode.');
    } else {
      if (myComment && !touches.some((t) => t.postId === ps.id && t.type === 'comment')) {
        await db.touches.add({ id: uid(), personId: p.id, postId: ps.id, type: 'comment', text: myComment, at: now - 2 });
      }
      await db.touches.add({ id: uid(), personId: p.id, postId: ps.id, type: 'author_reply', text: theirReply, at: now - 1 });
      await db.touches.add({ id: uid(), personId: p.id, postId: ps.id, type: 'reply', text, at: now });
      setTheirReply('');
      setNote(p.connected ? 'Reply logged.' : 'Reply logged. They replied to you, so send a connection request. It sits in Ledger until you tick it.');
    }
    setVariants([]);
  }

  async function logLike() {
    if (!author.trim() || !post.trim()) return setError('Add the author name and the post text first.');
    const p = await findOrCreatePerson(author, profileUrl || undefined);
    const ps = await findOrCreatePost(p.id, post, postUrl || undefined);
    await db.touches.add({ id: uid(), personId: p.id, postId: ps.id, type: 'like', at: Date.now() });
    setNote('Like logged.');
  }

  function clear() {
    setAuthor(''); setProfileUrl(''); setPostUrl(''); setPost(''); setMyComment(''); setTheirReply('');
    setSeed(''); setVariants([]); setError(''); setNote(''); setSample(false);
  }

  return (
    <div className="stack">
      {onboard && (
        <div className="onboard">
          <b>Welcome to touch-base</b>
          {IS_EXT ? (
            <ol>
              <li>Pin it: click the puzzle icon in Chrome's toolbar, then the pin next to touch-base.</li>
              <li>On LinkedIn, highlight a post's text, right-click, and pick "Draft a comment with touch-base".</li>
              <li>Pick a draft, edit it, post it yourself, then click "I posted this".</li>
            </ol>
          ) : (
            <ol>
              <li>Paste a post and the author's name below.</li>
              <li>Pick a draft, edit it, post it yourself, then click "I posted this".</li>
            </ol>
          )}
          <div className="row">
            <button className="primary" onClick={trySample}>Try a sample, no key needed</button>
            <button className="ghost" onClick={closeOnboard}>Got it</button>
          </div>
        </div>
      )}
      <div className="seg">
        <button className={mode === 'comment' ? 'on' : ''} onClick={() => setMode('comment')}>Comment</button>
        <button className={mode === 'reply' ? 'on' : ''} onClick={() => setMode('reply')}>Reply to author</button>
      </div>

      <label>Author name<input value={author} onChange={(e) => setAuthor(e.target.value)} list="people" /></label>
      <datalist id="people">{people.map((p) => <option key={p.id} value={p.name} />)}</datalist>
      <details>
        <summary>Links (optional)</summary>
        <label>Author profile URL<input value={profileUrl} onChange={(e) => setProfileUrl(e.target.value)} placeholder="https://www.linkedin.com/in/..." /></label>
        <label>Post URL<input value={postUrl} onChange={(e) => setPostUrl(e.target.value)} placeholder="https://www.linkedin.com/posts/..." /></label>
      </details>
      <label>Post text<textarea rows={6} value={post} onChange={(e) => setPost(e.target.value)} placeholder={IS_EXT ? 'Highlight the post on LinkedIn, right-click, pick "Draft a comment". Or paste here.' : 'Paste the post text here.'} /></label>

      <label>Your take (optional)
        <textarea rows={2} value={seed} onChange={(e) => setSeed(e.target.value)}
          placeholder="Your messy one-line take: an experience, a question, a pushback. touch-base polishes your idea instead of inventing one." />
      </label>

      {mode === 'reply' && (
        <>
          <label>My comment<textarea rows={3} value={myComment} onChange={(e) => setMyComment(e.target.value)} /></label>
          <label>Their reply to me<textarea rows={3} value={theirReply} onChange={(e) => setTheirReply(e.target.value)} /></label>
        </>
      )}

      {person && (
        <div className="status">
          <b>{person.name}</b> · {person.tier}{person.connected ? ' · connected' : ''} · <span className={`warmth ${warmth.stage}`}>{warmth.stage === 'first' ? 'first contact' : warmth.stage}</span>
          {cadence && <> · {cadence.touchesThisMonth}/{settings.rules.maxTouchesPerMonth} touches in 30 days</>}
          {existingPost && <> · this thread: {thread.comments} comment, {thread.replies} replies</>}
        </div>
      )}
      {blocked && <div className="warn">{blocked}</div>}

      <div className="row">
        <button className="primary" disabled={busy} onClick={run}>{busy ? 'Drafting…' : blocked ? 'Draft anyway' : 'Draft 3 options'}</button>
        {mode === 'comment' && <button onClick={logLike}>Log a like</button>}
        {!onboard && <button className="ghost" onClick={trySample}>Try a sample</button>}
        <button className="ghost" onClick={clear}>Clear</button>
      </div>

      {error && <pre className="error">{error}</pre>}
      {note && <div className="note">{note}</div>}

      {variants.map((v, i) => (
        <VariantCard key={`${sample}-${i}-${v.text.slice(0, 12)}`} v={v} label={mode === 'comment' ? MOVE_LABEL[v.move] : ''} sample={sample} voice={settings.voice} onPosted={logPosted} />
      ))}
    </div>
  );
}

function VariantCard({ v, label, sample, voice, onPosted }: {
  v: Variant;
  label: string;
  sample: boolean;
  voice: VoiceSettings;
  onPosted: (text: string, v: Variant) => void;
}) {
  const [text, setText] = useState(v.text);
  const issues = useMemo(() => lint(text, voice), [text, voice]);
  const [copied, setCopied] = useState(false);
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return (
    <div className={`card ${hasErrors(issues) ? 'bad' : 'good'}`}>
      {label && <div className="move">{label}</div>}
      {v.angle && <div className="angle">{v.angle}</div>}
      <textarea rows={5} value={text} onChange={(e) => setText(e.target.value)} />
      <div className="meta">{words} words</div>
      {issues.length > 0 && (
        <ul className="issues">
          {issues.map((i, k) => <li key={k} className={i.severity}>{i.message}</li>)}
        </ul>
      )}
      <div className="row">
        <button onClick={async () => { await copy(text); setCopied(true); }}>{copied ? 'Copied' : 'Copy'}</button>
        <button className="primary" disabled={sample} onClick={() => onPosted(text, v)}>I posted this</button>
      </div>
      <div className="gut">Before you copy: does this say something only you would say?</div>
    </div>
  );
}
