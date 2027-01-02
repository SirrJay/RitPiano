# RitPiano

Learn piano and gospel keyboard from first note to professional, in any key. Play along with the chords of any song, play a virtual drum kit, make beats, and record in a full studio.

Try it in the browser: **https://sirrjay.github.io/RitPiano/**

## Run it

Download the app from the [latest release](https://github.com/SirrJay/RitPiano/releases/latest).

| Device | File | First time you open it |
|---|---|---|
| Windows | `RitPiano-Setup` (or `RitPiano-Portable`, no install) | Choose **More info**, then **Run anyway** |
| Mac with Apple chip | `RitPiano-Mac-arm64` | Open it once, then System Settings > Privacy & Security > **Open Anyway** |
| Mac with Intel chip | `RitPiano-Mac-x64` | Same as above |
| Android 8 or later | `RitPiano-Android.apk` | Allow installing from your browser when asked |

Android versions before 1.1.1 must be uninstalled once; later updates install over the top. The warnings appear because the apps aren't signed with paid developer certificates yet. iPhone and iPad need a Mac with Xcode: `npm run ios`.

## Build it

`npm ci`, then `npm run dev` for the browser or `npm run desktop` for the desktop app. To publish a new version, change `version` in `package.json`, raise `versionCode` and `versionName` in `android/app/build.gradle`, then push a matching tag such as `v1.0.1`. GitHub builds, checks and releases every platform.

## Song sources

| Source | What you get |
|---|---|
| Your files | MP3, M4A, WAV, OGG, FLAC, MP4, WEBM, MOV; MIDI opens as falling notes |
| Audius | Full songs from independent artists |
| Internet Archive | Live and historic recordings |
| Apple previews | 30 seconds of well-known songs |
| YouTube | The video plays in the app, which listens once and then saves the chords |

YouTube doesn't let apps download audio, so RitPiano listens to playback and keeps only the chords. Searches go through public Piped and Invidious services, which can be slow or offline at times. To search YouTube directly, add a free YouTube Data API v3 key in Settings. The desktop and phone apps can also open YouTube itself to choose a video.

## Learning

- **Lessons** from first notes to advanced, with bookmarks, achievements, adjustable demonstration speed and feedback on wrong notes
- **Gospel and worship academy**: African, Ghanaian and Nigerian styles, passing chords, walk-ups, bass runs, modulation and playing for a service, plus six courses
- **Technique**: posture, finger numbers, animated hand demonstrations, scale and chord fingering, legato, staccato and pedalling
- **Rhythm trainer**: metronome, tap tempo, clap-along, rhythm recognition, swing and triplets, timing scores and your own rhythms
- **Theory and ear training**: scales, intervals, circle of fifths, key signatures and harmony
- **Chords and progressions**: a chord library and progressions in every key
- **Sheet music**: reading lessons, sight-reading, playback that follows the notes, MusicXML import and export, printing. PDF files can be viewed but not played
- **Practice library**: search by title, level, key or style; loop, slow down, transpose, practise one hand, and get a score

Video lessons are found on YouTube. RitPiano has no filmed lessons of its own.

## Playing and recording

- On-screen piano with 25 to 88 keys, three pedals, labels and note colours
- Sound library with ready-made presets, layers, splits, effects and SoundFont (`.sf2`) files
- Recorder for MIDI and audio, with backing tracks, trimming, comparison, and WAV, MP3 and MIDI export
- Drum kit sampled from a real one, playable by touch, computer keys or an electronic kit over MIDI, with loops, a beat maker and export
- MIDI in and out over USB, and over Bluetooth where the device supports it. iPhone and iPad don't allow MIDI in web-based apps

## Studio

- Records MIDI keyboards, the on-screen piano, computer keys, microphones and audio interfaces, with count-in, loop takes and timing correction
- Arranger, piano roll, drum grid, mixer with groups and ducking, automation for volume, pan, filter and reverb, song parts, undo, and automatic saving on the device
- 5,950 tones from 481 instruments, searchable by family and genre
- 21 effect plugins with presets and ready-made chains, plus an arpeggiator, one-finger chords and scale lock
- A chord track that guides the piano roll, bends recorded notes to fit, and drives an automatic band in 21 styles
- Key Tune, a pitch corrector that follows the project's key; singing to notes; chord detection on any recording
- Open any analysed song in the studio with its chords and tempo lined up
- Exports WAV or MP3 mixes finished to a chosen loudness, separate tracks, MIDI and project files

The plugins are built in. Third-party VST and AU plugins can't be loaded, but RitPiano can send MIDI to a program that hosts them. Sampled instruments download the first time you use them (1 to 4 MB each) and then work offline; the synths and drum kits always do.

## Code map

- `src/analysis/dsp.ts` chord, beat, key and pitch recognition
- `src/music/` theory, lessons, styles, pieces, MIDI files
- `src/audio/` piano, band, playback, MIDI and microphone input
- `public/worklets.js` pitch and tempo shifting
- `src/drums/` drum kit, loops and beat maker; `src/notation/` sheet music
- `src/studio/` studio: `sounds.ts` catalogue, `synth.ts` instruments, `fx.ts` plugins, `engine.ts` mixer, recording and export, `model.ts` projects, `ui/` panels
- `src/views/` screens, `src/ui/` shared components
- `electron/` desktop shell, `android/` and `ios/` mobile projects

`npm test` checks recognition accuracy on generated songs, every lesson in all 24 keys, every piece, pitch shifting, the studio's editing tools, and the automatic band in every style.

The learning piano: Salamander Grand Piano by Alexander Holm, CC BY 3.0. They use a `.pno` extension because download managers hijack `.mp3` requests.

Studio instruments come from [midi-js-soundfonts](https://github.com/gleitz/midi-js-soundfonts) by Benjamin Gleitzman: FluidR3 GM (CC BY 3.0), MusyngKite (CC BY-SA 3.0) and FatBoy (CC BY-SA 3.0).

Drum kit: [Virtuosity Drums](https://github.com/sfzinstruments/virtuosity_drums) by Versilian Studios and Karoryfer Samples (CC0).

Libraries: OpenSheetMusicDisplay (BSD-3-Clause), lamejs (LGPL-3.0), pdf.js (Apache-2.0), Capacitor (MIT), React (MIT), Electron (MIT).
