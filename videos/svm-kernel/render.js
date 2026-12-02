/* Renders index.html to an MP4 by stepping the timeline frame by frame.

   node render.js                      full video  -> out/svm-kernel-trick.mp4
   node render.js --stills 3,20,48.5   PNG stills  -> out/stills/
   node render.js --from 38 --to 72    part of the timeline (for quick checks)
*/
const { chromium } = require('playwright');
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const args = process.argv.slice(2);
const opt = (name, fallback) => { const i = args.indexOf('--' + name); return i >= 0 ? args[i + 1] : fallback; };
const FPS = Number(opt('fps', 30));
const WORKERS = Number(opt('workers', 4));
const OUT = path.resolve(__dirname, opt('out', 'out/svm-kernel-trick.mp4'));
const FRAMES = path.join(__dirname, 'frames');
const PAGE = 'file://' + path.join(__dirname, 'index.html') + '?render=1';

async function openPage(browser) {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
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

  if (opt('stills')) {
    const dir = path.join(__dirname, 'out', 'stills');
    fs.mkdirSync(dir, { recursive: true });
    const page = await openPage(browser);
    for (const t of opt('stills').split(',').map(Number)) {
      await shoot(page, t, path.join(dir, `t${t.toFixed(1).padStart(5, '0')}.png`));
    }
    await browser.close();
    return;
  }

  const duration = await (await openPage(browser)).evaluate(() => window.DURATION);
  const first = Math.round(Number(opt('from', 0)) * FPS);
  const last = Math.round(Number(opt('to', duration)) * FPS);
  fs.rmSync(FRAMES, { recursive: true, force: true });
  fs.mkdirSync(FRAMES, { recursive: true });
  fs.mkdirSync(path.dirname(OUT), { recursive: true });

  let next = first, done = 0;
  const started = Date.now();
  await Promise.all(Array.from({ length: WORKERS }, async () => {
    const page = await openPage(browser);
    while (next < last) {
      const f = next++;
      await shoot(page, f / FPS, path.join(FRAMES, `f${String(f - first).padStart(5, '0')}.png`));
      if (++done % 300 === 0) console.log(`${done}/${last - first} frames, ${((Date.now() - started) / 1000).toFixed(0)}s`);
    }
  }));
  await browser.close();

  const enc = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', path.join(FRAMES, 'f%05d.png'),
    '-vf', 'scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
    '-movflags', '+faststart', OUT], { stdio: 'inherit' });
  if (enc.status !== 0) process.exit(enc.status || 1);
  fs.rmSync(FRAMES, { recursive: true, force: true });
  console.log('wrote', OUT);
})();
