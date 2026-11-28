// RFC 6238 time-based one-time passwords, implemented with Node's crypto (no extra dependency).
const crypto = require('crypto');
const config = require('../config/env');

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function base32Encode(buf) {
  let bits = 0, value = 0, out = '';
  for (const byte of buf) {
    value = (value << 8) | byte; bits += 8;
    while (bits >= 5) { out += ALPHABET[(value >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31];
  return out;
}

function base32Decode(str) {
  let bits = 0, value = 0;
  const out = [];
  for (const ch of String(str).toUpperCase().replace(/=+$/, '').replace(/\s/g, '')) {
    const idx = ALPHABET.indexOf(ch);
    if (idx < 0) throw new Error('Invalid base32');
    value = (value << 5) | idx; bits += 5;
    if (bits >= 8) { out.push((value >>> (bits - 8)) & 255); bits -= 8; }
  }
  return Buffer.from(out);
}

function hotp(secretBuf, counter, digits = 6) {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const h = crypto.createHmac('sha1', secretBuf).update(msg).digest();
  const off = h[h.length - 1] & 0xf;
  const bin = ((h[off] & 0x7f) << 24) | (h[off + 1] << 16) | (h[off + 2] << 8) | h[off + 3];
  return String(bin % 10 ** digits).padStart(digits, '0');
}

const stepOf = (now, period = 30) => Math.floor(now / 1000 / period);

// Returns the matched time-step (so callers can block replays) or -1.
function verifyTotp(secretBase32, code, { window = 1, now = Date.now(), minStep = 0 } = {}) {
  if (!/^\d{6}$/.test(String(code))) return -1;
  const secret = base32Decode(secretBase32);
  const cur = stepOf(now);
  for (let w = -window; w <= window; w += 1) {
    const step = cur + w;
    if (step <= minStep) continue;
    const a = Buffer.from(hotp(secret, step));
    const b = Buffer.from(String(code));
    if (crypto.timingSafeEqual(a, b)) return step;
  }
  return -1;
}

const generateSecret = () => base32Encode(crypto.randomBytes(20));
const otpauthUrl = ({ secret, account, issuer = 'EduStack' }) =>
  `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(account)}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;

// AES-256-GCM at-rest protection for the stored secret (key derived from JWT_SECRET).
const key = () => crypto.createHash('sha256').update(`totp:${config.jwt.secret}`).digest();
function encrypt(text) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const ct = Buffer.concat([c.update(text, 'utf8'), c.final()]);
  return [iv, c.getAuthTag(), ct].map((b) => b.toString('base64')).join('.');
}
function decrypt(payload) {
  const [iv, tag, ct] = payload.split('.').map((s) => Buffer.from(s, 'base64'));
  const d = crypto.createDecipheriv('aes-256-gcm', key(), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(ct), d.final()]).toString('utf8');
}

module.exports = { base32Encode, base32Decode, hotp, verifyTotp, generateSecret, otpauthUrl, encrypt, decrypt, stepOf };
