import { suite } from './suite'

suite([
  ['worship', 0, { tonic: 4, mode: 'major' }, { pad: true }],
  ['ballad', 0, { tonic: 3, mode: 'major' }, { detune: 0.3 }],
  ['house', 0, { tonic: 6, mode: 'minor' }],
])
