# Ending

The clip every video ends on: the "Twakee Production Presents" card with the Twake Production jingle.

- `twake-production-source.mp4` is the clip as it was in the old automation repo (`Epein5/Twake_Production_automation`, `templates/twake_production.mp4`): 396x288, 15 fps, 6.1 seconds, with its sound.
- `twake-production.mp4` is the same clip made ready for the vertical videos: 1080x1920 at 30 fps, the picture fitted to the width and centred on black, the sound at 48 kHz and -16 LUFS.
- A video asks for it with `ending: '../../assets/ending/twake-production.mp4'` in `Kit.start`. `videos/render.js` plays it after the last frame, and `voiceover/run.py` puts it after the voiced copy's last line.
