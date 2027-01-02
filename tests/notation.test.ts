import { describe, expect, it } from 'vitest'
import { PIECES, arrange } from '../src/music/pieces'
import { fromXml, toXml, readXml } from '../src/notation/xml'

describe('MusicXML', () => {
  it('survives a round trip for every piece in several keys', () => {
    for (const p of PIECES) for (const t of [0, 1, 6, 10]) {
      const s = arrange(p, t), key = { tonic: t, mode: p.key.mode }, back = fromXml(toXml(s, { key })), tol = 0.13, a = new Map<string, number>()
      for (const n of back.score.notes) a.set(`${n.m}:${n.hand}:${Math.round(n.t * 6)}`, n.d)
      let miss = 0; for (const n of s.notes) { const near = [0, 1, -1].some(k => a.has(`${n.m}:${n.hand}:${Math.round(n.t * 6) + k}`)); if (!near) miss++ }
      expect(miss / s.notes.length, p.id + t).toBeLessThan(0.02); expect(back.key, p.id + t).toEqual(key); expect(Math.abs(back.score.length - s.length)).toBeLessThan(p.meter + tol); expect(back.score.pickup ?? 0).toBeCloseTo(s.pickup ?? 0); expect(back.score.bpm).toBe(p.bpm)
    }
  })
  it('writes bars that add up', () => {
    for (const p of PIECES) { const s = arrange(p, 2), ms = readXml(toXml(s, { key: { tonic: 2, mode: p.key.mode } })).c[0].c.find(e => e.n === 'part')!.c
      ms.forEach((m, i) => { let at = 0; for (const e of m.c) { const d = +(e.c.find(c => c.n === 'duration')?.x ?? 0); if (e.n === 'backup') { expect(at).toBe(d); at = 0 } else if ((e.n === 'note' && !e.c.some(c => c.n === 'chord')) || e.n === 'forward') at += d } expect(at, `${p.id} bar ${i}`).toBe(i === 0 && s.pickup ? s.pickup * 24 : s.meter * 24) }) }
  })
  it('unrolls repeats with endings, joins ties and reads hands', () => {
    const n = (s: string, d = 4, x = '') => `<note>${x.includes('chord') ? '<chord/>' : ''}<pitch><step>${s}</step><octave>4</octave></pitch><duration>${d}</duration>${x.includes('start') ? '<tie type="start"/>' : ''}${x.includes('stop') ? '<tie type="stop"/>' : ''}</note>`
    const r = fromXml(`<score-partwise><part id="a"><measure><attributes><divisions>1</divisions><key><fifths>-1</fifths><mode>minor</mode></key><time><beats>4</beats><beat-type>4</beat-type></time></attributes>${n('C')}</measure><measure><barline><ending number="1" type="start"/></barline>${n('D')}<barline><ending number="1" type="stop"/><repeat direction="backward"/></barline></measure><measure><barline><ending number="2" type="start"/></barline>${n('E', 4, 'start')}<barline><ending number="2" type="stop"/></barline></measure><measure>${n('E', 4, 'stop')}${n('G', 4, 'chord')}</measure></part></score-partwise>`)
    expect(r.score.notes.map(x => [x.m, x.t, x.d])).toEqual([[60, 0, 4], [62, 4, 4], [60, 8, 4], [64, 12, 8], [67, 16, 4]]); expect(r.key).toEqual({ tonic: 2, mode: 'minor' })
  })
})
