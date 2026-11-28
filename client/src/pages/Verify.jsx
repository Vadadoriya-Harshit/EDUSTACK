import { useEffect, useState } from 'react';
import { LuBadgeCheck, LuBadgeX, LuSearch } from 'react-icons/lu';
import { api } from '../lib/api';
import { useNavigate } from '../lib/router';
import { fmtDate } from '../lib/hooks';
import { Button, Card, Field, Input } from '../components/ui';

export default function Verify({ certId }) {
  const nav = useNavigate();
  const [id, setId] = useState(certId || '');
  const [state, setState] = useState(null);
  const [busy, setBusy] = useState(false);
  const check = async (value) => {
    setBusy(true);
    try { setState({ ok: true, cert: (await api.get(`/courses/certificates/verify/${encodeURIComponent(value.trim())}`)).certificate }); }
    catch (e) { setState({ ok: false, message: e.message }); } finally { setBusy(false); }
  };
  useEffect(() => { if (certId) check(certId); }, [certId]); // eslint-disable-line
  return (
    <div className="container" style={{ padding: '56px 20px', maxWidth: 640 }}>
      <div className="section-head" style={{ marginBottom: 24 }}><h1 style={{ fontSize: '2rem' }}>Verify a certificate</h1><p className="muted">Enter the certificate ID printed on the document, or scan its QR code.</p></div>
      <Card>
        <form onSubmit={(e) => { e.preventDefault(); if (id.trim()) { nav(`/verify/${encodeURIComponent(id.trim())}`); if (id.trim() === certId) check(id); } }}>
          <Field label="Certificate ID" htmlFor="cid"><Input id="cid" value={id} onChange={(e) => setId(e.target.value)} placeholder="ES-1A2B3C4D5E" /></Field>
          <Button type="submit" loading={busy} icon={LuSearch} block>Verify</Button>
        </form>
      </Card>
      {state && (
        <Card className="mt" style={{ borderColor: state.ok ? 'var(--ok)' : 'var(--bad)' }}>
          {state.ok ? (
            <div className="col gap">
              <div className="row gap"><LuBadgeCheck size={40} style={{ color: 'var(--ok)' }} /><div><h3 style={{ margin: 0 }}>Valid certificate</h3><span className="muted small">Issued by EduStack</span></div></div>
              <div className="grid g2" style={{ gap: 12 }}>
                {[['Awarded to', state.cert.studentName], ['Course', state.cert.courseName], ['Instructor', state.cert.instructorName], ['Issued on', fmtDate(state.cert.issuedAt)]].map(([k, v]) => <div key={k}><div className="faint tiny">{k}</div><b>{v}</b></div>)}
              </div>
            </div>
          ) : <div className="row gap"><LuBadgeX size={40} style={{ color: 'var(--bad)' }} /><div><h3 style={{ margin: 0 }}>Not found</h3><span className="muted small">{state.message}</span></div></div>}
        </Card>
      )}
    </div>
  );
}
