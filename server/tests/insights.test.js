require('./setup');
const { riskScore } = require('../src/services/insights.service');

const now = Date.now();
const day = 864e5;
const enr = (o) => ({ createdAt: new Date(now - 20 * day), lastActivityAt: new Date(now - 1 * day), progressPct: 60, ...o });

describe('riskScore', () => {
  test('active, progressing learner is low risk', () => {
    const r = riskScore({ enrollment: enr({}), quizAvg: 85, quizAttempts: 3, now });
    expect(r.level).toBe('low');
  });
  test('inactive learner with weak scores and little progress is high risk with reasons', () => {
    const r = riskScore({ enrollment: enr({ lastActivityAt: new Date(now - 15 * day), progressPct: 5 }), quizAvg: 30, quizAttempts: 2, now });
    expect(r.level).toBe('high');
    expect(r.reasons.join(' ')).toMatch(/Inactive/);
    expect(r.reasons.join(' ')).toMatch(/Quiz average/);
  });
  test('brand-new learner is not flagged for being behind', () => {
    const r = riskScore({ enrollment: enr({ createdAt: new Date(now - 2 * day), lastActivityAt: new Date(now - 2 * day), progressPct: 0 }), quizAvg: 0, quizAttempts: 0, now });
    expect(r.level).toBe('low');
  });
});
