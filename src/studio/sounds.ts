// The sound library: sampled instruments, synth designs and drum kits, each with playable character variations.
// Patches are plain data, so the same sound plays live and in an exported mix.

import { LEVELS } from './levels'

export type Wave = 'sine' | 'triangle' | 'sawtooth' | 'square'
export interface Osc { w: Wave; semi?: number; det?: number; g?: number }
export interface Color { rev?: number; del?: number; cho?: number; drv?: number; trem?: number; crush?: number; hp?: number; lp?: number }
export interface SynthPatch {
  k: 'synth'; osc: Osc[]; uni?: number; spread?: number; noise?: number; sub?: number
  fm?: { r: number; i: number; d: number }
  f?: { t?: BiquadFilterType; c: number; q?: number; env?: number; d?: number; key?: number }
  a: number; d: number; s: number; r: number
  lfo?: { hz: number; pitch?: number; cut?: number; amp?: number }
  bend?: { from: number; t: number }; color?: Color; oct?: number; lvl?: number
}
export interface PluckPatch { k: 'pluck'; bright: number; damp: number; body?: number; a?: number; r: number; det?: number; color?: Color; oct?: number; lvl?: number }
export interface SamplePatch { k: 'sample'; bank: string; inst: string; a?: number; r?: number; lp?: number; hp?: number; det?: number; layer?: number; oct?: number; vib?: number; color?: Color }
export interface DrumPatch { k: 'drum'; kick: { f: number; sweep: number; d: number; click: number; drive: number }; snare: { f: number; tone: number; d: number; snap: number }; clap: { d: number; c: number }; hat: { c: number; d: number; metal: number }; tom: { f: number; d: number }; perc: { f: number; d: number }; color?: Color }
/** A recorded drum kit: several real hits per drum, chosen by how hard you play. */
export interface KitPatch { k: 'kit'; tune?: number; d?: number; lp?: number; color?: Color }
/** An instrument inside a SoundFont the user added. */
export interface FontPatch { k: 'font'; file: string; bank: number; prog: number; color?: Color }
export type Patch = SynthPatch | PluckPatch | SamplePatch | DrumPatch | KitPatch | FontPatch
export interface Sound { id: string; name: string; group: string; genres: string[]; engine: 'Sampled' | 'Synth' | 'String model' | 'Drum synth' | 'Recorded drums' | 'SoundFont'; variations: { id: string; name: string }[] }

