import { useState } from 'react';
import { LuUsers } from 'react-icons/lu';
import { api } from '../lib/api';
import { useToast } from '../lib/contexts';
import { useAsync } from '../lib/hooks';
import { AiMark, Badge, Button, ErrorState, Modal, Select, Skeleton } from './ui';

export function ClassSummary({ course, live, onClose }) {
  const toast = useToast();
  const [lang, setLang] = useState('');
  const { data, error, loading, reload } = useAsync(() => api.get(`/ai/live/${course._id}/${live._id}/summary`), [live._id]);
  const [busy, setBusy] = useState(false);
  const [fresh, setFresh] = useState(null);
  const gen = async () => { setBusy(true); try { const r = await api.post(`/ai/live/${course._id}/${live._id}/summary`, { regenerate: true, language: lang || undefined }); setFresh(r.summary); reload(); } catch (e) { toast.error(e); } finally { setBusy(false); } };
  const sm = fresh || data?.summary;
  const st = data?.stats;
  return (
    <Modal title={`Class summary: ${live.title}`} onClose={onClose} wide>
      {loading && !data ? <Skeleton h={160} /> : error ? <ErrorState error={error} onRetry={reload} /> : (<>
        {st && <div className="row gap wrap mb"><Badge><LuUsers /> {st.attendees} attended</Badge><Badge>💬 {st.messages} messages</Badge><Badge>🎉 {st.reactions} reactions</Badge><Badge>✋ {st.hands} hands</Badge><Badge tone={st.captions ? 'ok' : 'warn'}>{st.captions} caption lines</Badge></div>}
        <div className="row gap wrap mb"><Select value={lang} onChange={(e) => setLang(e.target.value)} style={{ width: 170 }} aria-label="Language"><option value="">Original language</option><option>English</option><option>Hindi</option><option>Gujarati</option><option>Marathi</option><option>Tamil</option></Select><Button icon={AiMark} loading={busy} onClick={gen}>{sm ? 'Regenerate' : 'Generate AI summary'}</Button></div>
        {sm ? (<div className="col gap"><p>{sm.overview}</p>
          {sm.keyPoints.length > 0 && <div><b>Key points</b><ul className="muted">{sm.keyPoints.map((k) => <li key={k}>{k}</li>)}</ul></div>}
          {sm.actionItems.length > 0 && <div><b>Action items</b><ul className="muted">{sm.actionItems.map((k) => <li key={k}>{k}</li>)}</ul></div>}
          {sm.questions.length > 0 && <div><b>Questions asked</b><ul className="muted">{sm.questions.map((k) => <li key={k}>{k}</li>)}</ul></div>}</div>)
          : <p className="muted small">No summary yet. Live captions (Chrome/Edge) and chat are used to build it.</p>}
      </>)}
    </Modal>
  );
}

