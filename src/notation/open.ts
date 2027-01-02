import { pending } from '../services/songs'
import { go } from '../state'
import type { Score } from '../music/pieces'
import type { Key } from '../music/theory'
import { toXml } from './xml'

/** Open generated music in the practice player, with looping, hands apart and a score. */
export function openScore(s: Score, key: Key) {
  const id = 'made-' + crypto.randomUUID().slice(0, 8)
  pending.set(id, { id, source: 'file', title: s.title, artist: '', blob: new File([toXml(s, { key })], 'made.musicxml'), added: Date.now() }); go('piece/' + id)
}
