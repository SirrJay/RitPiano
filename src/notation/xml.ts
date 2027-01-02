// MusicXML in and out. Everything the app shows as sheet music goes through here.
import { CHORD_TYPES, mod12, pcName, signature, spelling, type Chord, type Key } from '../music/theory'
import type { RollNote, Score } from '../music/pieces'

// ───────────────────────── Writing ─────────────────────────
const D = 24 // divisions per beat: fine enough for 32nds and triplets
const STEP = 'CDEFGAB', BASE = [0, 2, 4, 5, 7, 9, 11]
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
function pitch(m: number, k: Key) {
  const n = pcName(m, spelling(k)), l = STEP.indexOf(n[0]), alter = [...n.slice(1)].reduce((a, c) => a + (c === '♯' ? 1 : c === '♭' ? -1 : c === '𝄪' ? 2 : c === '𝄫' ? -2 : 0), 0)
  return `<pitch><step>${n[0]}</step>${alter ? `<alter>${alter}</alter>` : ''}<octave>${Math.round((m - alter - BASE[l]) / 12) - 1}</octave></pitch>`
}
const VALUES: [number, string, number, boolean][] = [[96, 'whole', 0, false], [72, 'half', 1, false], [48, 'half', 0, false], [36, 'quarter', 1, false], [24, 'quarter', 0, false], [18, 'eighth', 1, false], [12, 'eighth', 0, false], [9, '16th', 1, false], [6, '16th', 0, false], [3, '32nd', 0, false]], TRIP: typeof VALUES = [[16, 'quarter', 0, true], [8, 'eighth', 0, true], [4, '16th', 0, true]]
/** Nearest position that standard or triplet notation can show. */
const snap = (x: number) => { const a = Math.round((x * D) / 6) * 6, b = Math.round((x * D) / 8) * 8, c = Math.round((x * D) / 3) * 3, v = x * D; const da = Math.abs(a - v), db = Math.abs(b - v); return da <= db + 0.3 && da < 1.6 ? a : db < 1.6 ? b : Math.abs(c - v) < 1.2 ? c : da <= db ? a : b }
function split(at: number, len: number): typeof VALUES {
  const out: typeof VALUES = []
  while (len > 0) {
    const off = at % D, trip = (off % 6 !== 0 && off % 4 === 0) || (len % 6 !== 0 && len % 4 === 0 && len < D), room = off ? D - off : Infinity
    const v = (trip ? TRIP.find(x => x[0] <= len && x[0] <= Math.max(room, 16)) : null) ?? VALUES.find(x => x[0] <= len && (x[0] <= room || (off === 12 && x[0] === 24))) ?? VALUES[VALUES.length - 1]
    out.push(v); at += v[0]; len -= v[0]
  }
  return out
}
const KIND: Record<string, string> = { maj: 'major', min: 'minor', dim: 'diminished', aug: 'augmented', '7': 'dominant', maj7: 'major-seventh', m7: 'minor-seventh', dim7: 'diminished-seventh', m7b5: 'half-diminished', '6': 'major-sixth', m6: 'minor-sixth', '9': 'dominant-ninth', maj9: 'major-ninth', m9: 'minor-ninth', '11': 'dominant-11th', m11: 'minor-11th', '13': 'dominant-13th', maj13: 'major-13th', m13: 'minor-13th', sus2: 'suspended-second', sus4: 'suspended-fourth', '5': 'power' }
const part = (tag: string, pc: number, k: Key) => { const n = pcName(pc, spelling(k)), a = [...n.slice(1)].reduce((s, c) => s + (c === '♯' ? 1 : c === '♭' ? -1 : 0), 0); return `<${tag}-step>${n[0]}</${tag}-step>${a ? `<${tag}-alter>${a}</${tag}-alter>` : ''}` }
export interface XmlOpts { key: Key; composer?: string; /** Fingers by note, for exercises. */ fingers?: Map<RollNote, number>; staves?: 'both' | 'treble' | 'bass' }
export function toXml(s: Score, o: XmlOpts): string {
  const M = s.meter * D, pick = Math.round((s.pickup ?? 0) * D), total = Math.max(1, Math.ceil((snap(Math.max(s.length, ...s.notes.map(n => n.t + n.d))) - pick) / M - 0.02)), starts = [...(pick ? [[0, pick]] : []), ...Array.from({ length: total }, (_, i) => [pick + i * M, M])]
  const staves = o.staves ?? 'both', hands = staves === 'both' ? (['R', 'L'] as const) : staves === 'treble' ? (['R'] as const) : (['L'] as const)
  interface Ev { a: number; e: number; n: RollNote[] }
  // Notes that start and end together share a stem; everything else finds a free voice.
  const voices = hands.map(h => {
    const ev: Ev[] = [], vs: Ev[][] = []
    for (const n of s.notes.filter(x => staves !== 'both' || x.hand === h).slice().sort((a, b) => a.t - b.t || b.m - a.m)) { const a = snap(n.t), e = Math.max(a + 3, snap(n.t + n.d)), x = ev.find(y => y.a === a && Math.abs(y.e - e) < 4); if (x) { if (!x.n.some(y => y.m === n.m)) x.n.push(n) } else ev.push({ a, e, n: [n] }) }
    for (const x of ev) { let v = vs.find(y => y[y.length - 1].e <= x.a); if (!v) { if (vs.length < 4) vs.push((v = [])); else { v = vs[3]; v[v.length - 1].e = Math.max(v[v.length - 1].a + 3, x.a) } } v.push(x) }
    // A little overlap is playing style, not a second voice.
    return vs
  })
  const dur = ([d, type, dots, tr]: (typeof VALUES)[0], body: string, v: number, st: number, chord: boolean, ties: string, notations: string) => `<note>${chord ? '<chord/>' : ''}${body}<duration>${d}</duration>${ties}<voice>${v}</voice><type>${type}</type>${'<dot/>'.repeat(dots)}${tr ? '<time-modification><actual-notes>3</actual-notes><normal-notes>2</normal-notes></time-modification>' : ''}${hands.length > 1 ? `<staff>${st}</staff>` : ''}${notations ? `<notations>${notations}</notations>` : ''}</note>`
  const bars = starts.map(([b0, len], bi) => {
    let x = ''
    if (bi === 0) x += `<attributes><divisions>${D}</divisions><key><fifths>${signature(o.key)}</fifths><mode>${o.key.mode}</mode></key><time><beats>${s.meter}</beats><beat-type>4</beat-type></time>${hands.length > 1 ? '<staves>2</staves>' : ''}${hands.map((h, i) => `<clef${hands.length > 1 ? ` number="${i + 1}"` : ''}><sign>${h === 'R' ? 'G' : 'F'}</sign><line>${h === 'R' ? 2 : 4}</line></clef>`).join('')}</attributes><direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>${s.bpm}</per-minute></metronome></direction-type><sound tempo="${s.bpm}"/></direction>`
    for (const c of s.chords) { const at = Math.round(c.t * D); if (at < b0 || at >= b0 + len) continue; const t = CHORD_TYPES.find(y => y.id === c.c.type); x += `<harmony><root>${part('root', c.c.root, o.key)}</root><kind text="${esc(t?.symbol ?? '')}">${KIND[c.c.type] ?? 'other'}</kind>${c.c.bass !== undefined && c.c.bass !== c.c.root ? `<bass>${part('bass', c.c.bass, o.key)}</bass>` : ''}${at > b0 ? `<offset>${at - b0}</offset>` : ''}</harmony>` }
    let first = true
    voices.forEach((vs, hi) => (vs.length ? vs : [[] as Ev[]]).forEach((ev, vi) => {
      const mine = ev.filter(e => e.a < b0 + len && e.e > b0), v = hi * 4 + vi + 1, st = hi + 1
      if (vi && !mine.length) return
      if (!first) x += `<backup><duration>${len}</duration></backup>`
      first = false
      let at = b0
      const gap = (to: number) => { if (to <= at) return; if (vi) x += `<forward><duration>${to - at}</duration><voice>${v}</voice>${hands.length > 1 ? `<staff>${st}</staff>` : ''}</forward>`; else if (at === b0 && to === b0 + len) x += `<note><rest measure="yes"/><duration>${len}</duration><voice>${v}</voice>${hands.length > 1 ? `<staff>${st}</staff>` : ''}</note>`; else for (const p of split(at - b0, to - at)) x += dur(p, '<rest/>', v, st, false, '', ''); at = to }
      let run = -1
      for (const e of mine) {
        const a = Math.max(b0, e.a), z = Math.min(b0 + len, e.e); gap(a)
        const ps = split(a - b0, z - a); let q = a
        ps.forEach((p, i) => {
          const back = i > 0 || e.a < b0, on = i < ps.length - 1 || e.e > b0 + len, ties = `${back ? '<tie type="stop"/>' : ''}${on ? '<tie type="start"/>' : ''}`, off = (q - b0) % D
          let tup = ''; if (p[3]) { if (run < 0) { run = Math.floor((q - b0) / D) * D; tup = '<tuplet type="start" bracket="no"/>' } if (off + p[0] >= D) { tup += '<tuplet type="stop"/>'; run = -1 } }
          e.n.forEach((n, k) => { const f = o.fingers?.get(n); x += dur(p, pitch(n.m, o.key), v, st, k > 0, ties, `${back ? '<tied type="stop"/>' : ''}${on ? '<tied type="start"/>' : ''}${k ? '' : tup}${f && !back ? `<technical><fingering>${f}</fingering></technical>` : ''}`) })
          q += p[0]
        })
        at = z
      }
      gap(b0 + len)
    }))
    return `<measure number="${pick ? bi : bi + 1}"${pick && !bi ? ' implicit="yes"' : ''}>${x}${bi === starts.length - 1 ? '<barline location="right"><bar-style>light-heavy</bar-style></barline>' : ''}</measure>`
  })
  return `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">\n<score-partwise version="4.0"><work><work-title>${esc(s.title)}</work-title></work><identification>${o.composer ? `<creator type="composer">${esc(o.composer)}</creator>` : ''}<encoding><software>RitPiano</software></encoding></identification><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1">${bars.join('\n')}</part></score-partwise>`
}