// ───────────────────────── Sampled instruments ─────────────────────────
export const BANKS: Record<string, string> = { FluidR3_GM: 'Studio', MusyngKite: 'Concert', FatBoy: 'Vintage' }
export const BANK_URL = 'https://gleitz.github.io/midi-js-soundfonts'
const S: [group: string, genres: string, names: string][] = [
  ['Piano', 'Pop,Ballad,Gospel,Jazz,Classical,Worship', 'acoustic_grand_piano=Grand Piano,bright_acoustic_piano=Bright Piano,electric_grand_piano=Electric Grand,honkytonk_piano=Honky-tonk Piano'],
  ['Electric piano & keys', 'R&B,Neo-soul,Gospel,Lo-fi,Amapiano,Jazz', 'electric_piano_1=Tine Electric Piano,electric_piano_2=FM Electric Piano,clavinet=Clavinet,harpsichord=Harpsichord'],
  ['Organ & accordion', 'Gospel,Reggae,Blues,Rock,Worship', 'drawbar_organ=Drawbar Organ,percussive_organ=Percussive Organ,rock_organ=Rock Organ,church_organ=Church Organ,reed_organ=Reed Organ,accordion=Accordion,harmonica=Harmonica,tango_accordion=Bandoneon'],
  ['Guitar', 'Rock,Pop,Country,Highlife,Blues,Worship', 'acoustic_guitar_nylon=Nylon Guitar,acoustic_guitar_steel=Steel-string Guitar,electric_guitar_jazz=Jazz Guitar,electric_guitar_clean=Clean Electric Guitar,electric_guitar_muted=Muted Guitar,overdriven_guitar=Overdriven Guitar,distortion_guitar=Distortion Guitar,guitar_harmonics=Guitar Harmonics'],
  ['Bass', 'Pop,Funk,R&B,Jazz,Gospel,Reggae', 'acoustic_bass=Upright Bass,electric_bass_finger=Fingered Bass,electric_bass_pick=Picked Bass,fretless_bass=Fretless Bass,slap_bass_1=Slap Bass,slap_bass_2=Pop Slap Bass,synth_bass_1=Analog Bass,synth_bass_2=Rubber Bass'],
  ['Strings', 'Cinematic,Classical,Ballad,Pop,Worship', 'violin=Solo Violin,viola=Solo Viola,cello=Solo Cello,contrabass=Contrabass,tremolo_strings=Tremolo Strings,pizzicato_strings=Pizzicato Strings,orchestral_harp=Harp,string_ensemble_1=String Ensemble,string_ensemble_2=Slow Strings,synth_strings_1=Synth Strings,synth_strings_2=Silk Synth Strings,fiddle=Fiddle'],
  ['Choir & voices', 'Gospel,Worship,Cinematic', 'choir_aahs=Choir Aahs,voice_oohs=Voice Oohs,synth_choir=Synth Choir,lead_6_voice=Voice Lead,pad_4_choir=Choir Pad'],
  ['Brass', 'Jazz,Funk,Salsa,Cinematic,Afrobeats,Highlife', 'trumpet=Trumpet,trombone=Trombone,tuba=Tuba,muted_trumpet=Muted Trumpet,french_horn=French Horn,brass_section=Brass Section,synth_brass_1=Synth Brass,synth_brass_2=Soft Synth Brass,orchestra_hit=Orchestra Hit'],
  ['Woodwind', 'Jazz,Classical,R&B,Afrobeats,Cinematic', 'soprano_sax=Soprano Sax,alto_sax=Alto Sax,tenor_sax=Tenor Sax,baritone_sax=Baritone Sax,oboe=Oboe,english_horn=English Horn,bassoon=Bassoon,clarinet=Clarinet,piccolo=Piccolo,flute=Flute,recorder=Recorder,pan_flute=Pan Flute,blown_bottle=Blown Bottle,shakuhachi=Shakuhachi,whistle=Whistle,ocarina=Ocarina'],
  ['Synth lead', 'EDM,Pop,Trance,Hip-hop,Synthwave', 'lead_1_square=Square Lead,lead_2_sawtooth=Saw Lead,lead_3_calliope=Calliope Lead,lead_4_chiff=Chiff Lead,lead_5_charang=Charang Lead,lead_7_fifths=Fifths Lead,lead_8_bass__lead=Bass and Lead'],
  ['Pad & atmosphere', 'Worship,Ambient,Cinematic,Lo-fi', 'pad_1_new_age=New Age Pad,pad_2_warm=Warm Pad,pad_3_polysynth=Polysynth Pad,pad_5_bowed=Bowed Glass Pad,pad_6_metallic=Metallic Pad,pad_7_halo=Halo Pad,pad_8_sweep=Sweep Pad,fx_1_rain=Rain,fx_2_soundtrack=Soundtrack,fx_3_crystal=Crystal,fx_4_atmosphere=Atmosphere,fx_5_brightness=Brightness,fx_6_goblins=Goblins,fx_7_echoes=Echoes,fx_8_scifi=Sci-fi'],
  ['Mallets & bells', 'Afrobeats,Lo-fi,Jazz,Cinematic,Trap', 'celesta=Celesta,glockenspiel=Glockenspiel,music_box=Music Box,vibraphone=Vibraphone,marimba=Marimba,xylophone=Xylophone,tubular_bells=Tubular Bells,tinkle_bell=Tinkle Bell,kalimba=Kalimba,steel_drums=Steel Drums,agogo=Agogo'],
  ['World', 'World,Afrobeats,Cinematic,Highlife', 'dulcimer=Dulcimer,sitar=Sitar,banjo=Banjo,shamisen=Shamisen,koto=Koto,bagpipe=Bagpipe,shanai=Shehnai'],
  ['Percussion & effects', 'Cinematic,World,Afrobeats,EDM', 'timpani=Timpani,woodblock=Woodblock,taiko_drum=Taiko,melodic_tom=Melodic Tom,synth_drum=Synth Drum,reverse_cymbal=Reverse Cymbal,guitar_fret_noise=Fret Noise,breath_noise=Breath Noise,seashore=Seashore,bird_tweet=Birdsong,telephone_ring=Telephone,helicopter=Helicopter,applause=Applause,gunshot=Gunshot'],
]
type Treat = [name: string, f: (p: SamplePatch) => Partial<SamplePatch>]
const TREAT: Treat[] = [
  ['Natural', () => ({})], ['Warm', () => ({ lp: 2400, color: { rev: 0.12 } })], ['Bright and close', () => ({ hp: 180, color: { drv: 0.12 } })], ['Concert hall', () => ({ r: 0.5, color: { rev: 0.5 } })],
  ['Lo-fi tape', () => ({ lp: 3200, hp: 160, vib: 7, color: { crush: 0.35, drv: 0.2 } })], ['Wide double', () => ({ det: 11, color: { cho: 0.4, rev: 0.1 } })], ['Octave stack', () => ({ layer: 12, color: { rev: 0.14 } })], ['Dream echo', () => ({ a: 0.05, r: 0.9, color: { del: 0.35, rev: 0.4, cho: 0.25 } })],
  ['Swell', () => ({ a: 0.55, r: 1.2, lp: 5200, color: { rev: 0.45 } })], ['Driven', () => ({ hp: 90, color: { drv: 0.6, rev: 0.08 } })], ['Tremolo', () => ({ color: { trem: 0.55, rev: 0.16 } })], ['Short and dry', () => ({ r: 0.05, hp: 120 })],
]

