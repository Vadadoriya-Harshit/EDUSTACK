// ffmpeg helpers. ffmpeg is optional: when it is missing we simply keep the original file.
const { execFile } = require('child_process');
const fsp = require('fs/promises');

const run = (args, timeout) => new Promise((resolve, reject) => execFile('ffmpeg', args, { timeout }, (err) => (err ? reject(err) : resolve())));

// MediaRecorder WebM has no duration or seek index. A stream-copy remux (no re-encode) adds them.
async function remuxWebm(inFile, outFile, { timeoutMs = 15 * 60 * 1000 } = {}) {
  try {
    await run(['-y', '-loglevel', 'error', '-fflags', '+genpts', '-i', inFile, '-c', 'copy', outFile], timeoutMs);
    const st = await fsp.stat(outFile);
    return st.size > 0;
  } catch {
    await fsp.unlink(outFile).catch(() => {});
    return false;
  }
}

function probeDuration(file) {
  return new Promise((resolve) => execFile('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', file], { timeout: 60000 }, (err, out) => {
    const n = parseFloat(String(out || '').trim());
    resolve(!err && Number.isFinite(n) ? Math.round(n) : null);
  }));
}

module.exports = { remuxWebm, probeDuration };
