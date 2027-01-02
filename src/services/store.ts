// A small keyed store for everything that isn't a song or a studio project: SoundFonts, performances, beats, sheets.
type Shelf = 'fonts' | 'takes' | 'beats' | 'sheets' | 'hits'
const SHELVES: Shelf[] = ['fonts', 'takes', 'beats', 'sheets', 'hits']
let dbp: Promise<IDBDatabase> | null = null
const db = () => (dbp ??= new Promise((ok, no) => {
  const r = indexedDB.open('ritmore', 1)
  r.onupgradeneeded = () => SHELVES.forEach(s => r.result.objectStoreNames.contains(s) || r.result.createObjectStore(s, { keyPath: 'id' }))
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error)
}))
async function tx<T>(s: Shelf, mode: IDBTransactionMode, f: (o: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await db()
  return new Promise((ok, no) => { const r = f(d.transaction(s, mode).objectStore(s)); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error) })
}
export const shelf = <T extends { id: string }>(s: Shelf) => ({
  all: () => tx<T[]>(s, 'readonly', o => o.getAll()), get: (id: string) => tx<T | undefined>(s, 'readonly', o => o.get(id)),
  put: (x: T) => tx(s, 'readwrite', o => o.put(x)), del: (id: string) => tx(s, 'readwrite', o => o.delete(id)),
})
/** State that is remembered in local storage. */
export function remember<T>(k: string, d: T): T { try { return { ...d, ...JSON.parse(localStorage.getItem(k) ?? '{}') } } catch { return d } }
export const keepIn = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* full or blocked */ } }