// ───────────────────────── Synth designs ─────────────────────────
const saw = (det = 0, semi = 0, g = 1): Osc => ({ w: 'sawtooth', det, semi, g }), sq = (det = 0, semi = 0, g = 1): Osc => ({ w: 'square', det, semi, g }), sin = (semi = 0, g = 1): Osc => ({ w: 'sine', semi, g }), tri = (semi = 0, g = 1): Osc => ({ w: 'triangle', semi, g })
const y = (osc: Osc[], adsr: [number, number, number, number], x: Partial<SynthPatch> = {}): SynthPatch => ({ k: 'synth', osc, a: adsr[0], d: adsr[1], s: adsr[2], r: adsr[3], ...x })
const pl = (bright: number, damp: number, r: number, x: Partial<PluckPatch> = {}): PluckPatch => ({ k: 'pluck', bright, damp, r, ...x })
const D: [group: string, name: string, genres: string, p: SynthPatch | PluckPatch][] = [
  ['Bass', '808 Sub', 'Trap,Hip-hop,Drill,Amapiano', y([sin()], [0.003, 1.6, 0.25, 0.25], { bend: { from: 12, t: 0.05 }, oct: -1, color: { drv: 0.3 } })],
  ['Bass', 'Log Drum', 'Amapiano,Afrobeats', y([sin(), tri(12, 0.25)], [0.002, 0.42, 0.05, 0.12], { bend: { from: 9, t: 0.045 }, fm: { r: 1, i: 1.6, d: 0.09 }, color: { drv: 0.35 } })],
  ['Bass', 'Drill Slide Bass', 'Drill,Trap', y([sin(), tri(0, 0.3)], [0.004, 1.1, 0.6, 0.15], { bend: { from: -5, t: 0.12 }, oct: -1, color: { drv: 0.45 } })],
  ['Bass', 'Reese Bass', 'Drum and bass,EDM,Dubstep', y([saw(-14), saw(14), saw(0, -12, 0.6)], [0.01, 0.4, 0.85, 0.2], { f: { c: 700, q: 2, key: 0.3 }, lfo: { hz: 0.4, cut: 260 }, color: { drv: 0.3 } })],
  ['Bass', 'Wobble Bass', 'Dubstep,EDM', y([saw(), sq(7, -12, 0.8)], [0.005, 0.3, 0.9, 0.12], { f: { c: 620, q: 7 }, lfo: { hz: 4, cut: 520 }, color: { drv: 0.5 } })],
  ['Bass', 'Acid Bass', 'House,Techno,Trance', y([saw()], [0.003, 0.22, 0.35, 0.08], { f: { c: 320, q: 14, env: 2600, d: 0.16 }, color: { drv: 0.35 } })],
  ['Bass', 'Moody Round Bass', 'Funk,R&B,Synthwave', y([saw(0, 0, 0.7), sq(5, -12, 0.6)], [0.004, 0.3, 0.6, 0.1], { f: { c: 380, q: 3, env: 900, d: 0.2, key: 0.3 } })],
  ['Bass', 'House Organ Bass', 'House,Garage', y([sin(), sin(12, 0.6), sin(19, 0.3)], [0.002, 0.25, 0.4, 0.08], { color: { drv: 0.15 } })],
  ['Bass', 'FM Slap Bass', 'Funk,Synthwave,R&B', y([sin()], [0.002, 0.5, 0.3, 0.1], { fm: { r: 2, i: 5, d: 0.12 } })],
  ['Bass', 'Sub Sine', 'EDM,Hip-hop,Reggae', y([sin()], [0.01, 0.2, 0.95, 0.12])],
  ['Bass', 'Synthwave Pulse Bass', 'Synthwave,Pop', y([sq(), saw(9, 0, 0.6)], [0.003, 0.2, 0.5, 0.07], { f: { c: 520, q: 4, env: 1500, d: 0.14 } })],
  ['Bass', 'Techno Rumble', 'Techno', y([sin(-12), tri(0, 0.5)], [0.01, 0.5, 0.5, 0.3], { noise: 0.04, f: { c: 240, q: 1 }, color: { drv: 0.55, rev: 0.25 } })],
  ['Bass', 'Modelled Finger Bass', 'Funk,Gospel,Reggae,Highlife', pl(0.35, 0.35, 0.12, { body: 0.5 })],
  ['Synth lead', 'Supersaw', 'Trance,EDM,Pop', y([saw(), saw(0, 12, 0.35)], [0.008, 0.3, 0.8, 0.3], { uni: 5, spread: 26, f: { c: 7000, q: 0.7 }, color: { rev: 0.25, del: 0.15 } })],
  ['Synth lead', 'Future Bass Saw', 'EDM,Pop,Future bass', y([saw(), saw(6, 7, 0.4)], [0.02, 0.4, 0.8, 0.25], { uni: 5, spread: 20, f: { c: 2600, q: 1.5, env: 2500, d: 0.3 }, lfo: { hz: 6, amp: 0.35 }, color: { rev: 0.3 } })],
  ['Synth lead', 'Mono Portamento Lead', 'Funk,R&B,Gospel', y([saw(), sq(6, 0, 0.5)], [0.01, 0.2, 0.85, 0.12], { bend: { from: -2, t: 0.07 }, f: { c: 2800, q: 3 }, lfo: { hz: 5.2, pitch: 12 }, color: { del: 0.2 } })],
  ['Synth lead', 'Talk Lead', 'Funk,Gospel,R&B', y([saw(), sq(0, 0, 0.6)], [0.01, 0.2, 0.9, 0.1], { f: { t: 'bandpass', c: 900, q: 4, env: 1100, d: 0.18 }, lfo: { hz: 5, pitch: 14 }, color: { drv: 0.35 } })],
  ['Synth lead', 'Whistle G-funk Lead', 'Hip-hop,R&B', y([sin(12), tri(12, 0.3)], [0.03, 0.2, 0.9, 0.15], { bend: { from: -3, t: 0.09 }, lfo: { hz: 5.5, pitch: 18 }, color: { del: 0.2, rev: 0.15 } })],
  ['Synth lead', 'Chip Square', 'Game,Hyperpop', y([sq()], [0.001, 0.1, 0.6, 0.04], { color: { crush: 0.25 } })],
  ['Synth lead', 'Hoover', 'Rave,Techno,EDM', y([saw(-18), saw(18), sq(0, -12, 0.7)], [0.02, 0.3, 0.9, 0.3], { bend: { from: -7, t: 0.14 }, uni: 3, spread: 30, f: { c: 3800, q: 2 }, color: { cho: 0.5 } })],
  ['Synth lead', 'Screamer', 'Rock,Dubstep,EDM', y([saw(), sq(0, 12, 0.6)], [0.005, 0.2, 0.9, 0.1], { f: { c: 4200, q: 6, env: 2000, d: 0.3 }, lfo: { hz: 6, pitch: 20 }, color: { drv: 0.8, del: 0.15 } })],
  ['Synth lead', 'Hyperpop Glass Lead', 'Hyperpop,Pop', y([sq(0, 0, 0.6), saw(8, 12, 0.5)], [0.002, 0.15, 0.7, 0.1], { uni: 3, spread: 14, fm: { r: 3, i: 1.2, d: 0.2 }, color: { crush: 0.2, rev: 0.2 } })],
  ['Synth lead', 'Theremin', 'Cinematic,Ambient', y([sin()], [0.15, 0.2, 1, 0.3], { bend: { from: -1, t: 0.2 }, lfo: { hz: 5.8, pitch: 30 }, color: { rev: 0.45 } })],
  ['Pluck & arp', 'Trance Pluck', 'Trance,EDM', y([saw(), saw(9)], [0.002, 0.22, 0, 0.2], { uni: 3, spread: 18, f: { c: 600, q: 2, env: 6000, d: 0.13 }, color: { del: 0.35, rev: 0.25 } })],
  ['Pluck & arp', 'Afro Pluck', 'Afrobeats,Afro-house,Amapiano', y([tri(), sin(12, 0.5)], [0.002, 0.28, 0, 0.2], { fm: { r: 3, i: 1.4, d: 0.06 }, color: { del: 0.22, rev: 0.18 } })],
  ['Pluck & arp', 'Tropical Marimba Pluck', 'Tropical house,Pop,Afrobeats', y([sin(), sin(24, 0.25)], [0.001, 0.3, 0, 0.25], { fm: { r: 4, i: 1.2, d: 0.04 }, color: { rev: 0.25 } })],
  ['Pluck & arp', 'Synthwave Arp', 'Synthwave,Pop', y([sq(), saw(7, 0, 0.6)], [0.002, 0.18, 0.1, 0.12], { f: { c: 900, q: 5, env: 3200, d: 0.12 }, color: { del: 0.3, cho: 0.3 } })],
  ['Pluck & arp', 'Bubble Pluck', 'Lo-fi,Pop,House', y([sin()], [0.002, 0.16, 0, 0.1], { bend: { from: -8, t: 0.03 }, color: { del: 0.25 } })],
  ['Pluck & arp', 'Deep House Stab', 'House,Garage', y([saw(), sq(6, 0, 0.5)], [0.002, 0.3, 0, 0.15], { uni: 3, spread: 12, f: { c: 1200, q: 3, env: 2200, d: 0.14 }, color: { rev: 0.3, del: 0.2 } })],
  ['Pluck & arp', 'Dub Chord', 'Techno,Reggae,Ambient', y([saw(), saw(-8)], [0.004, 0.25, 0.05, 0.3], { f: { t: 'bandpass', c: 1100, q: 2.5, env: 900, d: 0.18 }, color: { del: 0.6, rev: 0.4 } })],
  ['Pluck & arp', 'Glass Pluck', 'Trap,Cinematic,R&B', y([sin()], [0.001, 0.6, 0, 0.5], { fm: { r: 3.5, i: 2.2, d: 0.3 }, color: { rev: 0.4, del: 0.2 } })],
  ['Pad & atmosphere', 'Analog Warm Pad', 'Worship,Ambient,Synthwave', y([saw(-8), saw(8), tri(-12, 0.5)], [0.7, 0.8, 0.85, 1.6], { uni: 3, spread: 14, f: { c: 1400, q: 0.8 }, lfo: { hz: 0.2, cut: 350 }, color: { cho: 0.4, rev: 0.45 } })],
  ['Pad & atmosphere', 'Heaven Shimmer', 'Worship,Ambient', y([saw(0, 0, 0.5), sin(12, 0.7), sin(24, 0.35), sin(19, 0.2)], [1.1, 1, 0.9, 2.4], { uni: 3, spread: 10, f: { c: 3200, q: 0.6 }, color: { rev: 0.8, del: 0.3, cho: 0.3 } })],
  ['Pad & atmosphere', 'Dark Drone', 'Cinematic,Techno,Trap', y([saw(-10, -12), saw(10, -12), sin(0, 0.5)], [1.4, 1, 0.9, 2.5], { f: { c: 480, q: 2 }, lfo: { hz: 0.12, cut: 220 }, color: { rev: 0.6, drv: 0.25 } })],
  ['Pad & atmosphere', 'Glass Pad', 'Ambient,R&B,Lo-fi', y([sin(), sin(12, 0.4)], [0.5, 1, 0.8, 1.8], { fm: { r: 2, i: 0.9, d: 2 }, color: { cho: 0.5, rev: 0.55 } })],
  ['Pad & atmosphere', 'Juno Strings', 'Synthwave,Pop,R&B', y([saw(-6), saw(6)], [0.25, 0.5, 0.85, 0.9], { uni: 3, spread: 16, f: { c: 2800, q: 0.7 }, color: { cho: 0.7, rev: 0.3 } })],
  ['Pad & atmosphere', 'Breathing Sidechain Pad', 'House,EDM,Lo-fi', y([saw(), saw(9, 7, 0.4)], [0.1, 0.4, 0.9, 0.6], { uni: 3, spread: 18, f: { c: 2200, q: 1 }, lfo: { hz: 2, amp: 0.7 }, color: { rev: 0.35 } })],
  ['Pad & atmosphere', 'Vox Formant Pad', 'Worship,Cinematic,R&B', y([saw(-5), saw(5)], [0.4, 0.6, 0.9, 1.3], { uni: 3, spread: 12, f: { t: 'bandpass', c: 820, q: 2.2 }, lfo: { hz: 4.6, pitch: 6 }, color: { rev: 0.6, cho: 0.5 } })],
  ['Pad & atmosphere', 'Wind and Air', 'Ambient,Cinematic', y([sin(12, 0.3)], [1, 1, 0.9, 2], { noise: 0.5, f: { t: 'bandpass', c: 1500, q: 5, key: 0.8 }, lfo: { hz: 0.15, cut: 500 }, color: { rev: 0.7 } })],
  ['Electric piano & keys', 'DX Ballad Keys', 'Ballad,R&B,Gospel,Worship', y([sin(), sin(0, 0.5)], [0.002, 1.8, 0.12, 0.4], { fm: { r: 14, i: 1.1, d: 0.12 }, color: { cho: 0.45, rev: 0.2 } })],
  ['Electric piano & keys', 'Neo-soul Suitcase', 'Neo-soul,R&B,Lo-fi,Jazz', y([sin(), tri(0, 0.35)], [0.003, 1.5, 0.15, 0.3], { fm: { r: 1, i: 1.5, d: 0.4 }, color: { trem: 0.45, cho: 0.2, drv: 0.15 } })],
  ['Electric piano & keys', 'Reed Electric Piano', 'Rock,Blues,Jazz,Gospel', y([tri(), sq(0, 0, 0.12)], [0.002, 1.1, 0.15, 0.2], { fm: { r: 2, i: 1, d: 0.15 }, color: { trem: 0.35, drv: 0.35 } })],
  ['Electric piano & keys', 'House M-Piano', 'House,Garage,EDM', y([tri(), saw(0, 12, 0.18), sin(24, 0.14)], [0.001, 0.7, 0.05, 0.15], { fm: { r: 3, i: 0.9, d: 0.06 }, f: { c: 5200 }, color: { rev: 0.2 } })],
  ['Electric piano & keys', 'Toy Synth Keys', 'Lo-fi,Hyperpop', y([sq(0, 0, 0.5), sin(12, 0.4)], [0.001, 0.5, 0.1, 0.15], { color: { crush: 0.35 } })],
  ['Organ & accordion', 'Gospel Full Drawbars', 'Gospel,Blues,Funk', y([sin(-12, 0.8), sin(), sin(7, 0.7), sin(12, 0.7), sin(19, 0.4), sin(24, 0.35)], [0.004, 0.1, 1, 0.06], { lfo: { hz: 6.6, pitch: 7, amp: 0.15 }, color: { drv: 0.35, cho: 0.35, rev: 0.15 } })],
  ['Organ & accordion', 'Jazz Percussion Organ', 'Jazz,Gospel,Soul', y([sin(-12, 0.8), sin(), sin(7, 0.8)], [0.003, 0.1, 1, 0.05], { fm: { r: 3, i: 0.9, d: 0.08 }, color: { cho: 0.3, rev: 0.12 } })],
  ['Organ & accordion', 'Reggae Bubble Organ', 'Reggae,Ska', y([sin(), sin(12, 0.6), sin(19, 0.3)], [0.002, 0.12, 0.5, 0.04], { color: { drv: 0.15 } })],
  ['Organ & accordion', 'Combo Transistor Organ', 'Rock,Ska,Surf', y([sq(0, 0, 0.5), sq(0, 12, 0.35), sq(0, 24, 0.15)], [0.003, 0.1, 1, 0.04], { f: { c: 3800 }, lfo: { hz: 6.2, pitch: 9 } })],
  ['Brass', 'Synth Brass Stack', 'Synthwave,Pop,Funk', y([saw(-7), saw(7)], [0.04, 0.3, 0.8, 0.2], { uni: 3, spread: 12, f: { c: 900, q: 1.2, env: 3000, d: 0.35 }, color: { cho: 0.3, rev: 0.2 } })],
  ['Brass', 'Trap Brass', 'Trap,Drill,Hip-hop', y([saw(-9), saw(9), sq(0, -12, 0.5)], [0.02, 0.35, 0.6, 0.18], { uni: 3, spread: 16, f: { c: 1400, q: 1, env: 2200, d: 0.25 }, color: { drv: 0.4, rev: 0.25 } })],
  ['Brass', 'Cinematic Braam', 'Cinematic', y([saw(-16, -12), saw(16, -12), saw(0, 0, 0.6), sq(0, -24, 0.5)], [0.05, 1.2, 0.7, 1.8], { uni: 3, spread: 22, f: { c: 500, q: 1, env: 1600, d: 1.1 }, color: { drv: 0.75, rev: 0.6 } })],
  ['Mallets & bells', 'Trap Bell', 'Trap,Drill,R&B', y([sin()], [0.001, 1.3, 0, 0.9], { fm: { r: 1.41, i: 3, d: 0.5 }, color: { rev: 0.35, del: 0.2 } })],
  ['Mallets & bells', 'Crystal Bell', 'Worship,Ambient,Pop', y([sin(), sin(24, 0.3)], [0.001, 1.6, 0, 1.2], { fm: { r: 3.53, i: 1.6, d: 0.7 }, color: { rev: 0.5 } })],
  ['Mallets & bells', 'Modelled Kalimba', 'Afrobeats,Lo-fi,World', pl(0.55, 0.55, 0.5, { body: 0.7, oct: 1, color: { rev: 0.2 } })],
  ['Mallets & bells', 'Gamelan', 'World,Cinematic', y([sin(), sin(0.35, 0.6)], [0.001, 1.9, 0, 1], { fm: { r: 2.76, i: 2.1, d: 0.6 }, color: { rev: 0.4 } })],
  ['Guitar', 'Modelled Nylon', 'Bossa nova,Pop,Lo-fi', pl(0.45, 0.25, 0.25, { body: 0.6, color: { rev: 0.15 } })],
  ['Guitar', 'Modelled Steel', 'Country,Worship,Pop', pl(0.85, 0.12, 0.3, { body: 0.4, det: 4, color: { rev: 0.15 } })],
  ['Guitar', 'Highlife Clean', 'Highlife,Afrobeats,Soukous', pl(0.9, 0.28, 0.12, { body: 0.2, color: { cho: 0.3, del: 0.18 } })],
  ['Guitar', 'Palm-wine Guitar', 'Highlife,World', pl(0.6, 0.38, 0.15, { body: 0.7, color: { rev: 0.2 } })],
  ['Guitar', 'Crunch Power Guitar', 'Rock,Metal', pl(0.95, 0.06, 0.15, { body: 0.3, det: 8, color: { drv: 0.9, lp: 5200 } })],
  ['Guitar', 'Ambient Swell Guitar', 'Worship,Ambient', pl(0.7, 0.06, 1.2, { a: 0.5, det: 6, color: { rev: 0.7, del: 0.45, cho: 0.3 } })],
  ['World', 'Modelled Kora', 'World,Afrobeats,Ambient', pl(0.75, 0.22, 0.6, { body: 0.8, color: { rev: 0.25 } })],
  ['World', 'Modelled Oud', 'World,Cinematic', pl(0.5, 0.42, 0.2, { body: 0.8, det: 5 })],
  ['World', 'Modelled Ngoni', 'World,Blues', pl(0.65, 0.5, 0.1, { body: 0.9 })],
  ['Strings', 'Disco Synth Strings', 'Disco,Funk,House', y([saw(-9), saw(9), saw(0, 12, 0.5)], [0.07, 0.3, 0.9, 0.35], { uni: 3, spread: 14, f: { c: 5200 }, color: { cho: 0.5, rev: 0.3 } })],
  ['Strings', 'Drill Staccato Strings', 'Drill,Trap,Cinematic', y([saw(-5), saw(5)], [0.012, 0.2, 0.05, 0.12], { uni: 3, spread: 12, f: { c: 3400, q: 0.8 }, color: { rev: 0.3 } })],
  ['Percussion & effects', 'Riser', 'EDM,Cinematic,Trance', y([saw(-10), saw(10)], [1.8, 0.5, 1, 0.4], { noise: 0.4, bend: { from: -24, t: 3 }, uni: 3, spread: 24, f: { c: 2600, q: 2 }, color: { rev: 0.5 } })],
  ['Percussion & effects', 'Sub Drop', 'Trap,Dubstep,Cinematic', y([sin()], [0.005, 2.2, 0, 0.4], { bend: { from: 30, t: 1.4 }, oct: -1, color: { drv: 0.3 } })],
  ['Percussion & effects', 'Laser Zap', 'EDM,Game,Dancehall', y([sq(0, 0, 0.6), saw()], [0.001, 0.25, 0, 0.1], { bend: { from: 36, t: 0.18 }, color: { del: 0.3 } })],
]
type Char = [name: string, f: (p: SynthPatch) => SynthPatch]
const col = (p: SynthPatch, c: Color): SynthPatch => ({ ...p, color: { ...p.color, ...c } }), cut = (p: SynthPatch, k: number): SynthPatch => ({ ...p, f: { ...(p.f ?? { c: 9000 }), c: Math.min(16000, (p.f?.c ?? 9000) * k) } })
const CHAR: Char[] = [
  ['Original', p => p], ['Dark', p => cut(p, 0.4)], ['Bright', p => ({ ...cut(p, 2.2), osc: [...p.osc, { ...p.osc[0], semi: (p.osc[0].semi ?? 0) + 12, g: 0.25 }] })],
  ['Wide', p => col({ ...p, uni: Math.max(3, p.uni ?? 1), spread: Math.max(18, (p.spread ?? 0) * 1.5) }, { cho: 0.5 })], ['Tight', p => ({ ...p, a: Math.min(p.a, 0.004), d: p.d * 0.5, r: Math.min(0.08, p.r), color: { ...p.color, rev: 0, del: 0 } })],
  ['Long', p => col({ ...p, d: p.d * 2, s: Math.min(1, p.s + 0.15), r: p.r * 3 + 0.4 }, { rev: 0.5 })], ['Gritty', p => col(p, { drv: 0.8 })], ['Soft attack', p => ({ ...cut(p, 0.75), a: p.a + 0.18 })],
  ['Octave deep', p => ({ ...p, osc: [...p.osc, { w: 'sine', semi: -12, g: 0.8 }] })], ['Fifth stack', p => ({ ...p, osc: [...p.osc, { ...p.osc[0], semi: (p.osc[0].semi ?? 0) + 7, g: 0.55 }] })],
  ['Vibrato', p => ({ ...p, lfo: { ...(p.lfo ?? { hz: 5.4 }), hz: p.lfo?.pitch ? p.lfo.hz * 1.15 : p.lfo?.hz ?? 5.4, pitch: (p.lfo?.pitch ?? 0) + 16 } })], ['Pulsing', p => ({ ...p, lfo: { ...(p.lfo ?? { hz: 4 }), hz: 4, amp: 0.75 } })],
  ['Lo-fi', p => col(cut(p, 0.6), { crush: 0.5, hp: 180 })], ['Space', p => col(p, { rev: 0.85, del: 0.4 })], ['Resonant', p => ({ ...p, f: { ...(p.f ?? { c: 2400 }), q: (p.f?.q ?? 1) + 8 } })], ['Airy', p => ({ ...p, noise: (p.noise ?? 0) + 0.14 })],
]
const PCHAR: [string, (p: PluckPatch) => PluckPatch][] = [
  ['Original', p => p], ['Dark', p => ({ ...p, bright: p.bright * 0.5 })], ['Bright', p => ({ ...p, bright: Math.min(1, p.bright + 0.3), body: (p.body ?? 0) * 0.5 })], ['Muted', p => ({ ...p, damp: Math.min(0.9, p.damp + 0.35), r: 0.05 })],
  ['Ringing', p => ({ ...p, damp: p.damp * 0.3, r: p.r + 0.8 })], ['Twelve-string', p => ({ ...p, det: 12, color: { ...p.color, cho: 0.5 } })], ['Octave up', p => ({ ...p, oct: (p.oct ?? 0) + 1 })], ['Driven', p => ({ ...p, color: { ...p.color, drv: 0.75 } })],
  ['Space', p => ({ ...p, color: { ...p.color, rev: 0.7, del: 0.4 } })], ['Lo-fi', p => ({ ...p, color: { ...p.color, crush: 0.45, lp: 3200 } })], ['Woody', p => ({ ...p, body: 1, bright: p.bright * 0.8 })], ['Swell', p => ({ ...p, a: 0.35, r: p.r + 0.5 })],
]

