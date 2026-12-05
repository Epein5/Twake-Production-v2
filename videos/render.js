/* Renders one video folder to an MP4 by stepping its timeline frame by frame.

   node render.js cnn-kernel                       full video -> cnn-kernel/out/cnn-kernel.mp4
   node render.js cnn-kernel --stills 3,12.5       PNG stills -> cnn-kernel/out/stills/
   node render.js svm-kernel --from 38 --to 72     part of the timeline (for quick checks)
   node render.js cnn-kernel --query theme=ember   extra URL parameters for the page
   node render.js cnn-kernel --crf 18 --maxrate 20M   encoder quality and bitrate cap (defaults: 20, and 6M or
                                                   less: whatever keeps the file under Supabase's 50 MiB)
   node render.js rnn --no-music                   leave out the music the page asks for

   A video folder holds an index.html that defines window.renderAt(t) and window.DURATION.
   Videos are vertical 1080x1920 unless the page sets window.SIZE = [width, height].
   A page that loads images sets window.READY to a promise, and frames wait for it.
   A page that wants music sets window.MUSIC = { file, start, volume }: a path relative to its folder,
   the second of the track to start from, and a volume from 0 to 1. It is faded in and out.
*/
const { chromium } = require('playwright');
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const prepare = require('./lib/prepare');

const args = process.argv.slice(2);
const name = args[0] && !args[0].startsWith('--') ? args[0] : null;
if (!name || !fs.existsSync(path.join(__dirname, name, 'index.html'))) {
  console.error('usage: node render.js <video-folder> [--stills t1,t2] [--from s] [--to s] [--fps n] [--workers n] [--query a=b] [--out file]');
  process.exit(1);
}
const opt = (key, fallback) => { const i = args.indexOf('--' + key); return i >= 0 ? args[i + 1] : fallback; };
const DIR = path.join(__dirname, name);
const FPS = Number(opt('fps', 30));
const WORKERS = Number(opt('workers', 4));
const QUERY = opt('query', '');
const CRF = opt('crf', '20');
const OUT = path.resolve(DIR, opt('out', `out/${name}.mp4`));
const FRAMES = path.join(DIR, 'frames');
const PAGE = 'file://' + path.join(DIR, 'index.html') + '?render=1' + (QUERY ? '&' + QUERY : '');
prepare(DIR);

async function openPage(browser, size) {
  const page = await browser.newPage({ viewport: { width: size[0], height: size[1] }, deviceScaleFactor: 1 });
  await page.goto(PAGE);
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => window.READY);
  return page;
}
async function shoot(page, t, file) {
  await page.evaluate(time => window.renderAt(time), t);
  await page.screenshot({ path: file, type: 'png' });
}

(async () => {
  const browser = await chromium.launch();
  const probe = await openPage(browser, [1080, 1920]);
  const { size, duration, music } = await probe.evaluate(() => ({ size: window.SIZE || [1080, 1920], duration: window.DURATION, music: window.MUSIC || null }));
  await probe.close();

  if (opt('stills')) {
    const dir = path.join(DIR, 'out', 'stills');
    fs.mkdirSync(dir, { recursive: true });
    const page = await openPage(browser, size);
    const tag = QUERY ? '-' + QUERY.replace(/[^a-z0-9]+/gi, '-') : '';
    for (const t of opt('stills').split(',').map(Number)) {
      await shoot(page, t, path.join(dir, `t${t.toFixed(1).padStart(5, '0')}${tag}.png`));
    }
    await browser.close();
    return;
  }

  const first = Math.round(Number(opt('from', 0)) * FPS);
  const last = Math.round(Number(opt('to', duration)) * FPS);
  fs.rmSync(FRAMES, { recursive: true, force: true });
  fs.mkdirSync(FRAMES, { recursive: true });
  fs.mkdirSync(path.dirname(OUT), { recursive: true });

  let next = first, done = 0;
  const started = Date.now();
  await Promise.all(Array.from({ length: WORKERS }, async () => {
    const page = await openPage(browser, size);
    while (next < last) {
      const f = next++;
      await shoot(page, f / FPS, path.join(FRAMES, `f${String(f - first).padStart(5, '0')}.png`));
      if (++done % 300 === 0) console.log(`${done}/${last - first} frames, ${((Date.now() - started) / 1000).toFixed(0)}s`);
    }
  }));
  await browser.close();

  const seconds = (last - first) / FPS;
  const sound = music && !args.includes('--no-music')
    ? ['-ss', String(music.start + first / FPS), '-t', String(seconds), '-i', path.resolve(DIR, music.file),
       '-filter:a', `volume=${music.volume},afade=t=in:d=0.5,afade=t=out:st=${Math.max(0, seconds - 1.5)}:d=1.5`, '-c:a', 'aac', '-b:a', '160k', '-shortest']
    : [];
  // Supabase takes files up to 50 MiB, so a long video gets a lower bitrate cap than the usual 6 Mbps.
  const MAXRATE = opt('maxrate', Math.min(6000, Math.floor(0.92 * 50 * 1024 * 1024 * 8 / seconds / 1000 - 180)) + 'k');
  const enc = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', path.join(FRAMES, 'f%05d.png'), ...sound,
    '-vf', 'scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', CRF, '-maxrate', MAXRATE, '-bufsize', 2 * parseFloat(MAXRATE) + MAXRATE.slice(-1), '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
    '-movflags', '+faststart', OUT], { stdio: 'inherit' });
  if (enc.status !== 0) process.exit(enc.status || 1);
  fs.rmSync(FRAMES, { recursive: true, force: true });
  console.log('wrote', OUT);
})();
