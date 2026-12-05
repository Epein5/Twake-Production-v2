/* Runs a video's build step when the files it generates are missing.
   A video that shows character clips has a build_sprites.py, which writes sprites/ and sprites.js. */
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

module.exports = dir => {
  const script = path.join(dir, 'build_sprites.py');
  if (!fs.existsSync(script) || fs.existsSync(path.join(dir, 'sprites.js'))) return;
  const run = spawnSync('python3', [script], { cwd: dir, stdio: 'inherit' });
  if (run.status !== 0) process.exit(run.status || 1);
};