// ───────────────────────── Drum kits ─────────────────────────
const dk = (k: [number, number, number, number, number], s: [number, number, number, number], h: [number, number, number], x: Partial<DrumPatch> = {}): DrumPatch => ({ k: 'drum', kick: { f: k[0], sweep: k[1], d: k[2], click: k[3], drive: k[4] }, snare: { f: s[0], tone: s[1], d: s[2], snap: s[3] }, hat: { c: h[0], d: h[1], metal: h[2] }, clap: { d: 0.16, c: 1500 }, tom: { f: 110, d: 0.3 }, perc: { f: 420, d: 0.12 }, ...x })
const KITS: [string, string, DrumPatch][] = [
  ['Pop Studio Kit', 'Pop,Ballad', dk([52, 90, 0.26, 0.5, 0.15], [190, 0.5, 0.18, 0.7], [7500, 0.05, 0.5], { color: { rev: 0.1 } })], ['808 Trap Kit', 'Trap,Hip-hop', dk([42, 130, 0.9, 0.25, 0.3], [200, 0.35, 0.16, 0.9], [9500, 0.035, 0.8])], ['909 House Kit', 'House,Techno', dk([50, 160, 0.32, 0.7, 0.3], [210, 0.4, 0.2, 0.9], [8200, 0.06, 0.9])],
  ['Afrobeats Kit', 'Afrobeats', dk([56, 80, 0.22, 0.4, 0.2], [260, 0.7, 0.1, 0.5], [8800, 0.04, 0.5], { perc: { f: 520, d: 0.14 }, tom: { f: 160, d: 0.22 } })], ['Amapiano Kit', 'Amapiano', dk([50, 70, 0.24, 0.3, 0.15], [300, 0.8, 0.08, 0.45], [9200, 0.045, 0.4], { perc: { f: 620, d: 0.1 } })], ['Highlife Kit', 'Highlife', dk([62, 60, 0.18, 0.45, 0.1], [240, 0.6, 0.12, 0.6], [7800, 0.05, 0.5], { perc: { f: 700, d: 0.16 } })],
  ['Gospel Live Kit', 'Gospel,Worship', dk([55, 95, 0.24, 0.65, 0.2], [185, 0.6, 0.24, 0.85], [7000, 0.055, 0.6], { color: { rev: 0.18 } })], ['Jazz Brush Kit', 'Jazz,Bossa nova', dk([68, 40, 0.2, 0.2, 0], [220, 0.2, 0.22, 0.35], [6200, 0.08, 0.35], { color: { rev: 0.2 } })], ['Vintage Soul Kit', 'R&B,Soul,Funk', dk([64, 60, 0.18, 0.4, 0.25], [215, 0.65, 0.13, 0.65], [6600, 0.05, 0.45], { color: { crush: 0.12 } })],
  ['Lo-fi Dust Kit', 'Lo-fi,Hip-hop', dk([58, 60, 0.2, 0.3, 0.4], [195, 0.5, 0.15, 0.5], [5200, 0.05, 0.3], { color: { crush: 0.45, lp: 6000 } })], ['Boom Bap Kit', 'Hip-hop', dk([60, 85, 0.22, 0.6, 0.45], [205, 0.6, 0.16, 0.8], [6900, 0.045, 0.5], { color: { crush: 0.2 } })], ['UK Drill Kit', 'Drill', dk([44, 140, 0.55, 0.45, 0.4], [230, 0.4, 0.13, 0.95], [9800, 0.03, 0.85])],
  ['Arena Rock Kit', 'Rock', dk([54, 110, 0.3, 0.8, 0.35], [175, 0.6, 0.3, 0.9], [6800, 0.07, 0.7], { color: { rev: 0.3 } })], ['Metal Kit', 'Metal', dk([58, 140, 0.16, 1, 0.5], [200, 0.55, 0.18, 1], [7600, 0.05, 0.9], { color: { drv: 0.2 } })], ['Reggae One-drop Kit', 'Reggae,Ska', dk([60, 50, 0.24, 0.3, 0.1], [320, 0.85, 0.1, 0.5], [7200, 0.05, 0.4], { color: { del: 0.15 } })],
  ['Dancehall Kit', 'Dancehall', dk([54, 120, 0.3, 0.6, 0.35], [280, 0.7, 0.12, 0.85], [8600, 0.04, 0.6])], ['Funk Tight Kit', 'Funk', dk([66, 75, 0.15, 0.6, 0.15], [235, 0.65, 0.1, 0.8], [7600, 0.035, 0.6])], ['Country Train Kit', 'Country', dk([62, 65, 0.18, 0.45, 0.05], [210, 0.45, 0.14, 0.6], [6800, 0.05, 0.5], { color: { rev: 0.12 } })],
  ['Latin Percussion Kit', 'Salsa,Latin', dk([66, 55, 0.2, 0.3, 0.05], [340, 0.85, 0.12, 0.6], [7400, 0.05, 0.5], { perc: { f: 560, d: 0.2 }, tom: { f: 210, d: 0.24 } })], ['Synthwave Gated Kit', 'Synthwave', dk([50, 120, 0.3, 0.5, 0.25], [180, 0.5, 0.32, 0.95], [8000, 0.05, 0.7], { color: { rev: 0.4 } })], ['Techno Warehouse Kit', 'Techno', dk([46, 180, 0.42, 0.7, 0.7], [240, 0.3, 0.14, 0.9], [8800, 0.06, 1], { color: { drv: 0.25 } })],
  ['Dubstep Kit', 'Dubstep,EDM', dk([48, 170, 0.34, 0.9, 0.6], [190, 0.7, 0.26, 1], [8400, 0.05, 0.9], { color: { rev: 0.15 } })], ['Drum and Bass Kit', 'Drum and bass', dk([62, 120, 0.15, 0.8, 0.35], [225, 0.6, 0.15, 1], [8200, 0.045, 0.7])], ['Cinematic Thunder Kit', 'Cinematic', dk([38, 90, 0.9, 0.35, 0.5], [120, 0.7, 0.5, 0.5], [5400, 0.14, 0.6], { tom: { f: 70, d: 0.8 }, color: { rev: 0.6 } })],
  ['Chiptune Kit', 'Game,Hyperpop', dk([70, 200, 0.14, 0.2, 0.3], [330, 0.2, 0.12, 1], [9000, 0.03, 0.2], { color: { crush: 0.7 } })], ['Afro-house Kit', 'Afro-house,House', dk([52, 110, 0.28, 0.5, 0.2], [310, 0.75, 0.1, 0.55], [8600, 0.05, 0.5], { perc: { f: 480, d: 0.18 }, tom: { f: 140, d: 0.3 } })],
]
const sc = <T extends object>(o: T, m: Partial<Record<keyof T, number>>): T => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, (v as number) * (m[k as keyof T] ?? 1)])) as T
const DCHAR: [string, (p: DrumPatch) => DrumPatch][] = [
  ['Original', p => p], ['Tight', p => ({ ...p, kick: sc(p.kick, { d: 0.6 }), snare: sc(p.snare, { d: 0.6 }), hat: sc(p.hat, { d: 0.7 }), tom: sc(p.tom, { d: 0.6 }) })], ['Big room', p => ({ ...p, snare: sc(p.snare, { d: 1.3 }), color: { ...p.color, rev: 0.5 } })], ['Deep', p => ({ ...p, kick: sc(p.kick, { f: 0.84, d: 1.4 }), snare: sc(p.snare, { f: 0.84 }), tom: sc(p.tom, { f: 0.8 }) })],
  ['Snappy', p => ({ ...p, kick: sc(p.kick, { f: 1.12, click: 1.7 }), snare: sc(p.snare, { f: 1.15, snap: 1.2 }), hat: sc(p.hat, { c: 1.12 }) })], ['Crushed', p => ({ ...p, color: { ...p.color, crush: 0.6 } })], ['Driven', p => ({ ...p, kick: sc(p.kick, { drive: 2 }), color: { ...p.color, drv: 0.55 } })], ['Dusty', p => ({ ...p, hat: sc(p.hat, { c: 0.8 }), color: { ...p.color, lp: 5200, crush: 0.25 } })],
  ['Dub echo', p => ({ ...p, color: { ...p.color, del: 0.35, rev: 0.25 } })], ['Long tails', p => ({ ...p, kick: sc(p.kick, { d: 1.6 }), hat: sc(p.hat, { d: 1.8 }), tom: sc(p.tom, { d: 1.7 }), perc: sc(p.perc, { d: 1.8 }) })],
]
/** Drum rows, top to bottom, on standard MIDI drum notes. */
export const PADS: [number, string][] = [[49, 'Crash'], [51, 'Ride'], [46, 'Open hat'], [42, 'Closed hat'], [70, 'Shaker'], [54, 'Tambourine'], [56, 'Cowbell'], [63, 'High conga'], [64, 'Low conga'], [50, 'High tom'], [47, 'Mid tom'], [43, 'Low tom'], [39, 'Clap'], [37, 'Rim'], [38, 'Snare'], [36, 'Kick']]

