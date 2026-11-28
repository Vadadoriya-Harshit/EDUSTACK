const BASE = import.meta.env.VITE_API_URL || '';

export class ApiError extends Error {
  constructor(message, status, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

const qs = (query) => {
  const p = new URLSearchParams();
  Object.entries(query || {}).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') p.set(k, v);
  });
  const s = p.toString();
  return s ? `?${s}` : '';
};

async function request(path, { method = 'GET', body, query, signal } = {}) {
  let res;
  try {
    res = await fetch(`${BASE}/api${path}${qs(query)}`, {
      method,
      credentials: 'include',
      signal,
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'edustack' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (e) {
    if (e.name === 'AbortError') throw e;
    throw new ApiError('Cannot reach the server. Check your connection.', 0);
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && !path.startsWith('/auth/')) window.dispatchEvent(new Event('auth:expired'));
    throw new ApiError(json.message || `Request failed (${res.status})`, res.status, json.details);
  }
  return json.data !== undefined ? json.data : json;
}

export const api = {
  get: (p, query, opts) => request(p, { ...opts, query }),
  post: (p, body, opts) => request(p, { ...opts, method: 'POST', body: body ?? {} }),
  put: (p, body) => request(p, { method: 'PUT', body }),
  patch: (p, body) => request(p, { method: 'PATCH', body: body ?? {} }),
  del: (p) => request(p, { method: 'DELETE' }),

  // Raw binary POST (used for recording chunks).
  async postBinary(path, blob, query) {
    const res = await fetch(`${BASE}/api${path}${qs(query)}`, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/octet-stream', 'X-Requested-With': 'edustack' }, body: blob });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new ApiError(json.message || `Request failed (${res.status})`, res.status), { expected: json.expected });
    return json.data ?? json;
  },

  // Multipart upload with progress (XHR gives upload progress events; fetch does not).
  upload(file, purpose, { onProgress, signal } = {}) {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', `${BASE}/api/uploads?purpose=${encodeURIComponent(purpose)}`);
      xhr.withCredentials = true;
      xhr.setRequestHeader('X-Requested-With', 'edustack');
      xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(Math.round((e.loaded / e.total) * 100));
      xhr.onload = () => {
        let j = {}; try { j = JSON.parse(xhr.responseText); } catch { /* not json */ }
        if (xhr.status >= 200 && xhr.status < 300) resolve(j.data); else reject(new ApiError(j.message || `Upload failed (${xhr.status})`, xhr.status));
      };
      xhr.onerror = () => reject(new ApiError('Upload failed. Check your connection.', 0));
      signal?.addEventListener('abort', () => { xhr.abort(); reject(new DOMException('Aborted', 'AbortError')); });
      const fd = new FormData(); fd.append('file', file);
      xhr.send(fd);
    });
  },

  // Authenticated file download (exports, certificates).
  async download(path, filename, { method = 'GET' } = {}) {
    const res = await fetch(`${BASE}/api${path}`, { method, credentials: 'include', headers: { 'X-Requested-With': 'edustack' } });
    if (!res.ok) {
      const j = await res.json().catch(() => ({}));
      throw new ApiError(j.message || 'Download failed', res.status);
    }
    const url = URL.createObjectURL(await res.blob());
    const a = Object.assign(document.createElement('a'), { href: url, download: filename });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },

  // Streams a Server-Sent-Events POST (assistant chat). Handlers: { meta, delta, done, error } + signal.
  async stream(path, body, h = {}) {
    const res = await fetch(`${BASE}/api${path}`, { method: 'POST', credentials: 'include', signal: h.signal, headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'edustack' }, body: JSON.stringify(body) });
    if (!res.ok) { const j = await res.json().catch(() => ({})); throw new ApiError(j.message || 'Request failed', res.status); }
    const reader = res.body.getReader(); const dec = new TextDecoder(); let buf = '';
    for (;;) {
      const { value, done } = await reader.read(); if (done) break;
      buf += dec.decode(value, { stream: true });
      const frames = buf.split('\n\n'); buf = frames.pop();
      for (const f of frames) {
        const ev = /event: (.+)/.exec(f)?.[1]; const data = /data: (.+)/.exec(f)?.[1];
        if (ev && data) h[ev]?.(JSON.parse(data));
      }
    }
  },

  // Streams the AI tutor reply (Server-Sent Events over fetch).
  async streamTutor(body, { onSources, onDelta, onDone, onError, signal }) {
    const res = await fetch(`${BASE}/api/ai/tutor`, {
      method: 'POST', credentials: 'include', signal,
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'edustack' },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const j = await res.json().catch(() => ({}));
      throw new ApiError(j.message || 'AI tutor unavailable', res.status);
    }
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      const frames = buf.split('\n\n');
      buf = frames.pop();
      for (const f of frames) {
        const ev = /event: (.+)/.exec(f)?.[1];
        const data = /data: (.+)/.exec(f)?.[1];
        if (!ev || !data) continue;
        const d = JSON.parse(data);
        if (ev === 'sources') onSources?.(d);
        else if (ev === 'delta') onDelta?.(d.text);
        else if (ev === 'done') onDone?.();
        else if (ev === 'error') onError?.(d.message);
      }
    }
  },
};
