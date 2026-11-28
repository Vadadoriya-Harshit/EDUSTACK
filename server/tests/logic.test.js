require('./setup');
const T = require('../src/utils/totp');
const G = require('../src/utils/gamification');
const { buildIcs } = require('../src/utils/ics');

describe('TOTP (RFC 6238)', () => {
  const secret = Buffer.from('12345678901234567890');
  test('matches the official SHA-1 test vectors', () => {
    expect(T.hotp(secret, Math.floor(59 / 30), 8)).toBe('94287082');
    expect(T.hotp(secret, Math.floor(1111111109 / 30), 8)).toBe('07081804');
  });
  test('accepts a current code once and blocks replay', () => {
    const s = T.generateSecret(); const now = Date.now();
    const code = T.hotp(T.base32Decode(s), T.stepOf(now));
    const step = T.verifyTotp(s, code, { now });
    expect(step).toBeGreaterThan(0);
    expect(T.verifyTotp(s, code, { now, minStep: step })).toBe(-1);
  });
  test('rejects malformed codes; secrets survive encryption', () => {
    expect(T.verifyTotp(T.generateSecret(), 'abc123')).toBe(-1);
    expect(T.decrypt(T.encrypt('JBSWY3DPEHPK3PXP'))).toBe('JBSWY3DPEHPK3PXP');
  });
});

describe('gamification rules', () => {
  test('level thresholds', () => { expect([0, 49, 50, 199, 200, 450, 800].map(G.levelFromXp)).toEqual([1, 1, 2, 2, 3, 4, 5]); });
  test('streak continues, holds and resets', () => {
    const now = new Date('2026-11-21T10:00:00Z');
    expect(G.nextStreak({ streak: 3, lastActiveDay: '2026-11-20' }, now).streak).toBe(4);
    expect(G.nextStreak({ streak: 3, lastActiveDay: '2026-11-21' }, now).changed).toBe(false);
    expect(G.nextStreak({ streak: 9, lastActiveDay: '2026-11-18' }, now).streak).toBe(1);
  });
  test('badges unlock from counters and are not repeated', () => {
    const stats = { xp: 900, longestStreak: 7, badges: [{ key: 'first_lesson' }], counters: { lessons: 12, quizzesPassed: 1, perfectQuizzes: 0, assignments: 0, reviews: 0, certificates: 0 } };
    const keys = G.newBadges(stats);
    expect(keys).toEqual(expect.arrayContaining(['lessons_10', 'quiz_pass', 'streak_3', 'streak_7', 'level_5']));
    expect(keys).not.toContain('first_lesson');
  });
});

describe('iCalendar export', () => {
  test('escapes text and uses UTC timestamps', () => {
    const ics = buildIcs([{ uid: 'x1', title: 'Live: ML, intro; Q&A', start: '2026-11-22T10:00:00Z', description: 'a\nb' }]);
    expect(ics).toContain('DTSTART:20261122T100000Z');
    expect(ics).toContain('SUMMARY:Live: ML\\, intro\\; Q&A');
    expect(ics).toContain('DESCRIPTION:a\\nb');
  });
});
