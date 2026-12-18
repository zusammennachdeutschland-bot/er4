// Autobus (لعبة الأتوبيس) room state machine — pure, no I/O.
// Shared by the local Node server and the Cloudflare Worker adapter.

export const DEFAULT_CATEGORIES = ['اسم', 'حيوان', 'نبات', 'بلاد', 'أكلة', 'مهنة'];

// Arabic letters, leaving out the awkward openers (ء ذ ظ ض) on purpose.
const LETTERS = 'ابتثجحخدرزسشصطعفقكلمنهوي'.split('');

export const POINTS_UNIQUE = 20;
export const POINTS_DUP = 10;
export const DEFAULT_SECONDS = 90;
export const MAX_PLAYERS = 10;

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function makeCode(rng = Math.random) {
  let out = '';
  for (let i = 0; i < 4; i++) out += CODE_ALPHABET[Math.floor(rng() * CODE_ALPHABET.length)];
  return out;
}

export function makeId(rng = Math.random) {
  return Math.floor(rng() * 1e9).toString(36) + Math.floor(rng() * 1e9).toString(36);
}

// Strip diacritics/tatweel and fold hamza and ta-marbuta forms so that
// "أحمد" matches ا and "أسرة" matches ا too.
export function normalizeAr(s) {
  return String(s || '')
    .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/[^\u0621-\u064A0-9A-Za-z]/g, '')
    .trim();
}

export function startsWithLetter(answer, letter) {
  const f = normalizeAr(answer);
  const l = normalizeAr(letter);
  return f.length > 0 && !!l && f[0] === l;
}

export function pickLetter(used = [], rng = Math.random) {
  const left = LETTERS.filter((l) => !used.includes(l));
  const pool = left.length ? left : LETTERS;
  return pool[Math.floor(rng() * pool.length)];
}

export function createRoom({ code, name, now = Date.now(), rng = Math.random }) {
  const host = { id: makeId(rng), name: String(name || '').trim() || 'لاعب ١', answers: {}, connected: true };
  return {
    code,
    createdAt: now,
    players: [host],
    phase: 'lobby',
    round: 0,
    letter: null,
    seconds: DEFAULT_SECONDS,
    roundEndsAt: null,
    usedLetters: [],
    categories: [...DEFAULT_CATEGORIES],
    scores: { [host.id]: 0 },
    wrong: {},
    lastResult: null,
  };
}

export function findPlayer(room, id) {
  return room.players.find((p) => p.id === id);
}

export function joinRoom(room, { name, rng = Math.random }) {
  if (room.players.length >= MAX_PLAYERS) return { error: 'الغرفة كاملة (١٠ لاعبين).' };
  const player = { id: makeId(rng), name: String(name || '').trim() || ('لاعب ' + (room.players.length + 1)), answers: {}, connected: true };
  room.players.push(player);
  room.scores[player.id] = room.scores[player.id] || 0;
  return { player };
}

export function setSeconds(room, seconds) {
  const s = Number(seconds);
  if (!Number.isFinite(s)) return;
  room.seconds = Math.min(180, Math.max(30, Math.round(s)));
}

export function setCategories(room, cats) {
  if (!Array.isArray(cats)) return { error: 'فئات غير صالحة.' };
  const clean = cats
    .map((c) => String(c || '').trim().slice(0, 14))
    .filter(Boolean)
    .slice(0, 6);
  if (clean.length < 2) return { error: 'لازم فئتين على الأقل.' };
  room.categories = clean;
  return { ok: true };
}

export function startRound(room, { now = Date.now(), rng = Math.random } = {}) {
  if (room.players.length < 2) return { error: 'مستني اللاعب التاني.' };
  room.round += 1;
  room.letter = pickLetter(room.usedLetters, rng);
  room.usedLetters.push(room.letter);
  room.phase = 'playing';
  room.roundEndsAt = now + room.seconds * 1000;
  room.lastResult = null;
  room.wrong = {};
  for (const p of room.players) p.answers = {};
  return { ok: true };
}

