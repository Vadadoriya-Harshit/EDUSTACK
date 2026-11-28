const BASE = import.meta.env.VITE_API_URL || '';

// Uploaded files are stored as relative /uploads/... paths locally or HTTPS Vercel Blob URLs in production.
export const assetUrl = (u) => (!u ? u : /^(https?:|data:|blob:)/.test(u) ? u : `${BASE}${u}`);

export const fmtBytes = (n = 0) => (n >= 1073741824 ? `${(n / 1073741824).toFixed(1)} GB` : n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : n >= 1024 ? `${Math.round(n / 1024)} KB` : `${n} B`);
export const fmtDuration = (s = 0) => { const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = Math.floor(s % 60); return `${h ? `${h}:` : ''}${String(m).padStart(h ? 2 : 1, '0')}:${String(x).padStart(2, '0')}`; };

const MIME_BY_EXT = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif',
  mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime',
  mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', m4a: 'audio/mp4',
  pdf: 'application/pdf', zip: 'application/zip', txt: 'text/plain', md: 'text/markdown', csv: 'text/csv', json: 'application/json',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};

export const inferMime = (file) => {
  if (file?.type) return file.type;
  const ext = String(file?.name || '').split('.').pop().toLowerCase();
  return MIME_BY_EXT[ext] || 'application/octet-stream';
};

export const kindOfMime = (m = '', name = '') => {
  const mime = m || inferMime({ name });
  if (mime.startsWith('video')) return 'video';
  if (mime.startsWith('audio')) return 'audio';
  if (mime.startsWith('image')) return 'image';
  if (mime === 'application/pdf') return 'pdf';
  return 'document';
};

// What each upload purpose accepts (mirrors the server policy so users get instant feedback).
export const PURPOSES = {
  avatar: { accept: 'image/png,image/jpeg,image/webp,image/gif', mb: 5, label: 'Profile photo' },
  thumbnail: { accept: 'image/png,image/jpeg,image/webp', mb: 8, label: 'Course thumbnail' },
  lesson: { accept: 'video/*,audio/*,application/pdf,image/*,.docx,.pptx', mb: 300, label: 'Lesson file (video, audio, PDF…)' },
  attachment: { accept: '.pdf,.docx,.pptx,.xlsx,.zip,.txt,.md,.csv,.json,image/*', mb: 50, label: 'Attachment' },
  submission: { accept: '.pdf,.docx,.pptx,.xlsx,.zip,.txt,.md,.csv,.json,.py,.js,.java,.c,.cpp,image/*,video/*', mb: 50, label: 'Your work' },
  chat: { accept: 'image/png,image/jpeg,image/webp,image/gif', mb: 4, label: 'Photo' },
};
