import { useState } from 'react';
import { LuFlame, LuTrophy, LuFootprints, LuBookOpen, LuTarget, LuStar, LuZap, LuRocket, LuPenLine, LuMessageSquare, LuAward, LuCrown, LuLock } from 'react-icons/lu';
import { api } from '../../lib/api';
import { useAsync, fmtDate } from '../../lib/hooks';
import { Avatar, Badge, Card, Chips, EmptyState, ErrorState, PageHeader, Skeleton } from '../../components/ui';
import { Ring } from '../../components/charts';

const ICON = { footprints: LuFootprints, book: LuBookOpen, target: LuTarget, star: LuStar, trophy: LuTrophy, flame: LuFlame, zap: LuZap, rocket: LuRocket, pen: LuPenLine, message: LuMessageSquare, award: LuAward, crown: LuCrown };
const MEDAL = ['🥇', '🥈', '🥉'];

export function Leaderboard() {
  const [scope, setScope] = useState('week');
  const { data, error, reload } = useAsync(() => api.get('/gamification/leaderboard', { scope }), [scope]);
  return (
    <Card>
      <div className="card-title"><h3 className="row gap-sm"><LuTrophy style={{ color: '#f59e0b' }} /> Leaderboard</h3><Chips value={scope} onChange={setScope} options={[{ value: 'week', label: 'This week' }, { value: 'all', label: 'All time' }]} /></div>
      {error ? <ErrorState error={error} onRetry={reload} /> : !data ? <Skeleton h={220} r={12} /> : data.top.length === 0 ? <EmptyState icon={LuTrophy} title="No XP yet" text="Complete a lesson or quiz to join the leaderboard." /> : (
        <div className="col">
          {data.top.map((r) => <div key={r.id} className={`lb-row ${r.me ? 'me' : ''}`}><span className="lb-rank">{MEDAL[r.rank - 1] || r.rank}</span><Avatar name={r.name} src={r.avatarUrl} /><span className="grow"><b>{r.name}</b>{r.me && <Badge tone="brand" className="" style={{ marginLeft: 8 }}>you</Badge>}</span><Badge>Lv {r.level}</Badge><b style={{ minWidth: 70, textAlign: 'right' }}>{r.xp} XP</b></div>)}
          {data.me && data.me.rank > 10 && <><div className="muted tiny" style={{ textAlign: 'center', padding: 6 }}>···</div><div className="lb-row me"><span className="lb-rank">{data.me.rank}</span><Avatar name={data.me.name} /><span className="grow"><b>{data.me.name}</b> <Badge tone="brand">you</Badge></span><Badge>Lv {data.me.level}</Badge><b style={{ minWidth: 70, textAlign: 'right' }}>{data.me.xp} XP</b></div></>}
        </div>)}
    </Card>
  );
}

export default function Achievements() {
  const { data: g, error, reload } = useAsync(() => api.get('/gamification/me'), []);
  if (error) return <ErrorState error={error} onRetry={reload} />;
  const earned = g ? g.badges.filter((b) => b.earnedAt).length : 0;
  return (
    <>
      <PageHeader title="Achievements" subtitle="Earn XP for learning, keep your streak alive and unlock badges." />
      {!g ? <Skeleton h={180} r={16} /> : (
        <>
          <div className="grid mb" style={{ gridTemplateColumns: '1.6fr 1fr' }}>
            <Card>
              <div className="row gap-lg wrap">
                <Ring value={g.pct} size={120} label="Level progress" />
                <div className="grow" style={{ minWidth: 220 }}>
                  <div className="row gap-sm"><h2 style={{ margin: 0 }}>Level {g.level}</h2><Badge tone="brand">{g.xp} XP</Badge></div>
                  <p className="muted small" style={{ margin: '6px 0 12px' }}>{g.needed - g.current} XP to level {g.level + 1}</p>
                  <div className="xpbar" role="progressbar" aria-valuenow={g.pct} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${g.pct}%` }} /></div>
                  <div className="row gap wrap mt small muted"><span>Lesson +10</span><span>Quiz +5</span><span>Pass +25</span><span>Perfect +15</span><span>Certificate +100</span></div>
                </div>
              </div>
            </Card>
            <Card className="col" style={{ justifyContent: 'center', gap: 12 }}>
              <div className="streak"><LuFlame size={22} /> {g.streak}-day streak</div>
              <span className="muted small">Longest streak: <b>{g.longestStreak}</b> days · Learn something every day (UTC) to keep it going. Hit 7 days for a +20 XP bonus.</span>
              <span className="small"><b>{earned}</b> of {g.badges.length} badges earned</span>
            </Card>
          </div>
          <h3 className="mb">Badges</h3>
          <div className="badge-grid mb">
            {g.badges.map((b) => { const Icon = ICON[b.icon] || LuStar; const got = !!b.earnedAt; return (
              <div key={b.key} className={`badge-tile ${got ? '' : 'locked'}`} title={b.desc}>
                <div className="medal">{got ? <Icon /> : <LuLock />}</div><b className="small">{b.name}</b><div className="muted tiny">{got ? `Earned ${fmtDate(b.earnedAt)}` : b.desc}</div>
              </div>); })}
          </div>
        </>)}
      <Leaderboard />
    </>
  );
}