// ───────────────────────── Reading ─────────────────────────
export interface El { n: string; a: Record<string, string>; c: El[]; x: string }
const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: '\'' }
const plain = (s: string) => s.replace(/&(#x?[\da-f]+|\w+);/gi, (m, e: string) => (e[0] === '#' ? String.fromCodePoint(e[1] === 'x' ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENT[e] ?? m))
/** A small XML reader, enough for MusicXML. */
export function readXml(s: string): El {
  const root: El = { n: '', a: {}, c: [], x: '' }, st = [root], re = /<!--[\s\S]*?-->|<!\[CDATA\[([\s\S]*?)\]\]>|<\?[\s\S]*?\?>|<!DOCTYPE[^>[]*(?:\[[\s\S]*?\])?[^>]*>|<\/([\w:.-]+)\s*>|<([\w:.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g
  for (const m of s.matchAll(re)) {
    const top = st[st.length - 1]
    if (m[1] !== undefined) top.x += m[1]; else if (m[6] !== undefined) top.x += plain(m[6])
    else if (m[2]) { if (st.length > 1) st.pop() } else if (m[3]) { const e: El = { n: m[3], a: {}, c: [], x: '' }; for (const q of m[4].matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) e.a[q[1]] = plain(q[2] ?? q[3]); top.c.push(e); if (!m[5]) st.push(e) }
  }
  return root
}
const kid = (e: El | undefined, ...p: string[]) => p.reduce<El | undefined>((x, n) => x?.c.find(c => c.n === n), e), kids = (e: El | undefined, n: string) => e?.c.filter(c => c.n === n) ?? [], txt = (e: El | undefined, ...p: string[]) => kid(e, ...p)?.x.trim() ?? '', num = (e: El | undefined, p: string, d = 0) => { const v = parseFloat(txt(e, p)); return Number.isFinite(v) ? v : d }
const KINDS: Record<string, string> = { ...Object.fromEntries(Object.entries(KIND).map(([a, b]) => [b, a])), 'dominant-seventh': '7', none: 'maj' }
export interface Sheet { score: Score; key: Key }
export function fromXml(s: string, fallback = 'Sheet music'): Sheet {
  const root = readXml(s), doc = kid(root, 'score-partwise')
  if (!doc) throw new Error(kid(root, 'score-timewise') ? 'This file uses the older “timewise” layout. Save it again as partwise MusicXML.' : 'This isn’t a MusicXML file.')
  const parts = kids(doc, 'part'), notes: RollNote[] = [], chords: Score['chords'] = [], title = txt(doc, 'work', 'work-title') || txt(doc, 'movement-title') || fallback
  let bpm = 0, meter = 0, key: Key | null = null, pickup = 0, end = 0
  parts.forEach((p, pi) => {
    const ms = kids(p, 'measure'); let t = 0, div = 1, num4 = 4, two = false, sh = 0
    const clef: Record<number, string> = {}, open = new Map<string, RollNote>()
    // Repeats and first/second endings, unrolled.
    const order: number[] = []; let from = 0, pass = 1
    for (let i = 0, guard = 0; i < ms.length && guard < 4000; guard++) {
      const bl = kids(ms[i], 'barline'), fwd = bl.some(b => kid(b, 'repeat')?.a.direction === 'forward'), back = bl.find(b => kid(b, 'repeat')?.a.direction === 'backward'), ending = bl.map(b => kid(b, 'ending')).find(e => e?.a.type === 'start')
      if (fwd && from !== i) { from = i; pass = 1 }
      if (ending && !ending.a.number.split(/[, ]+/).map(Number).includes(pass)) { while (i < ms.length && !kids(ms[i], 'barline').some(b => /stop|discontinue/.test(kid(b, 'ending')?.a.type ?? ''))) i++; i++; continue }
      order.push(i)
      if (back && pass < (+(kid(back, 'repeat')?.a.times ?? 2) || 2)) { pass++; i = from } else { if (back) { from = i + 1; pass = 1 } i++ }
    }
    order.forEach((mi, oi) => {
      const m = ms[mi]; let at = t, last = t, far = t
      for (const e of m.c) {
        if (e.n === 'attributes') {
          div = num(e, 'divisions', div); if (kid(e, 'staves')) two = num(e, 'staves', 1) > 1
          const k = kid(e, 'key'); if (k && !key) { const f = num(k, 'fifths'), minor = txt(k, 'mode') === 'minor'; key = { tonic: mod12(f * 7 + (minor ? 9 : 0)), mode: minor ? 'minor' : 'major' } }
          const tm = kid(e, 'time'); if (tm) { num4 = (num(tm, 'beats', 4) * 4) / num(tm, 'beat-type', 4); meter ||= num4 }
          for (const c of kids(e, 'clef')) clef[+(c.a.number ?? 1)] = txt(c, 'sign'); if (kid(e, 'transpose')) sh = num(kid(e, 'transpose'), 'chromatic') + 12 * num(kid(e, 'transpose'), 'octave-change')
        } else if (e.n === 'backup') at -= num(e, 'duration') / div; else if (e.n === 'forward') { at += num(e, 'duration') / div; far = Math.max(far, at) }
        else if (e.n === 'sound' || e.n === 'direction') { const q = e.n === 'sound' ? e : kid(e, 'sound'), v = parseFloat(q?.a.tempo ?? ''); if (v && !bpm) bpm = v; const pm = parseFloat(txt(e, 'direction-type', 'metronome', 'per-minute')); if (pm && !bpm) bpm = pm }
        else if (e.n === 'harmony' && pi === 0) { const r = (g: string) => mod12(BASE[Math.max(0, STEP.indexOf(txt(e, g, g + '-step')))] + num(kid(e, g), g + '-alter')); chords.push({ t: at + num(e, 'offset') / div, c: { root: r('root'), type: KINDS[txt(e, 'kind')] ?? CHORD_TYPES.find(y => y.symbol === kid(e, 'kind')?.a.text)?.id ?? 'maj', ...(kid(e, 'bass') ? { bass: r('bass') } : {}) } as Chord }) }
        else if (e.n === 'note') {
          const d = num(e, 'duration') / div, grace = kid(e, 'grace'), chord = kid(e, 'chord'), a = chord ? last : at
          if (grace) continue
          if (!chord) { last = at; at += d; far = Math.max(far, at) }
          const q = kid(e, 'pitch'); if (!q) continue
          const mm = 12 * (num(q, 'octave') + 1) + BASE[STEP.indexOf(txt(q, 'step'))] + num(q, 'alter') + sh, staff = num(e, 'staff', 1), hand: 'L' | 'R' = two ? (staff > 1 ? 'L' : 'R') : parts.length > 1 ? (pi ? 'L' : 'R') : clef[1] === 'F' ? 'L' : 'R', id = `${mm}:${hand}`, ties = kids(e, 'tie').map(x => x.a.type), held = open.get(id)
          if (ties.includes('stop') && held) { held.d += d; if (!ties.includes('start')) open.delete(id); continue }
          const n: RollNote = { m: mm, t: a, d, hand, v: 0.62 }; if (mm >= 21 && mm <= 108) notes.push(n); if (ties.includes('start')) open.set(id, n)
        }
      }
      if (oi === 0 && far - t < num4 - 0.01 && order.length > 1) pickup = pi ? Math.max(pickup, far - t) : far - t
      t = oi === 0 || m.a.implicit === 'yes' ? Math.max(far, t) : Math.max(far, t + (far > t ? 0 : num4)); end = Math.max(end, t)
    })
  })
  if (!notes.length) throw new Error('This file has no notes in it.')
  return { score: { title, bpm: Math.round(bpm) || 90, meter: Math.max(1, Math.round(meter || 4)), notes: notes.sort((a, b) => a.t - b.t || a.m - b.m), length: end, chords: chords.sort((a, b) => a.t - b.t), ...(pickup ? { pickup } : {}) }, key: key ?? { tonic: 0, mode: 'major' } }
}
/** Open .musicxml, .xml, or the zipped .mxl that most notation programs save. */
export async function openXml(buf: ArrayBuffer, name: string): Promise<Sheet> {
  const b = new Uint8Array(buf), title = name.replace(/\.(mxl|musicxml|xml)$/i, '')
  if (b[0] !== 0x50 || b[1] !== 0x4b) { const enc = b[0] === 0xff && b[1] === 0xfe ? 'utf-16le' : b[0] === 0xfe && b[1] === 0xff ? 'utf-16be' : 'utf-8'; return fromXml(new TextDecoder(enc).decode(b), title) }
  const d = new DataView(buf); let e = b.length - 22
  while (e > 0 && d.getUint32(e, true) !== 0x06054b50) e--
  const files: [string, number, number, number][] = []
  for (let i = 0, o = d.getUint32(e + 16, true); i < d.getUint16(e + 10, true); i++) { const n = d.getUint16(o + 28, true); files.push([new TextDecoder().decode(b.subarray(o + 46, o + 46 + n)), d.getUint16(o + 10, true), d.getUint32(o + 20, true), d.getUint32(o + 42, true)]); o += 46 + n + d.getUint16(o + 30, true) + d.getUint16(o + 32, true) }
  const get = async ([, m, size, o]: (typeof files)[0]) => { const a = o + 30 + d.getUint16(o + 26, true) + d.getUint16(o + 28, true), raw = b.slice(a, a + size); return m ? await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text() : new TextDecoder().decode(raw) }
  const box = files.find(f => f[0] === 'META-INF/container.xml'), want = box && /full-path="([^"]+)"/.exec(await get(box))?.[1], f = files.find(x => x[0] === want) ?? files.find(x => /\.(musicxml|xml)$/i.test(x[0]) && !x[0].startsWith('META'))
  if (!f) throw new Error('There’s no score inside this file.')
  return fromXml(await get(f), title)
}
