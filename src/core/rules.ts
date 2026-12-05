// Engagement rules. Pure functions over the touch ledger, unit-tested.
import type { Person, Post, Receipt, RuleSettings, Touch } from './types';

const DAY = 86_400_000;
const MONTH = 30 * DAY;

const OUTBOUND: Touch['type'][] = ['like', 'comment', 'reply', 'question', 'request', 'dm'];
const ON_POST: Touch['type'][] = ['like', 'comment', 'reply', 'question'];

export interface ThreadStatus {
  comments: number;
  replies: number;
  authorReplies: number;
  canComment: boolean;
  canReply: boolean;
  reason: string;
}

export function threadStatus(postId: string | undefined, touches: Touch[], rules: RuleSettings): ThreadStatus {
  const onPost = postId ? touches.filter((t) => t.postId === postId) : [];
  const comments = onPost.filter((t) => t.type === 'comment').length;
  const replies = onPost.filter((t) => t.type === 'reply').length;
  const authorReplies = onPost.filter((t) => t.type === 'author_reply').length;
  const canComment = comments < rules.maxCommentsPerThread;
  // A reply only follows an author reply, and each of mine needs a fresh one from them.
  const canReply = comments > 0 && replies < rules.maxRepliesPerThread && authorReplies > replies;

  let reason = '';
  if (!canComment && !canReply) {
    if (replies >= rules.maxRepliesPerThread) reason = `Thread closed: ${replies} replies sent. Send a connection request and let them come to your inbox.`;
    else if (comments > 0 && authorReplies <= replies) reason = 'You already commented. Wait for the author to reply.';
    else reason = 'Comment limit reached on this post.';
  }
  return { comments, replies, authorReplies, canComment, canReply, reason };
}

export interface CadenceStatus {
  touchesThisMonth: number;
  remaining: number;
  newPostSinceLastTouch: boolean;
  allowed: boolean;
  reason: string;
}

export function cadenceStatus(
  personId: string,
  postId: string | undefined,
  touches: Touch[],
  posts: Post[],
  rules: RuleSettings,
  now = Date.now(),
): CadenceStatus {
  const mine = touches.filter((t) => t.personId === personId && OUTBOUND.includes(t.type));
  // Replies inside one thread belong to one touch. Count distinct posts touched, plus requests and DMs.
  const recent = mine.filter((t) => now - t.at < MONTH);
  const keys = new Set(recent.map((t) => (t.postId && ON_POST.includes(t.type) ? `p:${t.postId}` : `t:${t.id}`)));
  const touchesThisMonth = keys.size;

  const touchedPostIds = new Set(mine.filter((t) => t.postId).map((t) => t.postId));
  const lastTouchedPostAt = Math.max(
    0,
    ...posts.filter((p) => touchedPostIds.has(p.id)).map((p) => p.capturedAt),
  );
  const current = posts.find((p) => p.id === postId);
  const sameThread = !!postId && touchedPostIds.has(postId);
  const newPostSinceLastTouch = sameThread || !current || current.capturedAt >= lastTouchedPostAt;

  const remaining = Math.max(0, rules.maxTouchesPerMonth - touchesThisMonth);
  let allowed = (remaining > 0 || sameThread) && newPostSinceLastTouch;
  let reason = '';
  if (!newPostSinceLastTouch) reason = 'This post is older than one you already touched. Use their latest post, or skip them.';
  else if (remaining === 0 && !sameThread) {
    allowed = false;
    reason = `${touchesThisMonth} touches in 30 days. Cadence cap reached for this person.`;
  }
  return { touchesThisMonth, remaining, newPostSinceLastTouch, allowed, reason };
}

export function connectionRequestDue(person: Person, touches: Touch[]): boolean {
  if (person.connected) return false;
  const theirs = touches.filter((t) => t.personId === person.id);
  const replied = theirs.some((t) => t.type === 'author_reply');
  const requested = theirs.some((t) => t.type === 'request');
  return replied && !requested;
}

/** Most comments carry no receipt. One in every N does, rotating the least recently used. */
export function pickReceipt(receipts: Receipt[], myComments: Touch[], every: number): Receipt | null {
  if (!receipts.length || every <= 0) return null;
  const sorted = [...myComments].sort((a, b) => b.at - a.at);
  const lastWith = sorted.findIndex((t) => !!t.receiptId);
  const gap = lastWith === -1 ? sorted.length : lastWith;
  if (gap < every - 1) return null;
  return [...receipts].sort((a, b) => (a.lastUsed ?? 0) - (b.lastUsed ?? 0))[0];
}

export interface DueItem {
  person: Person;
  kind: 'request' | 'touch';
  note: string;
}

export function dueToday(people: Person[], touches: Touch[], rules: RuleSettings, now = Date.now()): DueItem[] {
  const out: DueItem[] = [];
  for (const p of people) {
    if (connectionRequestDue(p, touches)) {
      out.push({ person: p, kind: 'request', note: 'They replied to you. Send a connection request.' });
      continue;
    }
    const mine = touches.filter((t) => t.personId === p.id && OUTBOUND.includes(t.type));
    const last = Math.max(0, ...mine.map((t) => t.at));
    const recent = mine.filter((t) => now - t.at < MONTH);
    const distinct = new Set(recent.map((t) => t.postId ?? t.id)).size;
    if (distinct < rules.maxTouchesPerMonth && now - last > 7 * DAY) {
      out.push({
        person: p,
        kind: 'touch',
        note: last ? `Last touch ${Math.floor((now - last) / DAY)} days ago. Check for a new post.` : 'No touches yet. Find their latest post.',
      });
    }
  }
  const rank = { buyer: 0, aspirational: 1, peer: 2, other: 3 } as const;
  return out.sort((a, b) => (a.kind === b.kind ? rank[a.person.tier] - rank[b.person.tier] : a.kind === 'request' ? -1 : 1));
}
