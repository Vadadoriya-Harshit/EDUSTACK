const UserStats = require('../models/UserStats');
const XpEvent = require('../models/XpEvent');
const { notify } = require('./notification.service');
const G = require('../utils/gamification');

// Grants XP / badges for a learning event. It never throws: gamification must not break core flows.
// events: lesson | quiz {passed, perfect, firstPass} | assignment {ratio} | certificate | review
async function award(userId, event, ctx = {}) {
  try {
    let stats = (await UserStats.findOne({ user: userId })) || new UserStats({ user: userId });
    const levelBefore = G.levelFromXp(stats.xp);
    const st = G.nextStreak(stats);
    const streakChanged = st.changed;
    stats.streak = st.streak; stats.lastActiveDay = st.lastActiveDay;
    stats.longestStreak = Math.max(stats.longestStreak, stats.streak);

    let xp = 0;
    switch (event) {
      case 'lesson': xp = G.XP.lesson; stats.counters.lessons += 1; break;
      case 'quiz':
        xp = G.XP.quiz;
        if (ctx.passed && ctx.firstPass) { xp += G.XP.quizPass; stats.counters.quizzesPassed += 1; }
        if (ctx.perfect && ctx.firstPass) { xp += G.XP.quizPerfect; stats.counters.perfectQuizzes += 1; }
        break;
      case 'assignment': xp = G.XP.assignmentBase + Math.round(G.XP.assignmentMax * Math.min(Math.max(ctx.ratio || 0, 0), 1)); stats.counters.assignments += 1; break;
      case 'certificate': xp = G.XP.certificate; stats.counters.certificates += 1; break;
      case 'review': xp = G.XP.review; stats.counters.reviews += 1; break;
      default: return null;
    }
    if (streakChanged && stats.streak > 0 && stats.streak % 7 === 0) xp += G.XP.streakWeek;
    stats.xp += xp;

    const earned = G.newBadges(stats);
    earned.forEach((key) => stats.badges.push({ key }));
    await stats.save();
    await XpEvent.create({ user: userId, xp, type: event });

    const level = G.levelFromXp(stats.xp);
    for (const key of earned) notify(userId, { type: 'system', title: `Badge unlocked: ${G.BADGE_MAP[key].name}`, body: G.BADGE_MAP[key].desc, link: '/achievements' });
    if (level > levelBefore) notify(userId, { type: 'system', title: `Level up! You reached level ${level}`, link: '/achievements' });
    return { xp, totalXp: stats.xp, level, leveledUp: level > levelBefore, streak: stats.streak, badges: earned.map((k) => G.BADGE_MAP[k]) };
  } catch (e) {
    console.error('[gamification]', e.message);
    return null;
  }
}

module.exports = { award };
