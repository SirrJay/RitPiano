import { suite } from './suite'

suite([
  ['pop', 1, { tonic: 7, mode: 'major' }, { repeats: 3 }],
  ['jazz', 1, { tonic: 0, mode: 'minor' }],
  ['classical', 0, { tonic: 8, mode: 'major' }],
])
