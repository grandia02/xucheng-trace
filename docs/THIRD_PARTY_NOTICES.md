# Third-party notices

## LAME MP3 encoder

- Project: LAME 3.100 (encoder only)
- Upstream source used by the build: https://github.com/rubahness/audio-extractor
- Pinned source commit: `0e1bda8040bd43e336cae9f8f3613b4633d125d4`
- Upstream vendored LAME source license: GNU Library General Public License, version 2 (LGPL-2.0)
- The build packages LAME as a separate shared library (`libmp3lame.so`) and includes its original `COPYING` file with the source archive.
- The JNI bridge and Java wrapper in this application are separate application code; they do not replace the LAME license.

The app stores original PCM/WAV evidence and uses LAME only to create user-requested MP3 export copies. No audio is uploaded.
