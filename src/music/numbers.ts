// Chord numbers as musicians say them: "2 5 1", "b7", "3m7", "5/7". Works in any key.
import { CHORD_TYPES, mod12, type Chord, type Key } from './theory'

const MAJ: [number, string, string, string][] = [[0, 'maj', 'maj7', 'maj9'], [2, 'min', 'm7', 'm9'], [4, 'min', 'm7', 'm7'], [5, 'maj', 'maj7', 'maj9'], [7, 'maj', '7', '13'], [9, 'min', 'm7', 'm9'], [11, 'dim', 'm7b5', 'm7b5']]
const MIN: typeof MAJ = [[0, 'min', 'm7', 'm9'], [2, 'dim', 'm7b5', 'm7b5'], [3, 'maj', 'maj7', 'maj9'], [5, 'min', 'm7', 'm9'], [7, 'maj', '7', '7b9'], [8, 'maj', 'maj7', 'maj9'], [10, 'maj', '7', '9']]
export type Rich = 0 | 1 | 2
/** Returns null when something can't be read. */
export function parseNumbers(text: string, k: Key, rich: Rich = 0): Chord[] | null {
  const words = text.trim().split(/[\s,–—]+|(?<=\d)-(?=[b#♭♯]?\d)/).filter(Boolean), T = k.mode === 'major' ? MAJ : MIN
  const out = words.map((w): Chord | null => {
    const m = /^([b#♭♯]?)([1-7])(.*?)(?:\/([b#♭♯]?)([1-7]))?$/.exec(w)
    if (!m) return null
    const acc = (a?: string) => (a === 'b' || a === '♭' ? -1 : a === '#' || a === '♯' ? 1 : 0), d = T[+m[2] - 1], q = m[3].replace(/^\((.*)\)$/, '$1').replace(/^-/, 'm')
    // Flats count from the major scale, as players mean them, even in minor keys.
    const root = acc(m[1]) ? MAJ[+m[2] - 1][0] + acc(m[1]) : d[0], t = q ? (q === 'm' ? 'min' : q === 'M' ? 'maj' : CHORD_TYPES.find(x => x.symbol === q || x.id === q || x.symbol.replace('♭', 'b').replace('♯', '#') === q)?.id) : acc(m[1]) ? ['maj', 'maj7', '9'][rich] : ([d[1], d[2], d[3]] as const)[rich]
    return t ? { root: mod12(k.tonic + root), type: t, bass: m[5] ? mod12(k.tonic + T[+m[5] - 1][0] + acc(m[4])) : undefined } : null
  })
  return out.length && out.every(Boolean) ? (out as Chord[]) : null
}
export const NUMBER_PRESETS: [name: string, text: string, about: string][] = [
  ['1 4 5 1', '1 4 5 1', 'The foundation: hymns, highlife, country and early rock.'], ['1 5 6 4', '1 5 6 4', 'The modern pop and worship loop.'], ['2 5 1', '2 5 1 1', 'The engine of jazz and gospel.'], ['6 2 5 1', '6 2 5 1', 'A longer road home.'], ['1 6 4 5', '1 6 4 5', 'Doo-wop, ballads and praise choruses.'],
  ['4 5 3 6', '4 5 3m7 6', 'Worship and R&B, always moving.'], ['3 6 2 5 1', '3m7 67 2 5 1', 'A full circle of fifths.'], ['7 3 6', '7 37 6 6', 'The gospel move to the minor.'], ['6 4 1 5', '6 4 1 5', 'The same four chords, from the darker side.'], ['1 4 1 5', '1 4 1 5', 'Highlife and praise medleys.'], ['1 1/3 4 5', '1 1/3 4 5', 'A bass that climbs.'], ['1 5/7 6 4', '1 5/7 6 4', 'A bass that falls.'], ['4 4m 1', '4 4m6 1 1', 'The tender minor four.'], ['1 b7 4 1', '1 b7 4 1', 'Rock and gospel shout.'], ['Twelve-bar blues', '17 17 17 17 47 47 17 17 57 47 17 57', 'One chord a bar.'],
]
