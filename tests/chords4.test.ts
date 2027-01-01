import { suite } from './suite'

suite([
  ['rock', 1, { tonic: 9, mode: 'minor' }],
  ['blues', 0, { tonic: 5, mode: 'major' }, { repeats: 1 }],
  ['country', 1, { tonic: 11, mode: 'major' }],
])
