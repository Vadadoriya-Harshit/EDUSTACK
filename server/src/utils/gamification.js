// Pure game-rule logic (no database access) so it is easy to test.
const levelFromXp = (xp) => Math.floor(Math.sqrt(Math.max(0, xp) / 50)) + 1;
const xpForLevel = (level) => 50 * (level - 1) ** 2; // XP at which `level` begins

function progressInLevel(xp) {
  const level = levelFromXp(xp);
  const a = xpForLevel(level);
  const b = xpForLevel(level + 1);
  return { level, current: xp - a, needed: b - a, pct: Math.round(((xp - a) / (b - a)) * 100) };
}

const dayKey = (d) => new Date(d).toISOString().slice(0, 10); // UTC day

function nextStreak({ streak = 0, lastActiveDay } = {}, now = new Date()) {
  const today = dayKey(now);
  if (lastActiveDay === today) return { streak: Math.max(streak, 1), lastActiveDay: today, changed: false };
  const yesterday = dayKey(new Date(now.getTime() - 864e5));
  return { streak: lastActiveDay === yesterday ? streak + 1 : 1, lastActiveDay: today, changed: true };
}

const XP = { lesson: 10, quiz: 5, quizPass: 25, quizPerfect: 15, assignmentBase: 10, assignmentMax: 20, certificate: 100, review: 5, streakWeek: 20 };

const BADGES = [
  { key: 'first_lesson', name: 'First Step', desc: 'Complete your first lesson', icon: 'footprints', test: (s) => s.counters.lessons >= 1 },
  { key: 'lessons_10', name: 'Bookworm', desc: 'Complete 10 lessons', icon: 'book', test: (s) => s.counters.lessons >= 10 },
  { key: 'quiz_pass', name: 'Quiz Taker', desc: 'Pass your first quiz', icon: 'target', test: (s) => s.counters.quizzesPassed >= 1 },
  { key: 'quiz_ace', name: 'Perfectionist', desc: 'Score 100% on a quiz', icon: 'star', test: (s) => s.counters.perfectQuizzes >= 1 },
  { key: 'quiz_5', name: 'Quiz Master', desc: 'Pass 5 quizzes', icon: 'trophy', test: (s) => s.counters.quizzesPassed >= 5 },
  { key: 'streak_3', name: 'On a Roll', desc: '3-day learning streak', icon: 'flame', test: (s) => s.longestStreak >= 3 },
  { key: 'streak_7', name: 'Week Warrior', desc: '7-day learning streak', icon: 'zap', test: (s) => s.longestStreak >= 7 },
  { key: 'streak_30', name: 'Unstoppable', desc: '30-day learning streak', icon: 'rocket', test: (s) => s.longestStreak >= 30 },
  { key: 'assignment', name: 'Hands-On', desc: 'Get an assignment graded', icon: 'pen', test: (s) => s.counters.assignments >= 1 },
  { key: 'reviewer', name: 'Voice of Learners', desc: 'Review a course', icon: 'message', test: (s) => s.counters.reviews >= 1 },
  { key: 'certified', name: 'Certified', desc: 'Earn a certificate', icon: 'award', test: (s) => s.counters.certificates >= 1 },
  { key: 'level_5', name: 'Rising Star', desc: 'Reach level 5', icon: 'crown', test: (s) => levelFromXp(s.xp) >= 5 },
];
const BADGE_MAP = Object.fromEntries(BADGES.map((b) => [b.key, { key: b.key, name: b.name, desc: b.desc, icon: b.icon }]));

// Returns the keys of badges that are now earned but not yet stored.
const newBadges = (stats) => BADGES.filter((b) => !stats.badges.some((x) => x.key === b.key) && b.test(stats)).map((b) => b.key);

module.exports = { levelFromXp, xpForLevel, progressInLevel, dayKey, nextStreak, XP, BADGES, BADGE_MAP, newBadges };
