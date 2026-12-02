/* Renders one video folder to an MP4 by stepping its timeline frame by frame.

   node render.js cnn-kernel                       full video -> cnn-kernel/out/cnn-kernel.mp4
   node render.js cnn-kernel --stills 3,12.5       PNG stills -> cnn-kernel/out/stills/
   node render.js svm-kernel --from 38 --to 72     part of the timeline (for quick checks)
   node render.js cnn-kernel --query theme=ember   extra URL parameters for the page
   node render.js cnn-kernel --crf 18 --maxrate 20M   encoder quality and bitrate cap (defaults: 20, 10M)

   A video folder holds an index.html that defines window.renderAt(t) and window.DURATION.
   Videos are vertical 1080x1920 unless the page sets window.SIZE = [width, height].
*/
const { chromium } = require('playwright');
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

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
const CRF = opt('crf', '20'), MAXRATE = opt('maxrate', '10M');
const OUT = path.resolve(DIR, opt('out', `out/${name}.mp4`));
const FRAMES = path.join(DIR, 'frames');
const PAGE = 'file://' + path.join(DIR, 'index.html') + '?render=1' + (QUERY ? '&' + QUERY : '');

async function openPage(browser, size) {
  const page = await browser.newPage({ viewport: { width: size[0], height: size[1] }, deviceScaleFactor: 1 });
  await page.goto(PAGE);
  await page.evaluate(() => document.fonts.ready);
  return page;
}
async function shoot(page, t, file) {
  await page.evaluate(time => window.renderAt(time), t);
  await page.screenshot({ path: file, type: 'png' });
}

(async () => {
  const browser = await chromium.launch();
  const probe = await openPage(browser, [1080, 1920]);
  const { size, duration } = await probe.evaluate(() => ({ size: window.SIZE || [1080, 1920], duration: window.DURATION }));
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

  const enc = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', path.join(FRAMES, 'f%05d.png'),
    '-vf', 'scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', CRF, '-maxrate', MAXRATE, '-bufsize', String(2 * parseFloat(MAXRATE)) + 'M', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
    '-movflags', '+faststart', OUT], { stdio: 'inherit' });
  if (enc.status !== 0) process.exit(enc.status || 1);
  fs.rmSync(FRAMES, { recursive: true, force: true });
  console.log('wrote', OUT);
})();
