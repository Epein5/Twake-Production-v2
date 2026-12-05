/* Stores a rendered video in Supabase: the MP4 in the "videos" bucket, its row in public.videos,
   and its timeline (captions, chapters, labels, with start and end seconds) in public.video_segments.

   node publish.js cnn-kernel             upload cnn-kernel/out/cnn-kernel.mp4 and its records
   node publish.js cnn-kernel --dry-run   print what would be stored, without contacting Supabase
   node publish.js cnn-kernel --query theme=ember   read the page with the same URL parameters it was rendered with

   It then writes <video-folder>/published.json. Commit and push that file: it is what starts the
   voiceover workflow on GitHub.

   Everything stored is read from the video's own page: window.META, window.TIMELINE,
   window.DURATION, window.SIZE and window.FPS. Needs SUPABASE_URL and SUPABASE_SECRET_KEY.
*/
const { chromium } = require('playwright');
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const prepare = require('./lib/prepare');

// Node's fetch ignores HTTPS_PROXY unless it is started with this flag set.
if (process.env.HTTPS_PROXY && !process.env.NODE_USE_ENV_PROXY && !process.argv.includes('--dry-run')) {
  const again = spawnSync(process.execPath, process.argv.slice(1), { stdio: 'inherit', env: { ...process.env, NODE_USE_ENV_PROXY: '1' } });
  process.exit(again.status === null ? 1 : again.status);
}

const args = process.argv.slice(2);
const name = args[0] && !args[0].startsWith('--') ? args[0] : null;
if (!name || !fs.existsSync(path.join(__dirname, name, 'index.html'))) {
  console.error('usage: node publish.js <video-folder> [--dry-run] [--query a=b]');
  process.exit(1);
}
const opt = (key, fallback) => { const i = args.indexOf('--' + key); return i >= 0 ? args[i + 1] : fallback; };
const DRY = args.includes('--dry-run');
const QUERY = opt('query', '');
const FILE = path.join(__dirname, name, 'out', `${name}.mp4`);
const BUCKET = 'videos';

async function readPage() {
  prepare(path.join(__dirname, name));
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.goto('file://' + path.join(__dirname, name, 'index.html') + '?render=1' + (QUERY ? '&' + QUERY : ''));
  const info = await page.evaluate(() => ({
    meta: window.META || null, timeline: window.TIMELINE || null,
    duration: window.DURATION, size: window.SIZE || [1080, 1920], fps: window.FPS || 30,
  }));
  await browser.close();
  if (!info.meta || !info.meta.title) throw new Error(`${name}/video.js must define window.META with a title`);
  if (!Array.isArray(info.timeline)) throw new Error(`${name}/video.js must define window.TIMELINE`);
  return info;
}

function buildRecords(info) {
  const { title, topic = null, theme = null, ...extra } = info.meta;
  const video = {
    slug: name, title, topic, theme,
    duration_seconds: info.duration, width: info.size[0], height: info.size[1], fps: info.fps,
    storage_path: `${name}.mp4`,
    file_size_bytes: fs.existsSync(FILE) ? fs.statSync(FILE).size : null,
    status: 'ready', metadata: extra, updated_at: new Date().toISOString(),
  };
  const next = {};                               // position counts up separately for each kind
  const segments = info.timeline.slice().sort((a, b) => a.start - b.start).map(seg => {
    if (!(seg.end > seg.start) || seg.start < 0 || seg.end > info.duration + 1e-6) throw new Error(`bad segment times: ${JSON.stringify(seg)}`);
    next[seg.kind] = (next[seg.kind] ?? -1) + 1;
    return { kind: seg.kind, position: next[seg.kind], start_seconds: seg.start, end_seconds: seg.end, text: seg.text || '', data: seg.data || {} };
  });
  return { video, segments };
}

async function call(method, url, key, headers, body) {
  const res = await fetch(url, { method, body, headers: { apikey: key, Authorization: `Bearer ${key}`, ...headers } });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${new URL(url).pathname} failed: ${res.status} ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : null;
}

(async () => {
  const { video, segments } = buildRecords(await readPage());
  if (DRY) {
    console.log(JSON.stringify({ video, segments }, null, 2));
    if (video.file_size_bytes === null) console.log(`note: ${path.relative(__dirname, FILE)} does not exist yet; render it before publishing`);
    return;
  }
  const base = (process.env.SUPABASE_URL || '').replace(/\/+$/, ''), key = process.env.SUPABASE_SECRET_KEY;
  if (!base || !key) throw new Error('SUPABASE_URL and SUPABASE_SECRET_KEY must be set in the environment');
  if (video.file_size_bytes === null) throw new Error(`${path.relative(__dirname, FILE)} does not exist; run: node render.js ${name}`);

  await call('POST', `${base}/storage/v1/object/${BUCKET}/${video.storage_path}`, key,
    { 'Content-Type': 'video/mp4', 'x-upsert': 'true' }, fs.readFileSync(FILE));
  const [row] = await call('POST', `${base}/rest/v1/videos?on_conflict=slug`, key,
    { 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=representation' }, JSON.stringify(video));
  await call('DELETE', `${base}/rest/v1/video_segments?video_id=eq.${row.id}`, key, {});
  if (segments.length) {
    await call('POST', `${base}/rest/v1/video_segments`, key, { 'Content-Type': 'application/json' },
      JSON.stringify(segments.map(seg => ({ ...seg, video_id: row.id }))));
  }
  fs.writeFileSync(path.join(__dirname, name, 'published.json'), JSON.stringify({
    slug: video.slug, video_id: row.id, storage_path: video.storage_path, file_size_bytes: video.file_size_bytes,
    duration_seconds: video.duration_seconds, published_at: video.updated_at }, null, 2) + '\n');
  console.log(`published ${name}: video ${row.id}, ${(video.file_size_bytes / 1e6).toFixed(1)} MB, ${segments.length} timeline segments`);
})().catch(err => { console.error(err.message); process.exit(1); });
