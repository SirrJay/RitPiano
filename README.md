# RitPiano

Learn piano from first note to professional, in any key, and play along with the chords of any song.

## Run it

Download the app from the [latest release](https://github.com/SirrJay/RitPiano/releases/latest).

| Device | File | First time you open it |
|---|---|---|
| Windows | `RitPiano-Setup` (or `RitPiano-Portable`, no install) | Choose **More info**, then **Run anyway** |
| Mac with Apple chip | `RitPiano-Mac-arm64` | Open it once, then System Settings > Privacy & Security > **Open Anyway** |
| Mac with Intel chip | `RitPiano-Mac-x64` | Same as above |
| Android 8 or later | `RitPiano-Android.apk` | Allow installing from your browser when asked |

The warnings appear because the apps aren't signed with paid developer certificates yet. iPhone and iPad need a Mac with Xcode: `npm run ios`.

## Build it

`npm ci`, then `npm run dev` for the browser or `npm run desktop` for the desktop app. To publish a new version, change `version` in `package.json`, then push a matching tag such as `v1.0.1`. GitHub builds, checks and releases every platform.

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
