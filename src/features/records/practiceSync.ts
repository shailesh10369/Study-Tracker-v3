import { readRounds, practiceKey, type Round } from '@/features/subjects/drill';
import { saveEntry, readEntries, type Entry } from './store';
import { LOCAL_ID } from '@/lib/localId';

const sources = { stars: 'formulas', math: 'math', recent: 'formulaRecent' };
function storageKey(id: string, field: string) {
  return field === 'formulas' || field === 'rounds' ? practiceKey(id, field) : 'bp.' + field + '.' + id;
}
export function stored(id: string, field: string, legacy = false) {
  try {
    return JSON.parse(localStorage.getItem(legacy ? 'bp.' + field + '.' + id : storageKey(id, field)) ?? 'null');
  } catch {
    return null;
  }
}
type Collection = { id: string; value: unknown };

export function legacyPractice(id: string) {
  const ids = [id, LOCAL_ID, 'local-practice'];
  const rounds = new Map<number, Round>(),
    stars = new Set<string>();
  for (const source of ids) {
    for (const row of readRounds(source, true)) rounds.set(row.at, row);
    const saved = stored(source, 'formulas', true);
    if (Array.isArray(saved)) for (const title of saved) if (typeof title === 'string') stars.add(title);
  }
  return { rounds: [...rounds.values()], stars: [...stars] };
}
export async function importPractice(id: string) {
  const data = legacyPractice(id),
    rows = await readEntries(id);
  const known = new Set(rows.filter((r) => r.kind === 'round').map((r) => r.key));
  for (const row of data.rounds) if (!known.has(String(row.at))) await putRound(id, row);
  const cloud = rows.find((r) => r.kind === 'stars')?.payload as Collection | undefined;
  const value = Array.from(new Set([...data.stars, ...(Array.isArray(cloud?.value) ? cloud.value : [])]));
  const payload = { id: 'main', value };
  await saveEntry(id, 'stars', 'main', payload);
  hydratePractice(id, await readEntries(id));
}
async function putRound(id: string, r: Round) {
  return saveEntry(id, 'round', String(r.at), { ...r, id: String(r.at) });
}

export function bridgePractice(id: string) {
  // Existing per-account history is not uploaded until explicitly imported.
  let lastRounds = new Set(readRounds(id).map((r) => r.at));
  const snapshot = () => Object.values(sources).map((key) => JSON.stringify(stored(id, key)));
  let before = snapshot();
  async function capture() {
    const next = snapshot();
    const rounds = readRounds(id);
    const writes = rounds.filter((r) => !lastRounds.has(r.at)).map((r) => putRound(id, r));
    lastRounds = new Set(rounds.map((r) => r.at));
    Object.entries(sources).forEach(([kind, key], i) => {
      if (before[i] === next[i]) return;
      const payload = { id: 'main', value: stored(id, key) };
      writes.push(saveEntry(id, kind as keyof typeof sources, 'main', payload));
    });
    before = next;
    await Promise.all(writes);
  }
  function refresh() {
    before = snapshot();
    lastRounds = new Set(readRounds(id).map((r) => r.at));
  }
  window.addEventListener('bp-study-change', capture);
  window.addEventListener('bp-study-restore', refresh);
  return () => {
    window.removeEventListener('bp-study-change', capture);
    window.removeEventListener('bp-study-restore', refresh);
  };
}
export function hydratePractice(id: string, entries: Entry[]) {
  const rounds = new Map<number, Round>(readRounds(id).map((r) => [r.at, r]));
  for (const row of entries) {
    if (!row.payload) continue;
    if (row.kind === 'round') {
      const round = row.payload as unknown as Round;
      if (round.at && Array.isArray(round.missed)) rounds.set(round.at, round);
    } else if (row.kind in sources) {
      const value = (row.payload as Collection).value;
      if (value != null)
        localStorage.setItem(storageKey(id, sources[row.kind as keyof typeof sources]), JSON.stringify(value));
    }
  }
  if (rounds.size)
    localStorage.setItem(
      practiceKey(id, 'rounds'),
      JSON.stringify([...rounds.values()].sort((a, b) => b.at - a.at).slice(0, 100)),
    );
  window.dispatchEvent(new Event('bp-study-restore'));
}
