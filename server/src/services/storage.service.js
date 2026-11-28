// File storage supporting both Vercel Blob (when BLOB_READ_WRITE_TOKEN is set) and local disk fallback.
const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const config = require('../config/env');

const root = config.uploads.dir;
const FOLDERS = ['tmp', 'avatar', 'thumbnail', 'lesson', 'attachment', 'submission', 'chat', 'recordings'];
const BLOB_URL_RE = /^https:\/\/[a-z0-9.-]+\.blob\.vercel-storage\.com\/.+/i;

const getBlobToken = () => process.env.BLOB_READ_WRITE_TOKEN || '';
const hasBlob = () => Boolean(getBlobToken());
const isBlobUrl = (u) => typeof u === 'string' && BLOB_URL_RE.test(u);

let blobSdk = null;
const blob = () => (blobSdk ||= require('@vercel/blob'));

function init() {
  FOLDERS.forEach((f) => fs.mkdirSync(path.join(root, f), { recursive: true }));
}

const randomName = (ext) => `${crypto.randomBytes(16).toString('hex')}.${ext}`;
const publicUrl = (folder, name) => `/uploads/${folder}/${name}`;
const tmpPath = (name) => path.join(root, 'tmp', name);

// Maps a stored local /uploads/... URL back to an absolute path, refusing traversal outside upload root.
function urlToPath(url) {
  if (typeof url !== 'string' || !url.startsWith('/uploads/')) return null;
  const abs = path.resolve(root, url.slice('/uploads/'.length));
  return abs.startsWith(root + path.sep) ? abs : null;
}

function isValidUrl(url, folder) {
  if (typeof url !== 'string') return false;
  if (new RegExp(`^\\/uploads\\/${folder}\\/[\\w\\-.]+$`).test(url)) return true;
  if (!isBlobUrl(url)) return false;
  try {
    return new URL(url).pathname.startsWith(`/${folder}/`);
  } catch {
    return false;
  }
}

async function moveInto(tmpFile, folder, name) {
  const dest = path.join(root, folder, name);
  await fsp.rename(tmpFile, dest);
  return { path: dest, url: publicUrl(folder, name) };
}

async function saveFile(tmpFile, folder, name, contentType = 'application/octet-stream') {
  if (!hasBlob()) return moveInto(tmpFile, folder, name);
  const st = await fsp.stat(tmpFile);
  const body = st.size <= 10 * 1024 * 1024 ? await fsp.readFile(tmpFile) : fs.createReadStream(tmpFile);
  const res = await blob().put(`${folder}/${name}`, body, {
    access: 'public',
    contentType,
    token: getBlobToken(),
    multipart: st.size > 5 * 1024 * 1024,
  });
  await fsp.unlink(tmpFile).catch(() => {});
  return { path: null, url: res.url, size: st.size };
}

async function saveBuffer(buf, folder, name, contentType = 'application/octet-stream') {
  if (!hasBlob()) {
    const dest = path.join(root, folder, name);
    await fsp.writeFile(dest, buf);
    return { path: dest, url: publicUrl(folder, name), size: buf.length };
  }
  const res = await blob().put(`${folder}/${name}`, buf, {
    access: 'public',
    contentType,
    token: getBlobToken(),
    multipart: buf.length > 5 * 1024 * 1024,
  });
  return { path: null, url: res.url, size: buf.length };
}

async function readBuffer(url, maxBytes = 10 * 1024 * 1024) {
  const abs = urlToPath(url);
  if (abs) {
    const st = await fsp.stat(abs).catch(() => null);
    if (!st || st.size > maxBytes) return null;
    return fsp.readFile(abs).catch(() => null);
  }
  if (!isBlobUrl(url)) return null;
  const r = await fetch(url).catch(() => null);
  if (!r?.ok) return null;
  const len = Number(r.headers.get('content-length') || 0);
  if (len > maxBytes) return null;
  const buf = Buffer.from(await r.arrayBuffer());
  return buf.length <= maxBytes ? buf : null;
}

// Runs `fn(absPath)` on a local file path, downloading Blob URLs temporarily and cleaning up afterwards.
async function withLocalFile(url, fn) {
  const abs = urlToPath(url);
  if (abs) return fn(abs);
  if (!isBlobUrl(url)) return null;
  init();
  const ext = (new URL(url).pathname.split('.').pop() || 'bin').replace(/[^a-z0-9]/gi, '') || 'bin';
  const tmp = tmpPath(`fetch-${randomName(ext)}`);
  const r = await fetch(url);
  if (!r.ok) throw new Error(`Unable to fetch stored file (${r.status})`);
  await fsp.writeFile(tmp, Buffer.from(await r.arrayBuffer()));
  try {
    return await fn(tmp);
  } finally {
    await fsp.unlink(tmp).catch(() => {});
  }
}