// ───────────────────────── Catalogue ─────────────────────────
const patches = new Map<string, Patch>()
export const SOUNDS: Sound[] = []
const slug = (s: string) => s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-')
function add<P extends Patch>(name: string, group: string, genres: string, engine: Sound['engine'], p: P, vars: [string, (p: P) => P][], key = slug(name)) {
  const seen = new Set<string>(), variations: Sound['variations'] = []
  for (const [v, f] of vars) {
    const q = f(p), j = JSON.stringify(q)
    if (seen.has(j)) continue // a variation that changes nothing isn't a variation
    seen.add(j)
    const id = `${key}.${slug(v)}`
    patches.set(id, LEVELS[key] ? { ...q, lvl: LEVELS[key] } as Patch : q); variations.push({ id, name: v })
  }
  SOUNDS.push({ id: key, name, group, genres: genres.split(','), engine, variations })
}
add<SamplePatch>('Concert Grand (built in)', 'Piano', 'Pop,Ballad,Gospel,Jazz,Classical,Worship', 'Sampled', { k: 'sample', bank: 'local', inst: 'grand' }, TREAT.map(([n, f]) => [n, p => ({ ...p, ...f(p) })]), 'local-grand')
for (const [group, genres, list] of S) for (const item of list.split(',')) {
  const [inst, name] = item.split('=')
  for (const bank of Object.keys(BANKS)) add<SamplePatch>(`${name} (${BANKS[bank]})`, group, genres, 'Sampled', { k: 'sample', bank, inst }, TREAT.map(([n, f]) => [n, p => ({ ...p, ...f(p) })]), `${bank}-${inst}`)
}
for (const [group, name, genres, p] of D) if (p.k === 'synth') add(name, group, genres, 'Synth', p, CHAR); else add(name, group, genres, 'String model', p, PCHAR)
add<KitPatch>('Recorded Live Kit', 'Drum kits', 'Gospel,Worship,Pop,Rock,Jazz,Highlife,Afrobeats,Funk,R&B', 'Recorded drums', { k: 'kit', color: { rev: 0.08 } }, [
  ['Original', p => p], ['Tight and dry', p => ({ ...p, d: 0.45, color: {} })], ['Church hall', p => ({ ...p, color: { rev: 0.45 } })], ['Arena', p => ({ ...p, tune: -1, color: { rev: 0.6, drv: 0.15 } })], ['Deep tuned', p => ({ ...p, tune: -3 })], ['High tuned', p => ({ ...p, tune: 3, d: 0.8 })],
  ['Jazz club', p => ({ ...p, tune: 2, lp: 9000, color: { rev: 0.2 } })], ['Vintage', p => ({ ...p, lp: 5200, color: { drv: 0.25 } })], ['Driven rock', p => ({ ...p, color: { drv: 0.5, rev: 0.2 } })], ['Lo-fi', p => ({ ...p, lp: 6500, d: 0.7, color: { crush: 0.4 } })], ['Gated eighties', p => ({ ...p, d: 0.55, color: { rev: 0.5, drv: 0.2 } })],
], 'recorded-live-kit')
for (const [name, genres, p] of KITS) add(name, 'Drum kits', genres, 'Drum synth', p, DCHAR)

