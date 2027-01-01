// Which chords make which kind of song. Degrees are semitones above the tonic.
import type { Chord, Key, Mode } from './theory'
import { mod12 } from './theory'

export interface Progression { name: string; mode: Mode; chords: [number, string, number?][]; beats?: number; note: string }
export interface Style {
  id: string; name: string; bpm: number; swing?: number; meter?: 3 | 4
  sound: string
  /** Chord types that define the style. */
  palette: string[]
  scales: string[]
  rightHand: string; leftHand: string
  progressions: Progression[]
  groove: Groove
}
/** 16-step patterns (12 for 3/4). x = hit, o = soft hit. */
export interface Groove { kick: string; snare: string; hat: string; bass: string; comp: string }

const p = (name: string, mode: Mode, chords: Progression['chords'], note: string, beats = 4): Progression => ({ name, mode, chords, note, beats })

export const STYLES: Style[] = [
  { id: 'pop', name: 'Pop', bpm: 104, sound: 'Four chords, strong hook, little dissonance.', palette: ['maj', 'min', 'add9', 'sus4'], scales: ['major', 'majorPent'],
    rightHand: 'Repeat triads in eighth notes, keeping the top note still when you can.', leftHand: 'Root octaves on beats 1 and 3.',
    progressions: [p('The four-chord song', 'major', [[0, 'maj'], [7, 'maj'], [9, 'min'], [5, 'maj']], 'I–V–vi–IV. Hundreds of hits use it.'), p('Emotional start', 'major', [[9, 'min'], [5, 'maj'], [0, 'maj'], [7, 'maj']], 'Same chords, starting on vi.'), p('Anthem', 'major', [[0, 'add9'], [5, 'maj'], [9, 'min'], [7, 'sus4']], 'Open colours for big choruses.')],
    groove: { kick: 'x.......x.x.....', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.', bass: 'x.......x.x.....', comp: 'x...x...x...x...' } },
  { id: 'ballad', name: 'Ballad', bpm: 70, sound: 'Slow, singing, lots of pedal.', palette: ['maj', 'min', 'maj7', 'sus4', 'add9', '7'], scales: ['major'],
    rightHand: 'Play the melody with one or two chord notes under it.', leftHand: 'Roll root–fifth–tenth.',
    progressions: [p('50s ballad', 'major', [[0, 'maj'], [9, 'min'], [5, 'maj'], [7, '7']], 'I–vi–IV–V7.'), p('Descending bass', 'major', [[0, 'maj'], [7, 'maj', 11], [9, 'min'], [0, 'maj', 7], [5, 'maj'], [0, 'maj', 4], [2, 'm7'], [7, '7']], 'The bass walks down the scale.'), p('Canon', 'major', [[0, 'maj'], [7, 'maj'], [9, 'min'], [4, 'min'], [5, 'maj'], [0, 'maj'], [5, 'maj'], [7, 'maj']], 'From Pachelbel, still used in pop.')],
    groove: { kick: 'x.........x.....', snare: '........x.......', hat: 'x...x...x...x...', bass: 'x.......x.......', comp: 'x.x.x.x.x.x.x.x.' } },
  { id: 'worship', name: 'Worship', bpm: 74, sound: 'Ringing common tones over moving bass notes.', palette: ['add9', 'sus2', 'sus4', 'maj', 'min', 'm7'], scales: ['major', 'majorPent'],
    rightHand: 'Hold scale notes 1 and 5 on top of every chord.', leftHand: 'Long octaves. Let them ring.',
    progressions: [p('Open heaven', 'major', [[0, 'add9'], [5, 'sus2'], [9, 'm7'], [7, 'sus4']], 'Every chord shares the tonic or fifth.'), p('Build', 'major', [[5, 'sus2'], [9, 'm7'], [0, 'add9'], [7, 'sus4']], 'Starting on IV delays arriving home.'), p('First-inversion climb', 'major', [[0, 'maj'], [0, 'maj', 4], [5, 'maj'], [7, 'sus4']], 'The bass climbs 1–3–4–5.')],
    groove: { kick: 'x.........x.....', snare: '............x...', hat: 'x...x...x...x...', bass: 'x...............', comp: 'x.......x.......' } },
  { id: 'gospel', name: 'Gospel', bpm: 82, swing: 0.3, sound: 'Passing chords everywhere. Every chord is approached by its own dominant.', palette: ['maj9', '13', 'aug7', 'dim7', 'm9', '11', '7b9', '69'], scales: ['majorBlues', 'mixolydian', 'major'],
    rightHand: 'Three-note upper structures, moving in parallel.', leftHand: 'Octaves with chromatic walk-ups.',
    progressions: [p('7–3–6 turnaround', 'major', [[11, 'm7b5'], [4, 'aug7'], [9, 'm9'], [2, '9'], [2, 'm9'], [7, '11'], [0, 'maj9'], [0, '9']], 'The signature gospel movement.'), p('Diminished walk-up', 'major', [[0, 'maj'], [1, 'dim7'], [2, 'm7'], [3, 'dim7'], [0, 'maj', 4], [5, '69'], [7, '13'], [0, '69']], 'A diminished 7th between each step.'), p('Shout / praise break', 'major', [[0, '7'], [5, '7'], [0, '7'], [7, '7']], 'Play it at 150 BPM or faster.'), p('Two-five-one', 'major', [[2, 'm9'], [7, '13b9'], [0, 'maj9'], [0, '69']], 'With a rich dominant.')],
    groove: { kick: 'x.....x.x.......', snare: '....x.......x..o', hat: 'x.xxx.xxx.xxx.xx', bass: 'x.....x.x...x...', comp: 'x.....x.....x...' } },
  { id: 'jazz', name: 'Jazz swing', bpm: 128, swing: 0.62, sound: 'Seventh chords moving round the circle of fifths.', palette: ['maj7', 'm7', '7', 'm7b5', '13', '7alt', '69'], scales: ['bebop', 'dorian', 'mixolydian', 'altered'],
    rightHand: 'Rootless voicings in short off-beat stabs.', leftHand: 'Walking bass: chord tones on 1 and 3, approach note on 4.',
    progressions: [p('Major ii–V–I', 'major', [[2, 'm7'], [7, '7'], [0, 'maj7'], [0, 'maj7']], 'The most important three chords in jazz.'), p('Minor ii–V–i', 'minor', [[2, 'm7b5'], [7, '7b9'], [0, 'm6'], [0, 'm6']], 'Half-diminished into altered dominant.'), p('Rhythm-changes A', 'major', [[0, 'maj7'], [9, '7'], [2, 'm7'], [7, '7']], 'I–VI–ii–V, two beats each.', 2), p('Tritone substitution', 'major', [[2, 'm9'], [1, '7s11'], [0, 'maj9'], [0, '69']], 'D♭7 replaces G7 in C, so the bass falls by half steps.')],
    groove: { kick: 'o...o...o...o...', snare: '..............o.', hat: 'x...x.x.x...x.x.', bass: 'x...x...x...x...', comp: 'x.....x.........' } },
  { id: 'blues', name: 'Blues', bpm: 92, swing: 0.6, sound: 'Dominant 7ths on I, IV and V. No chord feels fully at rest.', palette: ['7', '9', '13', '7s9', 'dim7'], scales: ['blues', 'majorBlues', 'mixolydian'],
    rightHand: 'Crush the ♭3 into the 3. Tremolo thirds and sixths.', leftHand: 'Shuffle between the fifth and sixth.',
    progressions: [p('12-bar blues', 'major', [[0, '7'], [0, '7'], [0, '7'], [0, '7'], [5, '7'], [5, '7'], [0, '7'], [0, '7'], [7, '7'], [5, '7'], [0, '7'], [7, '7']], 'The foundation of blues, rock and roll, and jazz.'), p('Minor blues', 'minor', [[0, 'm7'], [0, 'm7'], [0, 'm7'], [0, 'm7'], [5, 'm7'], [5, 'm7'], [0, 'm7'], [0, 'm7'], [8, '7'], [7, '7s9'], [0, 'm7'], [7, '7s9']], 'Darker, with ♭VI7–V7 at bar 9.')],
    groove: { kick: 'x.......x.......', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.', bass: 'x...x...x...x...', comp: 'x.....x.x.....x.' } },
  { id: 'neosoul', name: 'R&B / Neo-soul', bpm: 84, swing: 0.25, sound: '9ths and 11ths, slid into from a half step away.', palette: ['m9', 'maj9', 'm11', '13', '7s9', 'aug7'], scales: ['dorian', 'minorPent', 'blues'],
    rightHand: 'Slide into chords from a half step above and roll them slightly late.', leftHand: 'Root, then seventh or tenth.',
    progressions: [p('Late-night loop', 'major', [[5, 'maj9'], [4, 'm7'], [2, 'm9'], [0, 'maj9']], 'Falling in parallel.'), p('Minor vamp', 'minor', [[0, 'm9'], [5, 'm9'], [0, 'm9'], [7, '7s9']], 'Two minor 9ths and a bite.'), p('Chromatic slide', 'major', [[2, 'm9'], [3, 'm9'], [4, 'm9'], [9, '7b9']], 'The same hand shape moves up by half steps.')],
    groove: { kick: 'x......x..x.....', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.xx', bass: 'x......x..x.....', comp: 'x......x........' } },
  { id: 'rock', name: 'Rock', bpm: 124, sound: 'Power chords and plain triads, hit hard.', palette: ['5', 'maj', 'min', 'sus4', '7'], scales: ['minorPent', 'mixolydian', 'blues'],
    rightHand: 'Driving eighth-note triads.', leftHand: 'Octaves, locked to the kick drum.',
    progressions: [p('Mixolydian rock', 'major', [[0, 'maj'], [10, 'maj'], [5, 'maj'], [0, 'maj']], 'I–♭VII–IV.'), p('Epic minor', 'minor', [[0, 'min'], [8, 'maj'], [3, 'maj'], [10, 'maj']], 'i–♭VI–♭III–♭VII.'), p('Three-chord rock', 'major', [[0, 'maj'], [5, 'maj'], [7, 'maj'], [5, 'maj']], 'I–IV–V–IV.')],
    groove: { kick: 'x.......x.x.....', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.', bass: 'x.x.x.x.x.x.x.x.', comp: 'x.x.x.x.x.x.x.x.' } },
  { id: 'country', name: 'Country', bpm: 108, sound: 'Clear triads with slip notes from 2 to 3.', palette: ['maj', 'min', '7', '6', 'sus2'], scales: ['majorPent', 'majorBlues'],
    rightHand: 'Floyd Cramer slip note: 2 slides into 3 under a held fifth.', leftHand: 'Root on 1, fifth on 3.',
    progressions: [p('Honky-tonk', 'major', [[0, 'maj'], [5, 'maj'], [0, 'maj'], [7, '7']], 'I–IV–I–V7.'), p('Modern country', 'major', [[0, 'maj'], [7, 'maj'], [2, 'min'], [5, 'maj']], 'I–V–ii–IV.')],
    groove: { kick: 'x.......x.......', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.', bass: 'x.......x.......', comp: '....x.......x...' } },
  { id: 'reggae', name: 'Reggae', bpm: 76, sound: 'Short chords on the off-beat. Space is the groove.', palette: ['maj', 'min', 'm7', '7'], scales: ['major', 'minorPent'],
    rightHand: 'Staccato “skank” on beats 2 and 4.', leftHand: 'Organ bubble between the skanks.',
    progressions: [p('One-drop', 'major', [[0, 'maj'], [7, 'maj'], [9, 'min'], [5, 'maj']], 'The pop changes with an off-beat feel.'), p('Roots minor', 'minor', [[0, 'min'], [5, 'min'], [0, 'min'], [7, 'min']], 'Stays dark and steady.')],
    groove: { kick: '........x.......', snare: '........x.......', hat: 'x.x.x.x.x.x.x.x.', bass: 'x..x..x...x.x...', comp: '....x.......x...' } },
  { id: 'afrobeats', name: 'Afrobeats', bpm: 104, sound: 'Loops of two to four chords over a 3-3-2 pulse.', palette: ['min', 'maj', 'm7', 'maj7', 'm9'], scales: ['minorPent', 'minor', 'majorPent'],
    rightHand: 'Syncopated plucks in the gaps of the drums.', leftHand: 'Short bass notes on the 3-3-2.',
    progressions: [p('Lagos nights', 'minor', [[0, 'm7'], [8, 'maj7'], [10, 'maj'], [7, 'm7']], 'Smooth minor loop.'), p('Sunny loop', 'major', [[5, 'maj7'], [7, 'maj'], [4, 'm7'], [9, 'm7']], 'IV–V–iii–vi.')],
    groove: { kick: 'x..x..x.x..x..x.', snare: '...x..x....x..x.', hat: 'x.xxx.xxx.xxx.xx', bass: 'x..x..x.....x...', comp: '...x..x....x..x.' } },
  { id: 'highlife', name: 'Highlife', bpm: 116, sound: 'Bright major chords with interlocking guitar-like lines.', palette: ['maj', '7', 'min', '6'], scales: ['major', 'majorPent'],
    rightHand: 'Parallel thirds and sixths up the scale.', leftHand: 'Bouncing root–fifth.',
    progressions: [p('Classic highlife', 'major', [[0, 'maj'], [5, 'maj'], [7, '7'], [0, 'maj']], 'I–IV–V7–I.'), p('Palm-wine', 'major', [[0, 'maj'], [0, '7'], [5, 'maj'], [7, '7']], 'I7 pushes into IV.')],
    groove: { kick: 'x...x...x...x...', snare: '..x..x....x..x..', hat: 'x.xxx.xxx.xxx.xx', bass: 'x..x..x.x..x..x.', comp: '..x..x....x..x..' } },
  { id: 'amapiano', name: 'Amapiano', bpm: 112, sound: 'Jazzy keys over a log-drum bass.', palette: ['m9', 'm7', 'maj7', 'm11'], scales: ['dorian', 'minorPent'],
    rightHand: 'Long minor 9ths, then sparse pentatonic fills.', leftHand: 'Leave the low end to the log drum.',
    progressions: [p('Sunset deck', 'minor', [[0, 'm9'], [5, 'm9'], [8, 'maj7'], [7, 'm7']], 'i9–iv9–♭VImaj7–v7.'), p('Two-chord trance', 'minor', [[0, 'm11'], [0, 'm11'], [10, 'maj'], [5, 'm9']], 'Hypnotic and roomy.')],
    groove: { kick: 'x...x...x...x...', snare: '......x.......x.', hat: '..x...x...x...x.', bass: '...x..x..x....x.', comp: 'x.......x..x....' } },
  { id: 'bossa', name: 'Bossa nova', bpm: 126, sound: 'Soft maj7 and m7 chords with syncopation.', palette: ['maj7', 'm7', '9', '69', '7b9', 'dim7'], scales: ['major', 'dorian', 'lydianDom'],
    rightHand: 'Quiet, syncopated two-bar pattern.', leftHand: 'Root on 1, fifth on 3, dotted rhythm.',
    progressions: [p('Ipanema-style A', 'major', [[0, 'maj7'], [2, '9'], [2, 'm7'], [1, '7s11']], 'Ends with a tritone substitute.'), p('Blue bossa-style', 'minor', [[0, 'm7'], [5, 'm7'], [2, 'm7b5'], [7, '7b9']], 'A minor ii–V–i loop.')],
    groove: { kick: 'x..xx..xx..xx..x', snare: 'o..o..o...o..o..', hat: 'x.x.x.x.x.x.x.x.', bass: 'x..xx...x..xx...', comp: 'x..x..x...x..x..' } },
  { id: 'salsa', name: 'Salsa / Latin', bpm: 96, sound: 'The montuno: an octave pattern that never lands on beat 1.', palette: ['min', '7', 'maj', 'm7b5'], scales: ['harmonicMinor', 'mixolydian'],
    rightHand: 'Montuno in octaves, syncopated across the bar.', leftHand: 'Tumbao: 2-and, and 4.',
    progressions: [p('Minor montuno', 'minor', [[0, 'min'], [5, 'min'], [7, '7'], [5, 'min']], 'i–iv–V7–iv.'), p('Son', 'major', [[0, 'maj'], [5, 'maj'], [7, '7'], [5, 'maj']], 'I–IV–V–IV.')],
    groove: { kick: '......x.......x.', snare: 'x..x..x...x.x...', hat: 'x.xxx.xxx.xxx.xx', bass: '......x.....x...', comp: 'x.xx.x.x.xx.x.x.' } },
  { id: 'funk', name: 'Funk', bpm: 102, sound: 'One or two 9th chords, all about rhythm.', palette: ['9', '7s9', 'm7', '13', '7sus4'], scales: ['dorian', 'minorPent', 'mixolydian'],
    rightHand: 'Clavinet-style sixteenth stabs. Mute quickly.', leftHand: 'Ghost notes between right-hand hits.',
    progressions: [p('On the one', 'major', [[0, '9'], [0, '9'], [5, '9'], [0, '9']], 'Hit beat 1 hardest.'), p('Dorian vamp', 'minor', [[0, 'm7'], [5, '9'], [0, 'm7'], [5, '9']], 'i7–IV9.')],
    groove: { kick: 'x..x......x..x..', snare: '....x..o.o..x...', hat: 'xxxxxxxxxxxxxxxx', bass: 'x..x..x...x..x..', comp: '..x..x....x..x..' } },
  { id: 'house', name: 'House / EDM', bpm: 124, sound: 'Minor 7ths moved in parallel over four-on-the-floor.', palette: ['m7', 'maj7', 'min', 'maj', 'm9'], scales: ['minor', 'dorian'],
    rightHand: 'Syncopated piano stabs with the same shape moving.', leftHand: 'Double the stabs in octaves.',
    progressions: [p('Piano house', 'minor', [[0, 'min'], [8, 'maj'], [3, 'maj'], [10, 'maj']], 'Uplifting minor loop.'), p('Deep house', 'minor', [[0, 'm9'], [5, 'm9'], [0, 'm9'], [3, 'maj7']], 'Smooth and deep.')],
    groove: { kick: 'x...x...x...x...', snare: '....x.......x...', hat: '..x...x...x...x.', bass: '..x...x...x...x.', comp: 'x..x..x...x..x..' } },
  { id: 'lofi', name: 'Lo-fi / Hip-hop', bpm: 80, swing: 0.35, sound: 'Jazz chords played lazily with a soft touch.', palette: ['maj7', 'm7', 'm9', 'maj9', '7b9'], scales: ['majorPent', 'dorian'],
    rightHand: 'Play slightly behind the beat.', leftHand: 'Single low roots.',
    progressions: [p('Rainy window', 'major', [[2, 'm9'], [7, '13'], [0, 'maj9'], [9, '7b9']], 'ii–V–I–VI loop.'), p('Study loop', 'major', [[5, 'maj7'], [4, 'm7'], [9, 'm7'], [0, 'maj7']], 'Never quite resolves.')],
    groove: { kick: 'x......x..x.....', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.', bass: 'x.........x.....', comp: 'x.......x.......' } },
  { id: 'waltz', name: 'Waltz', bpm: 138, meter: 3, sound: 'Three beats: low note, chord, chord.', palette: ['maj', 'min', '7', 'dim7', '6'], scales: ['major', 'harmonicMinor'],
    rightHand: 'A lyrical line over the top.', leftHand: 'Bass–chord–chord.',
    progressions: [p('Viennese', 'major', [[0, 'maj'], [0, 'maj'], [7, '7'], [0, 'maj']], 'I–I–V7–I.', 3), p('Minor waltz', 'minor', [[0, 'min'], [5, 'min'], [7, '7'], [0, 'min']], 'i–iv–V7–i.', 3)],
    groove: { kick: 'x...........', snare: '....o...o...', hat: 'x...x...x...', bass: 'x...........', comp: '....x...x...' } },
  { id: 'cinematic', name: 'Film / Cinematic', bpm: 72, sound: 'Chords borrowed from outside the key, moved by thirds.', palette: ['min', 'maj', 'madd9', 'maj7s11', 'sus2', 'mMaj7'], scales: ['lydian', 'minor', 'phrygian', 'hungarian'],
    rightHand: 'Simple ostinato repeated over changing chords.', leftHand: 'Deep octaves and slow swells.',
    progressions: [p('Hero', 'minor', [[0, 'min'], [8, 'maj'], [3, 'maj'], [10, 'maj']], 'Aeolian power.'), p('Wonder', 'major', [[0, 'maj'], [2, 'maj'], [5, 'maj'], [0, 'maj']], 'The major II is the Lydian sound.'), p('Mystery', 'minor', [[0, 'min'], [4, 'min'], [0, 'min'], [8, 'min']], 'Minor chords a third apart.')],
    groove: { kick: 'x...............', snare: '................', hat: '................', bass: 'x...............', comp: 'x.x.x.x.x.x.x.x.' } },
  { id: 'classical', name: 'Classical', bpm: 88, sound: 'Clear cadences and broken-chord accompaniment.', palette: ['maj', 'min', '7', 'dim', 'dim7'], scales: ['major', 'harmonicMinor', 'melodicMinor'],
    rightHand: 'Singing melody with shaped phrases.', leftHand: 'Alberti bass: low–high–middle–high.',
    progressions: [p('Authentic cadence', 'major', [[0, 'maj'], [5, 'maj'], [7, '7'], [0, 'maj']], 'I–IV–V7–I.'), p('Andalusian cadence', 'minor', [[0, 'min'], [10, 'maj'], [8, 'maj'], [7, 'maj']], 'Falls to the dominant.'), p('Circle of fifths', 'minor', [[0, 'min'], [5, 'min'], [10, '7'], [3, 'maj'], [8, 'maj'], [2, 'dim'], [7, '7'], [0, 'min']], 'Baroque engine.')],
    groove: { kick: '................', snare: '................', hat: '................', bass: 'x.......x.......', comp: 'x.x.x.x.x.x.x.x.' } },
]
export const progressionChords = (pr: Progression, k: Key): Chord[] =>
  pr.chords.map(([d, type, b]) => ({ root: mod12(k.tonic + d), type, bass: b === undefined ? undefined : mod12(k.tonic + b) }))
