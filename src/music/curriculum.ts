// The learning path. Every lesson is written against a context, so it teaches in whichever key is selected.
import { SCALE_BY_ID, chordName, pcName, scaleFingering, signature, spelling, voice, voiceLead, type Chord, type Key, type Voicing } from './theory'

export class Ctx {
  base: number
  constructor(public k: Key) { this.base = k.tonic > 6 ? 48 + k.tonic : 60 + k.tonic }
  get flats() { return spelling(this.k) }
  get name() { return pcName(this.k.tonic, this.flats) }
  /** Scale degree → MIDI (1 = tonic, 8 = octave, negatives go below). */
  d(n: number, scale: string = this.k.mode) { const s = SCALE_BY_ID[scale].intervals, i = n - 1; return this.base + s[((i % s.length) + s.length) % s.length] + 12 * Math.floor(i / s.length) }
  ds(...n: number[]) { return n.map(x => [this.d(x)]) }
  n(semi: number) { return pcName(this.k.tonic + semi, this.flats) }
  deg(i: number) { return pcName(this.d(i), this.flats) }
  c(semi: number, type = 'maj', bass?: number): Chord { return { root: (this.k.tonic + semi) % 12, type, bass: bass === undefined ? undefined : (this.k.tonic + bass) % 12 } }
  cn(semi: number, type = 'maj', bass?: number) { return chordName(this.c(semi, type, bass), this.flats) }
  v(semi: number, type = 'maj', vo: Voicing = 'close') { return voice(this.c(semi, type), vo, 60) }
  /** Smoothly connected voicings for a progression. */
  lead(...cs: [number, string][]) { let p: number[] | null = null; return cs.map(([s, t]) => (p = voiceLead(this.c(s, t), p))) }
  /** Two hands: one bass note, then the right hand, all in half steps above the tonic. */
  h(bass: number, ...r: number[]) { return [36 + ((this.k.tonic + bass) % 12 + 12) % 12, ...r.map(x => this.base + x)] }
  run(scale: string, up = true) { const n = SCALE_BY_ID[scale].intervals.length, a = Array.from({ length: n + 1 }, (_, i) => [this.d(i + 1, scale)]); return up ? a : [...a, ...a.slice(0, -1).reverse()] }
}
export type T = string | ((c: Ctx) => string)
export type Step =
  | { t: 'read'; h: T; p: T; show?: (c: Ctx) => number[]; hear?: (c: Ctx) => number[][]; fingers?: (c: Ctx) => number[] }
  | { t: 'play'; h: T; p: T; seq: (c: Ctx) => number[][]; fingers?: (c: Ctx) => (number | undefined)[] }
  | { t: 'quiz'; q: T; a: T[]; c: number; why: T; hear?: (c: Ctx) => number[][] }
  | { t: 'go'; h: T; p: T; to: string; label: string }
export interface Lesson { id: string; title: string; mode?: 'minor'; /** Always taught in this key. */ tonic?: number; steps: Step[] }
export interface Unit { id: string; stage: string; title: string; about: string; lessons: Lesson[] }
export const text = (t: T, c: Ctx) => (typeof t === 'string' ? t : t(c))

export const read = (h: T, p: T, show?: (c: Ctx) => number[], hear?: (c: Ctx) => number[][]): Step => ({ t: 'read', h, p, show, hear })
export const play = (h: T, p: T, seq: (c: Ctx) => number[][], fingers?: (c: Ctx) => (number | undefined)[]): Step => ({ t: 'play', h, p, seq, fingers })
export const quiz = (q: T, a: T[], c: number, why: T, hear?: (c: Ctx) => number[][]): Step => ({ t: 'quiz', q, a, c, why, hear })
export const go = (h: T, p: T, to: string, label: string): Step => ({ t: 'go', h, p, to, label })

