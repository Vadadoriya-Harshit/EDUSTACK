// Detects a file's real type from its first bytes. We never trust the client-supplied name or MIME type.
const startsWith = (b, sig, off = 0) => sig.every((v, i) => b[off + i] === v);
const ascii = (b, from, to) => b.slice(from, to).toString('latin1');

function sniff(buf, originalName = '') {
  const b = buf;
  const ext = (originalName.split('.').pop() || '').toLowerCase();
  if (b.length < 4) return null;
  if (startsWith(b, [0x89, 0x50, 0x4e, 0x47])) return { mime: 'image/png', ext: 'png', kind: 'image' };
  if (startsWith(b, [0xff, 0xd8, 0xff])) return { mime: 'image/jpeg', ext: 'jpg', kind: 'image' };
  if (ascii(b, 0, 4) === 'GIF8') return { mime: 'image/gif', ext: 'gif', kind: 'image' };
  if (ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 12) === 'WEBP') return { mime: 'image/webp', ext: 'webp', kind: 'image' };
  if (ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 12) === 'WAVE') return { mime: 'audio/wav', ext: 'wav', kind: 'audio' };
  if (ascii(b, 0, 5) === '%PDF-') return { mime: 'application/pdf', ext: 'pdf', kind: 'pdf' };
  if (startsWith(b, [0x1a, 0x45, 0xdf, 0xa3])) return { mime: 'video/webm', ext: 'webm', kind: 'video' }; // WebM / Matroska
  if (ascii(b, 0, 4) === 'OggS') return { mime: 'audio/ogg', ext: 'ogg', kind: 'audio' };
  if (ascii(b, 0, 3) === 'ID3' || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0)) return { mime: 'audio/mpeg', ext: 'mp3', kind: 'audio' };
  if (ascii(b, 4, 8) === 'ftyp') {
    const brand = ascii(b, 8, 12);
    if (brand === 'qt  ') return { mime: 'video/quicktime', ext: 'mov', kind: 'video' };
    if (['M4A ', 'M4B '].includes(brand)) return { mime: 'audio/mp4', ext: 'm4a', kind: 'audio' };
    return { mime: 'video/mp4', ext: 'mp4', kind: 'video' };
  }
  if (startsWith(b, [0x50, 0x4b, 0x03, 0x04])) { // zip container: Office documents or plain zip
    const office = ['docx', 'pptx', 'xlsx'].includes(ext) ? ext : 'zip';
    const mimes = { docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', zip: 'application/zip' };
    return { mime: mimes[office], ext: office, kind: 'document' };
  }
  // Plain-text family (no magic bytes): accept only whitelisted extensions and no binary content.
  const TEXT = ['txt', 'md', 'csv', 'json', 'py', 'js', 'ts', 'java', 'c', 'cpp', 'h', 'cs', 'go', 'rs', 'sql', 'sh', 'ipynb', 'log'];
  if (TEXT.includes(ext) && !b.slice(0, 2048).includes(0)) return { mime: 'text/plain', ext, kind: 'text' };
  return null;
}

// What each upload purpose accepts: allowed kinds, size limit (MB, 0 = use global max), who may upload.
const POLICIES = {
  avatar: { kinds: ['image'], mb: 5, roles: ['student', 'instructor', 'admin'] },
  thumbnail: { kinds: ['image'], mb: 8, roles: ['instructor', 'admin'] },
  lesson: { kinds: ['video', 'audio', 'pdf', 'image', 'document'], mb: 0, roles: ['instructor', 'admin'] },
  attachment: { kinds: ['pdf', 'document', 'text', 'image', 'video', 'audio'], mb: 50, roles: ['instructor', 'admin'] },
  submission: { kinds: ['pdf', 'document', 'text', 'image', 'video', 'audio'], mb: 50, roles: ['student'] },
  chat: { kinds: ['image'], mb: 4, roles: ['student', 'instructor', 'admin'] },
};

const KIND_MIMES = {
  image: ['image/png', 'image/jpeg', 'image/webp', 'image/gif'],
  video: ['video/mp4', 'video/webm', 'video/quicktime'],
  audio: ['audio/mpeg', 'audio/wav', 'audio/ogg', 'audio/mp4', 'audio/webm'],
  pdf: ['application/pdf'],
  document: [
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/zip',
  ],
  text: ['text/plain', 'text/markdown', 'text/csv', 'application/json'],
};

module.exports = { sniff, POLICIES, KIND_MIMES };
