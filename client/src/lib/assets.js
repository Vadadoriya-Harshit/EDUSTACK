const BASE = import.meta.env.VITE_API_URL || '';

// Uploaded files are stored as relative /uploads/... paths. Prefix the API origin when the API is on another domain.
export const assetUrl = (u) => (!u ? u : /^(https?:|data:|blob:)/.test(u) ? u : `${BASE}${u}`);

export const fmtBytes = (n = 0) => (n >= 1073741824 ? `${(n / 1073741824).toFixed(1)} GB` : n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : n >= 1024 ? `${Math.round(n / 1024)} KB` : `${n} B`);
export const fmtDuration = (s = 0) => { const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = Math.floor(s % 60); return `${h ? `${h}:` : ''}${String(m).padStart(h ? 2 : 1, '0')}:${String(x).padStart(2, '0')}`; };

// What each upload purpose accepts (mirrors the server policy so users get instant feedback).
export const PURPOSES = {
  avatar: { accept: 'image/png,image/jpeg,image/webp,image/gif', mb: 5, label: 'Profile photo' },
  thumbnail: { accept: 'image/png,image/jpeg,image/webp', mb: 8, label: 'Course thumbnail' },
  lesson: { accept: 'video/*,audio/*,application/pdf,image/*,.docx,.pptx', mb: 300, label: 'Lesson file (video, audio, PDF…)' },
  attachment: { accept: '.pdf,.docx,.pptx,.xlsx,.zip,.txt,.md,.csv,.json,image/*', mb: 50, label: 'Attachment' },
  submission: { accept: '.pdf,.docx,.pptx,.xlsx,.zip,.txt,.md,.csv,.json,.py,.js,.java,.c,.cpp,image/*,video/*', mb: 50, label: 'Your work' },
  chat: { accept: 'image/png,image/jpeg,image/webp,image/gif', mb: 4, label: 'Photo' },
};