export const UNITS: Unit[] = [
  { id: 'start', stage: 'Beginner', title: 'Meet the keyboard', about: 'Posture, note names, finger numbers and your first melody.', lessons: [
    { id: 'sit', title: 'Sit, relax, and find C', steps: [
      read('Sit well first', 'Sit on the front half of the bench with your elbows level with the keys. Let your arms hang, then lift from the elbows. Curve your fingers as if holding a small ball, with wrists loose.'),
      read('Two black keys, then three', 'The black keys come in groups of two and three. C is the white key just left of every group of two.', () => [48, 60, 72]),
      play('Find every C', 'Play the highlighted C, then the next one up.', () => [[48], [60], [72]]),
      quiz('Where is C?', ['Left of two black keys', 'Left of three black keys', 'Between two black keys'], 0, 'F is the one to the left of three black keys.'),
    ] },
    { id: 'names', title: 'The musical alphabet', steps: [
      read('Seven letters, repeating', 'White keys are named A B C D E F G, then start again. From one C to the next is an octave.', () => [60, 62, 64, 65, 67, 69, 71], () => [[60], [62], [64], [65], [67], [69], [71], [72]]),
      play('Walk up from C', 'Play each white key in order.', () => [60, 62, 64, 65, 67, 69, 71, 72].map(n => [n])),
      read('Black keys have two names', 'A sharp ♯ is the next key up. A flat ♭ is the next key down. So C♯ and D♭ are the same key, named differently depending on the scale.', () => [61, 63, 66, 68, 70]),
      quiz('Which key is another name for E♭?', ['D♯', 'F♯', 'G♯'], 0, 'One key up from D is one key down from E.'),
    ] },
    { id: 'fingers', title: 'Finger numbers and five-finger position', steps: [
      read('Thumbs are 1', 'Number your fingers 1 to 5 starting from the thumb, in both hands. Good fingering makes hard things easy.'),
      { t: 'read', h: c => `Five-finger position in ${c.name}`, p: c => `Rest one right-hand finger on each of ${[1, 2, 3, 4, 5].map(i => c.deg(i)).join(', ')}.`, show: c => [1, 2, 3, 4, 5].map(i => c.d(i)), fingers: () => [1, 2, 3, 4, 5] },
      play('Five up, five down', 'One finger per note. Keep quiet fingers close to the keys.', c => c.ds(1, 2, 3, 4, 5, 4, 3, 2, 1), () => [1, 2, 3, 4, 5, 4, 3, 2, 1]),
      play('Skips', 'Now miss out a key each time.', c => c.ds(1, 3, 5, 3, 1, 2, 4, 2, 1), () => [1, 3, 5, 3, 1, 2, 4, 2, 1]),
    ] },
    { id: 'firsttune', title: 'Your first melody', steps: [
      play('Ode to Joy, line one', 'You already know this tune. Trust your ear.', c => c.ds(3, 3, 4, 5, 5, 4, 3, 2, 1, 1, 2, 3, 3, 2, 2), () => [3, 3, 4, 5, 5, 4, 3, 2, 1, 1, 2, 3, 3, 2, 2]),
      go('Now play the whole piece', 'Notes fall toward the keyboard and wait for you.', 'piece/ode', 'Open Ode to Joy'),
    ] },
    { id: 'rhythm1', title: 'Beat and note lengths', steps: [
      read('Count steadily', 'A quarter note lasts one beat, a half note two, a whole note four. Two eighth notes fit in one beat: count “1-and-2-and”.'),
      quiz('How many beats is a half note plus two quarter notes?', ['3', '4', '5'], 1, '2 + 1 + 1 = 4, one full bar of 4/4.'),
      go('Tap in time', 'The rhythm trainer shows how early or late each tap is.', 'practice/rhythm', 'Open rhythm trainer'),
    ] },
  ] },
  { id: 'keys', stage: 'Beginner', title: 'Scales and keys', about: 'Build the major scale anywhere, and understand what “in the key of” means.', lessons: [
    { id: 'steps', title: 'Half steps, whole steps', steps: [
      read('The smallest move', 'A half step is the very next key, black or white. A whole step is two half steps.', () => [64, 65], () => [[64], [65]]),
      quiz('E to F is a…', ['half step', 'whole step'], 0, 'There is no black key between E and F, nor between B and C.'),
      play('Whole step up from the tonic', c => `Play ${c.deg(1)}, then ${c.deg(2)}.`, c => c.ds(1, 2)),
    ] },
    { id: 'major', title: 'The major scale', steps: [
      read('One recipe, twelve keys', c => `Whole, whole, half, whole, whole, whole, half. Starting on ${c.name} that gives ${[1, 2, 3, 4, 5, 6, 7].map(i => c.deg(i)).join(' ')}.`, c => c.run('major').flat(), c => c.run('major')),
      play(c => `${c.name} major, right hand`, 'The thumb passes under so you never run out of fingers.', c => c.run('major'), c => scaleFingering(c.k.tonic, 'major', 'R')!),
      play('Up and back', 'Keep every note the same length and volume.', c => c.run('major', false)),
      go('Make it solid', 'Drill it with a metronome in any key.', 'practice/scales', 'Open scale practice'),
    ] },
    { id: 'signature', title: 'Key signatures and the circle of fifths', steps: [
      read('Keys are neighbours', c => `Each step clockwise on the circle adds one sharp; each step the other way adds one flat. ${c.name} major has ${Math.abs(signature(c.k)) || 'no'} ${signature(c.k) < 0 ? 'flat' : 'sharp'}${Math.abs(signature(c.k)) === 1 ? '' : 's'}.`),
      read('Why neighbours matter', c => `${c.name} and ${c.n(7)} share six of their seven notes. Songs often move to a neighbour because it sounds natural. RitPiano gives neighbouring keys neighbouring colours.`, c => c.run('major').flat()),
      quiz('G major has one sharp. How many does D major have?', ['None', 'Two', 'Five'], 1, 'D is one more step clockwise from G.'),
      go('See it', 'Explore the circle and every chord in each key.', 'key/circle', 'Open circle of fifths'),
    ] },
    { id: 'minorscale', title: 'The minor scale', mode: 'minor', steps: [
      read('A darker home', c => `Minor lowers the third, sixth and seventh. ${c.name} minor is ${[1, 2, 3, 4, 5, 6, 7].map(i => c.deg(i)).join(' ')}.`, c => c.run('minor').flat(), c => c.run('minor')),
      play(c => `${c.name} natural minor`, 'Hear how the third note changes the mood.', c => c.run('minor')),
      play('Harmonic minor', 'Raise the seventh. That gap before the top is the classic minor sound.', c => c.run('harmonicMinor')),
      read('Relative keys', c => `${c.name} minor uses exactly the same notes as ${c.n(3)} major. Only the home note differs.`),
    ] },
  ] },
  { id: 'chords1', stage: 'Elementary', title: 'Chords that play most songs', about: 'Triads, inversions, and the four chords behind hundreds of hits.', lessons: [
    { id: 'triads', title: 'Major and minor triads', steps: [
      read('Stack two thirds', c => `A major chord is the root, 4 half steps up, then 3 more: ${c.n(0)} ${c.n(4)} ${c.n(7)}.`, c => c.v(0), c => [c.v(0)]),
      play(c => `Play ${c.cn(0)}`, 'Press all three together with fingers 1, 3 and 5.', c => [c.v(0)], () => [undefined]),
      read('Lower the middle', c => `Move the middle note down a half step and you have ${c.cn(0, 'min')}.`, c => c.v(0, 'min'), c => [c.v(0), c.v(0, 'min')]),
      play('Major, minor, major', 'Only one finger moves.', c => [c.v(0), c.v(0, 'min'), c.v(0)]),
      quiz('Which chord did you hear?', ['Major', 'Minor'], 1, 'The lowered third gives it away.', c => [c.v(0, 'min')]),
    ] },
    { id: 'primary', title: 'I, IV and V', steps: [
      read('Home, away, tension', c => `Number the scale notes and build a chord on each. I, IV and V are major: ${c.cn(0)}, ${c.cn(5)} and ${c.cn(7)}. Numbers work in every key, so musicians think in them.`, c => c.v(0), c => [c.v(0), c.v(5), c.v(7), c.v(0)]),
      play('I – IV – V – I', 'Root positions first, even though it jumps.', c => [c.v(0), c.v(5), c.v(7), c.v(0)]),
      quiz(c => `In ${c.name}, which chord is V?`, [c => c.cn(5), c => c.cn(7), c => c.cn(2, 'min')], 1, c => `${c.n(7)} is the fifth note of the scale.`),
    ] },
    { id: 'inversions', title: 'Inversions: stop jumping', steps: [
      read('Same notes, new order', c => `Move the bottom note of ${c.cn(0)} up an octave for first inversion. Do it again for second inversion.`, c => c.v(0, 'maj', 'inv1'), c => [c.v(0), c.v(0, 'maj', 'inv1'), c.v(0, 'maj', 'inv2')]),
      play('Climb the inversions', 'Root, first, second.', c => [c.v(0), c.v(0, 'maj', 'inv1'), c.v(0, 'maj', 'inv2')]),
      play('I – IV – V – I, smoothly', 'Now each chord is right under your hand.', c => c.lead([0, 'maj'], [5, 'maj'], [7, 'maj'], [0, 'maj'])),
    ] },
    { id: 'fourchords', title: 'The four-chord song', steps: [
      read('I – V – vi – IV', c => `${c.cn(0)} – ${c.cn(7)} – ${c.cn(9, 'min')} – ${c.cn(5)}. Change the starting chord and you get several more families of songs.`, undefined, c => c.lead([0, 'maj'], [7, 'maj'], [9, 'min'], [5, 'maj'])),
      play('Play the loop', 'Four beats each once you know the shapes.', c => c.lead([0, 'maj'], [7, 'maj'], [9, 'min'], [5, 'maj'])),
      go('Play it with a band', 'Drums and bass follow your key and tempo.', 'practice/styles/pop', 'Open Pop grooves'),
    ] },
    { id: 'firstsong', title: 'Play along with a real song', steps: [
      read('How to follow a chart', 'Play one chord each time the block changes. Left hand: just the chord’s letter. Right hand: the triad. Turn on “Simple chords” to hide anything harder.'),
      go('Pick any song you love', 'Search online or open your own file, then slow it down as much as you need.', 'songs', 'Find a song'),
    ] },
  ] },
  { id: 'hands', stage: 'Elementary', title: 'Two hands and touch', about: 'Left-hand patterns, pedal, dynamics and reading.', lessons: [
    { id: 'lhpatterns', title: 'Left-hand patterns', steps: [
      play('Root and fifth', 'Left hand, fingers 5 and 1. Strong and simple.', c => [[c.base - 12], [c.base - 5], [c.base - 12], [c.base - 5]]),
      play('Broken chord', 'Low, high, middle, high. This is Alberti bass.', c => [0, 7, 4, 7, 0, 7, 4, 7].map(x => [c.base - 12 + x])),
      play('Open tenth', 'Root, fifth, then the third above. The sound of ballads.', c => [0, 7, 16, 7].map(x => [c.base - 12 + x])),
      go('Use them in a piece', 'Change the left-hand style of any piece while you play.', 'piece/twinkle', 'Open Twinkle'),
    ] },
    { id: 'pedal', title: 'The sustain pedal', steps: [
      read('Change after the chord, not with it', 'Play the new chord, then lift and press the pedal right away. Your hands can now leave early to find the next shape. Listen for blur: if it sounds muddy, change more often.'),
      play('Pedal practice', 'Hold the pedal through each chord and refresh it just after the next.', c => c.lead([0, 'maj'], [9, 'min'], [5, 'maj'], [7, 'maj'])),
    ] },
    { id: 'dynamics', title: 'Loud, soft, smooth, short', steps: [
      read('Speed makes volume', 'The faster a key goes down, the louder it sounds. Legato joins notes; staccato releases at once. Try the same five notes four ways: soft legato, loud legato, soft staccato, loud staccato.'),
      play('Crescendo up, fade down', 'Grow to the top note, then die away.', c => c.ds(1, 2, 3, 4, 5, 4, 3, 2, 1)),
    ] },
    { id: 'reading1', title: 'Reading the staff', steps: [
      read('Landmarks beat rhymes', 'Learn three notes cold: the treble clef curls around G4, the bass clef’s dots surround F3, and middle C sits between the staves. Read everything else by its distance from them.', () => [53, 60, 67]),
      play('Play the landmarks', 'F3, middle C, G4.', () => [[53], [60], [67]]),
      go('Train your eyes', 'Short daily sessions work best.', 'practice/reading', 'Open sight reading'),
    ] },
  ] },
  { id: 'colour', stage: 'Intermediate', title: 'Sevenths and colour', about: 'The chords that make pop, soul and worship sound finished.', lessons: [
    { id: 'sevenths', title: 'Three kinds of seventh', steps: [
      read('One more third', c => `${c.cn(0, 'maj7')} is soft. ${c.cn(0, '7')} pulls. ${c.cn(0, 'm7')} is mellow.`, c => c.v(0, 'maj7'), c => [c.v(0, 'maj7'), c.v(0, '7'), c.v(0, 'm7')]),
      play('maj7 → 7 → m7', 'One finger moves each time.', c => [c.v(0, 'maj7'), c.v(0, '7'), c.v(0, 'm7')]),
      quiz('Which type is this?', ['maj7', '7', 'm7'], 1, 'A major triad with a lowered seventh is a dominant 7th.', c => [c.v(7, '7')]),
    ] },
    { id: 'sus', title: 'Sus and add9', steps: [
      read('Suspend the third', c => `${c.cn(0, 'sus4')} leans and wants to fall to ${c.cn(0)}. ${c.cn(0, 'add9')} keeps the third and adds shimmer.`, c => c.v(0, 'sus4'), c => [c.v(0, 'sus4'), c.v(0), c.v(0, 'add9')]),
      play('sus4 → major → sus2 → major', 'The classic decoration.', c => [c.v(0, 'sus4'), c.v(0), c.v(0, 'sus2'), c.v(0)]),
      go('Worship groove', 'Ringing common tones over moving bass.', 'practice/styles/worship', 'Open Worship'),
    ] },
    { id: 'twofive', title: 'The ii – V – I', steps: [
      read('The engine of harmony', c => `${c.cn(2, 'm7')} – ${c.cn(7, '7')} – ${c.cn(0, 'maj7')}. Each root falls a fifth. The third of one chord slides a half step into the seventh of the next.`, undefined, c => c.lead([2, 'm7'], [7, '7'], [0, 'maj7'])),
      play('Close voicings', 'Watch how little your hand moves.', c => c.lead([2, 'm7'], [7, '7'], [0, 'maj7'])),
      go('All twelve keys', 'This one is worth knowing everywhere.', 'practice/styles/jazz', 'Open Jazz grooves'),
    ] },
    { id: 'slash', title: 'Slash chords and bass lines', steps: [
      read('The letter after the slash is the bass', c => `${c.cn(0, 'maj', 4)} means a ${c.cn(0)} chord with ${c.n(4)} in the left hand. Slash chords turn jumpy bass notes into a line.`),
      play('A bass that climbs', c => `${c.cn(0)} → ${c.cn(0, 'maj', 4)} → ${c.cn(5)} → ${c.cn(7)}`, c => [[c.base - 12, ...c.v(0)], [c.base - 8, c.base, c.base + 7], [c.base - 7, c.base, c.base + 5, c.base + 9], [c.base - 5, c.base + 2, c.base + 7, c.base + 11]]),
    ] },
    { id: 'keyear', title: 'Find the key of any song', steps: [
      read('1. Find home', 'Hum the note that would let the song end. Match it on the piano. That is usually the tonic. The last chord confirms it about nine times in ten.'),
      read('2. Major or minor', 'Play the major chord on that note over the song, then the minor. One will clash.', c => c.v(0), c => [c.v(0), c.v(0, 'min')]),
      read('3. Test the seventh', c => `Two neighbouring keys differ by a single note. If ${c.n(11)} sounds right and ${c.n(10)} sounds wrong, you are in ${c.name} major, not ${c.n(5)} major.`, c => [c.base + 10, c.base + 11]),
      quiz('A song uses only white keys and its last chord is A minor. What key?', ['C major', 'A minor', 'G major'], 1, 'Same notes as C major, but home is A.'),
      go('Check yourself', 'Sing, play a recording, or tap in the notes you hear.', 'key', 'Open Key Finder'),
    ] },
  ] },
  { id: 'groove', stage: 'Intermediate', title: 'Style and improvisation', about: 'Blues, rhythm, licks and playing what you hear.', lessons: [
    { id: 'blues', title: 'Twelve-bar blues', steps: [
      read('Three chords, twelve bars', c => `Four bars of ${c.cn(0, '7')}, two of ${c.cn(5, '7')}, two of ${c.cn(0, '7')}, then ${c.cn(7, '7')}, ${c.cn(5, '7')}, ${c.cn(0, '7')}, ${c.cn(7, '7')}.`, undefined, c => c.lead([0, '7'], [5, '7'], [0, '7'], [7, '7'])),
      play('The blues scale', 'Six notes that work over every chord.', c => c.run('blues', false)),
      play('A first lick', 'Slide off the blue note.', c => [7, 6, 5, 3, 0].map(x => [c.base + x])),
      go('Jam', 'Use the blues scale over the band.', 'practice/styles/blues', 'Open Blues'),
    ] },
    { id: 'improv', title: 'Start improvising', steps: [
      read('Fewer notes, better rhythm', 'Pick three pentatonic notes. Make a short question, leave a gap, then answer it. Space is part of the music.', c => c.run('majorPent').flat()),
      play('Pentatonic up and down', 'These five notes never clash in a major key.', c => c.run('majorPent', false)),
      play('Question', 'Play this, then invent your own answer.', c => c.ds(3, 5, 6, 5)),
    ] },
    { id: 'syncopation', title: 'Syncopation', steps: [
      read('Play between the beats', 'Afrobeats, funk and gospel all push chords just ahead of the beat. Keep your foot on the beat while your hands land in the gaps. The 3-3-2 pattern is the best place to start.'),
      go('Feel 3-3-2', 'Loop it slowly until it stops feeling strange.', 'practice/styles/afrobeats', 'Open Afrobeats'),
    ] },
    { id: 'modes', title: 'Modes in plain language', steps: [
      read('One different note each', c => `Mixolydian is major with a lowered 7th (${c.n(10)}). Dorian is minor with a raised 6th (${c.n(9)}). Lydian is major with a raised 4th (${c.n(6)}).`),
      play('Mixolydian', 'Rock and praise breaks.', c => c.run('mixolydian')),
      play('Dorian', 'Funk and soul.', c => c.run('dorian')),
      play('Lydian', 'Film-score wonder.', c => c.run('lydian')),
    ] },
  ] },
  { id: 'advanced', stage: 'Advanced', title: 'Rich harmony', about: 'Extended chords, voicings, and passing chords.', lessons: [
    { id: 'ninths', title: 'Ninths, elevenths, thirteenths', steps: [
      read('Keep stacking', c => `Add ${c.n(2)} for a 9th, ${c.n(5)} for an 11th, ${c.n(9)} for a 13th. Leave out the fifth and nobody misses it.`, c => c.v(0, 'maj9'), c => [c.v(0, 'maj9'), c.v(2, 'm9'), c.v(7, '13')]),
      play('Two-hand m9', 'Root and seventh low, colour on top.', c => [[c.base - 10, c.base, c.base + 5, c.base + 9, c.base + 16]]),
      play('Two-hand maj9', 'Resolve it home.', c => [[c.base - 12, c.base - 1, c.base + 2, c.base + 4, c.base + 7]]),
    ] },
    { id: 'rootless', title: 'Rootless voicings', steps: [
      read('The bass player has the root', 'Build from the third or the seventh instead. Two shapes, A and B, alternate through a ii–V–I with almost no movement.', c => c.v(2, 'm9', 'rootlessA'), c => [c.v(2, 'm9', 'rootlessA'), c.v(7, '13', 'rootlessB'), c.v(0, 'maj9', 'rootlessA')]),
      play('ii – V – I, rootless', 'Learn this in one key, then move by fifths.', c => [c.v(2, 'm9', 'rootlessA'), c.v(7, '13', 'rootlessB'), c.v(0, 'maj9', 'rootlessA')]),
    ] },
    { id: 'passing', title: 'Gospel passing chords', steps: [
      read('Fill the gap between chords', c => `Going from ${c.cn(0)} to ${c.cn(2, 'm7')}? Slip ${c.cn(1, 'dim7')} between them. Any chord can also be approached by the dominant a fifth above it.`, c => c.v(1, 'dim7'), c => c.lead([0, 'maj'], [1, 'dim7'], [2, 'm7'])),
      play('Diminished walk-up', 'Lean on the diminished chords.', c => [c.v(0), c.v(1, 'dim7'), c.v(2, 'm7'), c.v(3, 'dim7')]),
      play('7 – 3 – 6', 'The turnaround every gospel player knows.', c => c.lead([11, 'm7b5'], [4, 'aug7'], [9, 'm9'])),
      go('With the band', 'Try the full movement.', 'practice/styles/gospel', 'Open Gospel'),
    ] },
    { id: 'secondary', title: 'Secondary dominants and modulation', steps: [
      read('Make any chord feel like home', c => `Play ${c.cn(4, '7')} before ${c.cn(9, 'min')} and the ear hears a small arrival. Stay there and you have changed key.`, undefined, c => c.lead([0, 'maj'], [4, '7'], [9, 'min'])),
      play('V7 of vi', 'The raised note is what makes it pull.', c => c.lead([0, 'maj'], [4, '7'], [9, 'min'])),
      play('Lift up a half step', c => `Use ${c.cn(8, '7')} to climb into ${c.cn(1)}. The last-chorus key change.`, c => c.lead([0, 'maj'], [8, '7'], [1, 'maj'])),
    ] },
    { id: 'transpose', title: 'Transpose on sight', steps: [
      read('Read numbers, not letters', 'Convert the chart to Roman numerals once. Then it is in every key at the same time. Any song chart here can show numerals.'),
      play('Same numbers, up a whole step', 'I – vi – IV – V in the next key up.', c => { const n = new Ctx({ tonic: (c.k.tonic + 2) % 12, mode: 'major' }); return n.lead([0, 'maj'], [9, 'min'], [5, 'maj'], [7, 'maj']) }),
    ] },
  ] },
  { id: 'pro', stage: 'Professional', title: 'Play like a pro', about: 'Reharmonisation, altered sounds, stride, and working in a band.', lessons: [
    { id: 'tritone', title: 'Tritone substitution', steps: [
      read('Two dominants, same heart', c => `${c.cn(7, '7')} and ${c.cn(1, '7')} share the same third and seventh, just swapped. Use ${c.cn(1, '7')} and the bass falls by half steps into ${c.cn(0)}.`, c => c.v(1, '7'), c => c.lead([2, 'm9'], [1, '7s11'], [0, 'maj9'])),
      play('ii – ♭II – I', 'Slide home.', c => c.lead([2, 'm7'], [1, '7'], [0, 'maj7'])),
    ] },
    { id: 'altered', title: 'Altered dominants', steps: [
      read('More tension, sweeter release', 'Raise or lower the 9th and 5th of a dominant. Everything altered moves by half step into the next chord.', c => c.v(7, '7alt'), c => [c.v(7, '7alt'), c.v(0, 'maj9')]),
      play('7♯9 to minor', 'The gritty one.', c => c.lead([7, '7s9'], [0, 'm9'])),
      play('The altered scale', c => `Over ${c.cn(0, '7alt')}.`, c => c.run('altered')),
    ] },
    { id: 'stride', title: 'Stride and walking bass', steps: [
      read('The left hand as rhythm section', 'Stride alternates a low root with a mid-range chord. Walking bass plays four notes a bar: chord tones on 1 and 3, and a half-step approach on 4.'),
      play('Walk from ii to V', 'One bar of each, landing on I.', c => [2, 5, 9, 8, 7, 11, 14, 13, 12].map(x => [c.base - 24 + x])),
      go('Stride in a real piece', 'Start at half speed.', 'piece/entertainer', 'Open The Entertainer'),
    ] },
    { id: 'reharm', title: 'Reharmonise a melody', steps: [
      read('Keep the tune, change the floor', 'Find every chord that contains the melody note as a 3rd, 7th, 9th or 13th. Choose the one whose bass makes the best line.'),
      play('One note, four chords', c => `Hold ${c.n(0)} on top while the harmony moves beneath it.`, c => [[0, 'maj'], [9, 'm7'], [5, 'maj9'], [8, 'maj7']].map(([s, t]) => { const v = c.v(s as number, t as string).map(x => x - 12); return [...new Set([...v.filter(x => x < c.base), c.base])] })),
    ] },
    { id: 'band', title: 'Working with singers and bands', steps: [
      read('Serve the song', 'With a bass player, stay above the C below middle C. With a guitarist, leave their register empty. Under a singer, hold longer and play less. Fill only when they breathe.'),
      read('Choose the singer’s key', 'Find their comfortable lowest and highest notes, then place the melody inside that range. Key Finder measures it in under a minute.'),
      go('Measure a voice', 'Useful before every rehearsal.', 'key/voice', 'Open voice range'),
    ] },
    { id: 'routine', title: 'A professional practice routine', steps: [
      read('Forty focused minutes', 'Five minutes of technique in today’s key. Ten on one hard passage, slowly. Ten learning a tune by ear. Ten on a voicing through all twelve keys. Five playing for pleasure. Record yourself once a week and listen back honestly.'),
      go('Start today’s key', 'Your mastery map shows which keys need attention.', 'home', 'Go to Today'),
    ] },
  ] },
]
export const ALL_LESSONS = UNITS.flatMap(u => u.lessons.map(l => ({ ...l, unit: u })))
