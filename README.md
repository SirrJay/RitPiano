# RitPiano

Learn piano from first note to professional, in any key, and play along with the chords of any song.

## Run it

| Where | How |
|---|---|
| Windows | Open `release/RitPiano-Setup-1.0.0.exe`, or `RitPiano-Portable-1.0.0.exe` to run without installing |
| macOS | On a Mac: `npm ci`, then `npm run dist:mac`. The `.dmg` appears in `release/` |
| Android | Install Android Studio, then `npm run android` |
| iPhone, iPad | On a Mac with Xcode: `npm run ios` |
| Any browser | `npm run dev` while developing. To publish, run `npm run build` and host `dist/` on any HTTPS site. Phones can then use "Add to Home Screen" |

No Mac? Push this folder to GitHub and run **Build apps** in the Actions tab. It builds Windows, macOS and Android downloads and checks that the iOS project compiles.

Installers aren't code-signed yet, so Windows and macOS show a warning on first open. App stores need developer accounts and signing.

## Song sources

| Source | What you get |
|---|---|
| Your files | MP3, M4A, WAV, OGG, FLAC, MP4, WEBM, MOV; MIDI opens as falling notes |
| Audius | Full songs from independent artists |
| Internet Archive | Live and historic recordings |
| Apple previews | 30 seconds of well-known songs |
| YouTube | The video plays in the app, which listens once and then saves the chords |

YouTube doesn't let apps download audio, so RitPiano listens to playback and keeps only the chords. Searching YouTube inside the app needs a free YouTube Data API v3 key (Settings). Pasting links doesn't.

## Code map

- `src/analysis/dsp.ts` chord, beat, key and pitch recognition
- `src/music/` theory, lessons, styles, pieces, MIDI files
- `src/audio/` piano, band, playback, MIDI and microphone input
- `public/worklets.js` pitch and tempo shifting
- `src/views/` screens, `src/ui/` shared components
- `electron/` desktop shell, `android/` and `ios/` mobile projects

`npm test` checks recognition accuracy on generated songs, every lesson in all 24 keys, every piece, and pitch shifting.

Piano samples: Salamander Grand Piano by Alexander Holm, CC BY 3.0. They use a `.pno` extension because download managers hijack `.mp3` requests.