async function appendLiveChunk(liveId, seq, buf) {
  init();
  if (!hasBlob()) {
    await fsp.appendFile(tmpPath(`rec-${liveId}.webm`), buf);
    return;
  }
  const key = `live-chunks/${liveId}/${String(seq).padStart(6, '0')}.part`;
  await blob().put(key, buf, { access: 'public', contentType: 'application/octet-stream', token: getBlobToken(), allowOverwrite: true });
}

async function hasPartialLive(liveId) {
  if (!hasBlob()) {
    return Boolean(await fsp.stat(tmpPath(`rec-${liveId}.webm`)).catch(() => null));
  }
  const { blobs } = await blob().list({ prefix: `live-chunks/${liveId}/`, limit: 1, token: getBlobToken() }).catch(() => ({ blobs: [] }));
  return blobs.length > 0;
}

async function finalizeLiveChunks(liveId, media, durationHint = 0) {
  init();
  const name = randomName('webm');
  let tmp = tmpPath(`rec-${liveId}.webm`);
  let chunkUrls = [];

  if (hasBlob()) {
    const parts = [];
    let cursor;
    do {
      const page = await blob().list({ prefix: `live-chunks/${liveId}/`, cursor, token: getBlobToken() });
      parts.push(...page.blobs);
      cursor = page.hasMore ? page.cursor : undefined;
    } while (cursor);
    parts.sort((a, b) => a.pathname.localeCompare(b.pathname));
    if (!parts.length) return null;
    chunkUrls = parts.map((p) => p.url);
    tmp = tmpPath(`rec-${liveId}-${Date.now()}.webm`);
    const ws = fs.createWriteStream(tmp);
    try {
      for (const part of parts) {
        const resp = await fetch(part.url);
        if (!resp.ok) throw new Error(`Missing recording chunk (${resp.status})`);
        const buf = Buffer.from(await resp.arrayBuffer());
        await new Promise((resolve, reject) => ws.write(buf, (e) => (e ? reject(e) : resolve())));
      }
      await new Promise((resolve, reject) => ws.end((e) => (e ? reject(e) : resolve())));
    } catch (e) {
      ws.destroy();
      await fsp.unlink(tmp).catch(() => {});
      throw e;
    }
  } else {
    const st = await fsp.stat(tmp).catch(() => null);
    if (!st || st.size < 2048) return null;
  }

  const out = tmpPath(`out-${name}`);
  try {
    const st = await fsp.stat(tmp).catch(() => null);
    if (!st || st.size < 2048) return null;
    if (!(await media.remuxWebm(tmp, out))) await fsp.copyFile(tmp, out);
    const outStat = await fsp.stat(out);
    const duration = (await media.probeDuration(out)) || Math.round(durationHint || 0) || null;
    const saved = await saveFile(out, 'recordings', name, 'video/webm');
    await fsp.unlink(tmp).catch(() => {});
    if (chunkUrls.length) await blob().del(chunkUrls, { token: getBlobToken() }).catch(() => {});
    return { url: saved.url, sizeBytes: outStat.size, durationSec: duration };
  } catch (e) {
    await fsp.unlink(out).catch(() => {});
    if (hasBlob()) await fsp.unlink(tmp).catch(() => {});
    throw e;
  }
}

async function removeUrls(urls = []) {
  const locals = [];
  const blobs = [];
  for (const u of urls) {
    const p = urlToPath(u);
    if (p) locals.push(p);
    else if (isBlobUrl(u)) blobs.push(u);
  }
  await Promise.all(locals.map((p) => fsp.unlink(p).catch(() => {})));
  if (blobs.length && hasBlob()) await blob().del(blobs, { token: getBlobToken() }).catch(() => {});
}

async function stats() {
  if (hasBlob()) {
    try {
      const { blobs } = await blob().list({ limit: 1000, token: getBlobToken() });
      const bytes = blobs.reduce((s, b) => s + (b.size || 0), 0);
      return { files: blobs.length, bytes, freeBytes: null, dir: 'vercel-blob' };
    } catch {
      /* fallback to disk */
    }
  }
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

module.exports = {
  root, init, randomName, publicUrl, tmpPath, urlToPath, isBlobUrl, isValidUrl, hasBlob,
  moveInto, saveFile, saveBuffer, readBuffer, withLocalFile,
  appendLiveChunk, finalizeLiveChunks, hasPartialLive,
  removeUrls, stats, cleanTmp,
};