export const isKit = (s: Sound) => s.group === 'Drum kits'
/** Put a SoundFont's instruments in the library. Percussion banks (128) join the drum kits. */
export function addFont(f: { id: string; name: string; presets: { name: string; bank: number; prog: number }[] }) {
  dropFont(f.id)
  for (const p of f.presets) { const key = `sf-${f.id}-${p.bank}-${p.prog}`, id = key + '.original'; patches.set(id, { k: 'font', file: f.id, bank: p.bank, prog: p.prog }); SOUNDS.push({ id: key, name: `${p.name} (${f.name})`, group: p.bank === 128 ? 'Drum kits' : 'Your SoundFonts', genres: [], engine: 'SoundFont', variations: [{ id, name: 'Original' }] }) }
}
export function dropFont(id: string) { for (let i = SOUNDS.length - 1; i >= 0; i--) if (SOUNDS[i].id.startsWith(`sf-${id}-`)) { SOUNDS[i].variations.forEach(v => patches.delete(v.id)); SOUNDS.splice(i, 1) } }

export const GROUPS = [...new Set(SOUNDS.map(s => s.group)), 'Your SoundFonts']
export const GENRES = [...new Set(SOUNDS.flatMap(s => s.genres))].sort()
export const TONES = patches.size
export const patchOf = (id: string): Patch => patches.get(id) ?? patches.get('analog-warm-pad.original')!
export const soundOf = (id: string) => SOUNDS.find(s => s.variations.some(v => v.id === id))
export const soundName = (id: string) => { const s = soundOf(id), v = s?.variations.find(x => x.id === id); return s ? s.name + (v && v.name !== 'Original' && v.name !== 'Natural' ? `, ${v.name.toLowerCase()}` : '') : 'Unknown sound' }
