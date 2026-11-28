// Local-disk file storage. Mount UPLOAD_DIR as a persistent volume in production.
const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const config = require('../config/env');

const root = config.uploads.dir;
const FOLDERS = ['tmp', 'avatar', 'thumbnail', 'lesson', 'attachment', 'submission', 'chat', 'recordings'];

function init() { FOLDERS.forEach((f) => fs.mkdirSync(path.join(root, f), { recursive: true })); }

const randomName = (ext) => `${crypto.randomBytes(16).toString('hex')}.${ext}`;
const publicUrl = (folder, name) => `/uploads/${folder}/${name}`;
const tmpPath = (name) => path.join(root, 'tmp', name);

// Maps a stored URL back to an absolute path, refusing anything that escapes the upload root.
function urlToPath(url) {
  if (typeof url !== 'string' || !url.startsWith('/uploads/')) return null;
  const abs = path.resolve(root, url.slice('/uploads/'.length));
  return abs.startsWith(root + path.sep) ? abs : null;
}

async function moveInto(tmpFile, folder, name) {
  const dest = path.join(root, folder, name);
  await fsp.rename(tmpFile, dest);
  return { path: dest, url: publicUrl(folder, name) };
}

async function removeUrls(urls = []) {
  await Promise.all(urls.map(async (u) => { const p = urlToPath(u); if (p) await fsp.unlink(p).catch(() => {}); }));
}

async function stats() {
  let files = 0, bytes = 0;
  const walk = async (dir) => {
    for (const e of await fsp.readdir(dir, { withFileTypes: true }).catch(() => [])) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) await walk(p); else { const st = await fsp.stat(p).catch(() => null); if (st) { files += 1; bytes += st.size; } }
    }
  };
  await walk(root);
  let free = null;
  try { const s = await fsp.statfs(root); free = Number(s.bavail) * Number(s.bsize); } catch { /* statfs unsupported */ }
  return { files, bytes, freeBytes: free, dir: path.basename(root) };
}

// Deletes abandoned temp files (failed uploads, never-finalised recordings older than 3 days).
async function cleanTmp(maxAgeMs = 3 * 864e5) {
  const dir = path.join(root, 'tmp');
  for (const f of await fsp.readdir(dir).catch(() => [])) {
    const st = await fsp.stat(path.join(dir, f)).catch(() => null);
    if (st && Date.now() - st.mtimeMs > maxAgeMs) await fsp.unlink(path.join(dir, f)).catch(() => {});
  }
}

module.exports = { root, init, randomName, publicUrl, tmpPath, urlToPath, moveInto, removeUrls, stats, cleanTmp };
