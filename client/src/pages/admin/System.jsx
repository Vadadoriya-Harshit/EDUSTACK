import { useEffect } from 'react';
import { LuServer, LuDatabase, LuCpu, LuMemoryStick, LuCircleCheck, LuCircleX, LuMail, LuCreditCard, LuImage } from 'react-icons/lu';
import { api } from '../../lib/api';
import { useAsync } from '../../lib/hooks';
import { AiMark, Badge, Card, ErrorState, PageHeader, Skeleton, Stat } from '../../components/ui';

const fmtUp = (s) => { const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60); return `${d ? `${d}d ` : ''}${h}h ${m}m`; };

export default function AdminSystem() {
  const { data: d, error, reload } = useAsync(() => api.get('/admin/system'), []);
  useEffect(() => { const t = setInterval(reload, 15000); return () => clearInterval(t); }, [reload]);
  if (error) return <ErrorState error={error} onRetry={reload} />;
  return (
    <>
      <PageHeader title="System health" subtitle="Auto-refreshes every 15 seconds." actions={d && <Badge tone={d.status === 'healthy' ? 'ok' : 'bad'}>{d.status === 'healthy' ? '● All systems operational' : '● Degraded'}</Badge>} />
      {!d ? <div className="grid g4">{[1, 2, 3, 4].map((i) => <Skeleton key={i} h={120} r={16} />)}</div> : (
        <>
          <div className="grid g4">
            <Stat icon={LuServer} value={fmtUp(d.uptimeSec)} label={`Uptime · Node ${d.node}`} />
            <Stat icon={LuDatabase} value={`${d.database.latencyMs} ms`} label={d.database.connected ? 'Database latency' : 'Database offline'} />
            <Stat icon={LuMemoryStick} value={`${d.memory.heapUsedMb} MB`} label={`Heap · RSS ${d.memory.rssMb} MB`} />
            <Stat icon={LuCpu} value={d.cpuLoad.toFixed(2)} label="CPU load (1 min)" />
          </div>
          <Card className="mt"><div className="card-title"><h3>Integrations</h3><span className="muted small">Environment: {d.env}</span></div>
            <div className="grid g4">{[
              ['EduStack AI', d.integrations.gemini, AiMark, null],
              ['Email', d.integrations.email, LuMail, null],
              ['Razorpay payments', d.integrations.razorpay, LuCreditCard, d.integrations.razorpay ? 'Configured' : 'Demo fallback active'],
              ['ImageKit storage', d.integrations.imagekit, LuImage, null],
            ].map(([n, on, Icon, label]) => (
              <div key={n} className="row gap card" style={{ padding: 14 }}><Icon style={{ color: 'var(--brand)', fontSize: 22 }} /><div className="grow"><b>{n}</b><div className="muted tiny">{label || (on ? 'Configured' : 'Not configured')}</div></div>{on ? <LuCircleCheck style={{ color: 'var(--ok)' }} /> : <LuCircleX style={{ color: 'var(--ink-3)' }} />}</div>))}</div></Card>
        </>)}
    </>
  );
}
