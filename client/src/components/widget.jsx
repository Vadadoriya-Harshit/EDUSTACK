import { useEffect, useState } from 'react';
import { LuX, LuExpand, LuPlus } from 'react-icons/lu';
import { useNavigate, useRouter } from '../lib/router';
import { ChatView } from './chat';
import { AiMark } from './ui';

// Floating quick-assistant available on every page. On a course page it automatically uses that course as context.
export default function AssistantWidget() {
  const { pathname } = useRouter();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const [chatId, setChatId] = useState(null);
  const courseId = /^\/(?:learn|instructor\/courses)\/([0-9a-f]{24})/.exec(pathname)?.[1] || '';
  useEffect(() => { setChatId(null); }, [courseId]); // new page context = fresh conversation
  if (pathname.startsWith('/assistant') || pathname.startsWith('/live')) return null;
  return (
    <>
      {open && (
        <div className="widget" role="dialog" aria-label="AI assistant">
          <div className="row gap-sm" style={{ padding: '10px 14px', borderBottom: '1px solid var(--line)' }}>
            <AiMark style={{ color: 'var(--brand)' }} /><b className="grow">Ask AI</b>{courseId && <span className="badge badge-brand">course context</span>}
            <button className="icon-btn" aria-label="New chat" onClick={() => setChatId(null)}><LuPlus /></button>
            <button className="icon-btn" aria-label="Open full view" onClick={() => { setOpen(false); nav(chatId ? `/assistant?chat=${chatId}` : '/assistant'); }}><LuExpand /></button>
            <button className="icon-btn" aria-label="Close assistant" onClick={() => setOpen(false)}><LuX /></button>
          </div>
          <ChatView compact chatId={chatId} onChatId={setChatId} settings={{ mode: courseId ? 'study' : 'general', courseId, language: '' }} />
        </div>)}
      <button className="fab" aria-label={open ? 'Close AI assistant' : 'Open AI assistant'} onClick={() => setOpen((o) => !o)}>{open ? <LuX /> : <AiMark size={24} />}</button>
    </>
  );
}