export function submitAnswers(room, playerId, answers) {
  const p = findPlayer(room, playerId);
  if (!p || room.phase !== 'playing') return { error: 'مفيش جولة شغالة.' };
  const clean = {};
  for (const c of room.categories) {
    const v = String((answers && answers[c]) || '').trim().slice(0, 40);
    if (v) clean[c] = v;
  }
  p.answers = clean;
  return { ok: true };
}

export function computeScores(room) {
  const rows = {};
  const totals = {};
  for (const p of room.players) {
    rows[p.id] = {};
    totals[p.id] = 0;
  }

  const mark = (p, cat, raw, ok, dup) => {
    let points = 0;
    let status = 'فاضي';
    if (raw && !ok) status = 'حرف غلط';
    else if (raw && ok) {
      points = dup ? POINTS_DUP : POINTS_UNIQUE;
      status = dup ? 'متكرر' : 'صح';
    }
    if (raw && room.wrong[p.id] && room.wrong[p.id][cat]) {
      points = 0;
      status = 'اتشال';
    }
    rows[p.id][cat] = { answer: raw, points, status };
    totals[p.id] += points;
  };

  for (const cat of room.categories) {
    // إجابة «صح» بتتكرر لو نفس الكلمة (بعد التطبيع) عند أي عدد من اللاعبين
    const entries = room.players.map((p) => {
      const raw = p.answers[cat] || '';
      const ok = startsWithLetter(raw, room.letter);
      return { p, raw, ok, norm: ok ? normalizeAr(raw) : '' };
    });
    const counts = new Map();
    for (const e of entries) if (e.norm) counts.set(e.norm, (counts.get(e.norm) || 0) + 1);
    for (const e of entries) {
      const dup = !!e.norm && (counts.get(e.norm) || 0) > 1;
      mark(e.p, cat, e.raw, e.ok, dup);
    }
  }

  return { rows, totals };
}

export function reveal(room, { now = Date.now() } = {}) {
  if (room.phase !== 'playing') return { error: 'مفيش جولة شغالة.' };
  room.phase = 'reveal';
  const { rows, totals } = computeScores(room);
  room.lastResult = { rows, totals, letter: room.letter, round: room.round, at: now };
  for (const id of Object.keys(totals)) room.scores[id] = (room.scores[id] || 0) + totals[id];
  return { ok: true };
}

export function toggleWrong(room, targetId, category) {
  if (room.phase !== 'reveal') return { error: 'لسه مش وقت المراجعة.' };
  if (!room.categories.includes(category)) return { error: 'فئة غير معروفة.' };
  room.wrong[targetId] = room.wrong[targetId] || {};
  if (room.wrong[targetId][category]) delete room.wrong[targetId][category];
  else room.wrong[targetId][category] = true;

  const old = room.lastResult ? room.lastResult.totals : null;
  const { rows, totals } = computeScores(room);
  room.lastResult = { ...room.lastResult, rows, totals };
  for (const id of Object.keys(totals)) {
    if (old && typeof old[id] === 'number') room.scores[id] = (room.scores[id] || 0) - old[id] + totals[id];
  }
  return { ok: true };
}

export function resetGame(room) {
  for (const p of room.players) {
    room.scores[p.id] = 0;
    p.answers = {};
  }
  room.round = 0;
  room.usedLetters = [];
  room.phase = 'lobby';
  room.letter = null;
  room.roundEndsAt = null;
  room.lastResult = null;
  room.wrong = {};
}

export function viewFor(room, playerId, now = Date.now()) {
  const me = findPlayer(room, playerId);
  const players = room.players.map((p) => ({
    id: p.id,
    name: p.name,
    connected: p.connected !== false,
    submitted: room.phase === 'playing' ? Object.keys(p.answers).length > 0 : undefined,
    score: room.scores[p.id] || 0,
    answers: room.phase === 'playing' && p.id !== playerId ? undefined : p.answers,
  }));
  return {
    code: room.code,
    phase: room.phase,
    round: room.round,
    letter: room.letter,
    seconds: room.seconds,
    roundEndsAt: room.roundEndsAt,
    serverNow: now,
    categories: room.categories,
    players,
    you: me ? me.id : null,
    result: room.phase === 'reveal' ? room.lastResult : null,
    canStart: room.players.length >= 2,
  };
}
