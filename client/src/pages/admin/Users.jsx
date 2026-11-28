import { useState, useEffect } from 'react';
import { LuDownload, LuEye, LuEyeOff, LuTrash2, LuUserPlus, LuUsers } from 'react-icons/lu';
import { api } from '../../lib/api';
import { useConfirm, useToast, useAuth } from '../../lib/contexts';
import { useAsync, useDebounced, fmtDate, timeAgo } from '../../lib/hooks';
import { Avatar, Badge, Button, DataTable, DateInput, EmptyState, ErrorState, Field, Input, Modal, PageHeader, Pagination, SearchBox, Select, SkeletonRows } from '../../components/ui';

const BLANK_USER = { role: 'student', firstName: '', lastName: '', username: '', email: '', dob: '', password: '' };

function CreateUserModal({ onClose, onCreated }) {
  const toast = useToast();
  const [f, setF] = useState(BLANK_USER);
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post('/admin/users', { ...f, email: f.email.trim(), ...(f.dob ? { dob: f.dob } : { dob: undefined }) });
      toast.success('User created');
      onCreated();
      onClose();
    } catch (err) {
      toast.error(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="Create new user" onClose={onClose}>
      <form onSubmit={submit}>
        <Field label="Role" htmlFor="nu-role">
          <Select id="nu-role" value={f.role} onChange={set('role')}>
            <option value="student">Student</option>
            <option value="instructor">Instructor</option>
            <option value="admin">Admin</option>
          </Select>
        </Field>
        <div className="grid g2" style={{ gap: 12 }}>
          <Field label="First name" htmlFor="nu-fn"><Input id="nu-fn" value={f.firstName} onChange={set('firstName')} required maxLength={50} /></Field>
          <Field label="Last name" htmlFor="nu-ln"><Input id="nu-ln" value={f.lastName} onChange={set('lastName')} required maxLength={50} /></Field>
        </div>
        <Field label="Username" htmlFor="nu-un"><Input id="nu-un" value={f.username} onChange={set('username')} required minLength={3} maxLength={30} pattern="[A-Za-z0-9]+" title="Letters and numbers only" /></Field>
        <Field label="Email" htmlFor="nu-em"><Input id="nu-em" type="email" value={f.email} onChange={set('email')} required /></Field>
        <Field label="Password" htmlFor="nu-pw">
          <div style={{ position: 'relative' }}>
            <Input id="nu-pw" type={showPw ? 'text' : 'password'} value={f.password} onChange={set('password')} required minLength={8} maxLength={128} style={{ paddingRight: 44 }} />
            <button type="button" className="icon-btn" aria-label={showPw ? 'Hide password' : 'Show password'} style={{ position: 'absolute', right: 4, top: 4 }} onClick={() => setShowPw((s) => !s)}>{showPw ? <LuEyeOff /> : <LuEye />}</button>
          </div>
          <span className="tiny faint">8+ characters with at least one letter and one number.</span>
        </Field>
        <Field label="Date of birth (optional)" htmlFor="nu-dob"><DateInput id="nu-dob" value={f.dob} onChange={set('dob')} max={new Date().toISOString().slice(0, 10)} /></Field>
        <div className="row end gap mt">
          <Button variant="ghost" type="button" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={busy} icon={LuUserPlus}>Create user</Button>
        </div>
      </form>
    </Modal>
  );
}

export default function AdminUsers() {
  const toast = useToast(); const confirm = useConfirm(); const { user: me } = useAuth();
  const [q, setQ] = useState(''); const [role, setRole] = useState(''); const [status, setStatus] = useState(''); const [sort, setSort] = useState('createdAt:desc'); const [page, setPage] = useState(1);
  const [createOpen, setCreateOpen] = useState(false);
  const dq = useDebounced(q);
  useEffect(() => { setPage(1); }, [dq, role, status, sort]);
  const { data, error, loading, reload } = useAsync(() => api.get('/admin/users', { q: dq, role, status, sort, page, limit: 12 }), [dq, role, status, sort, page]);
  const toggle = async (u) => {
    const blocked = !u.isBlocked;
    if (!(await confirm({ title: blocked ? `Block ${u.firstName}?` : `Restore ${u.firstName}?`, message: blocked ? 'They will be signed out immediately and cannot log in.' : 'They will be able to sign in again.', danger: blocked, confirmText: blocked ? 'Block user' : 'Restore' }))) return;
    try { await api.patch(`/admin/users/${u._id}/block`, { blocked }); toast.success(blocked ? 'User blocked' : 'User restored'); reload(); } catch (e) { toast.error(e); }
  };
  const changeRole = async (u, nextRole) => {
    if (nextRole === u.role) return;
    if (!(await confirm({
      title: `Change ${u.firstName}'s role?`,
      message: `Change ${u.email} from ${u.role} to ${nextRole}? They will need to sign in again.`,
      danger: nextRole === 'admin',
      confirmText: `Set as ${nextRole}`,
    }))) return;
    try { await api.patch(`/admin/users/${u._id}/role`, { role: nextRole }); toast.success(`Role updated to ${nextRole}`); reload(); } catch (e) { toast.error(e); }
  };
  const remove = async (u) => {
    if (!(await confirm({
      title: `Delete ${u.firstName} ${u.lastName}?`,
      message: `${u.email} and all their enrollments, submissions, notes, and any courses they created will be permanently removed.`,
      danger: true,
      confirmText: 'Delete user',
    }))) return;
    try { await api.del(`/admin/users/${u._id}`); toast.success('User deleted'); reload(); } catch (e) { toast.error(e); }
  };
  return (
    <>
      <PageHeader title="Users" subtitle="Create, search, filter and moderate accounts." actions={<><Button variant="ghost" icon={LuDownload} onClick={() => api.download(`/admin/export/users.csv?${new URLSearchParams({ ...(role && { role }), ...(status && { status }), ...(dq && { q: dq }) })}`, 'edustack-users.csv').catch(toast.error)}>Export CSV</Button><Button icon={LuUserPlus} onClick={() => setCreateOpen(true)}>New user</Button></>} />
      <div className="row gap wrap mb"><div className="grow" style={{ minWidth: 220 }}><SearchBox value={q} onChange={setQ} placeholder="Search name, email, username…" /></div>
        <Select value={role} onChange={(e) => setRole(e.target.value)} style={{ width: 150 }} aria-label="Role"><option value="">All roles</option><option value="student">Students</option><option value="instructor">Instructors</option><option value="admin">Admins</option></Select>
        <Select value={status} onChange={(e) => setStatus(e.target.value)} style={{ width: 150 }} aria-label="Status"><option value="">Any status</option><option value="active">Active</option><option value="blocked">Blocked</option></Select></div>
      {error ? <ErrorState error={error} onRetry={reload} /> : loading && !data ? <SkeletonRows n={8} /> : (
        <>
          <DataTable sort={sort} onSort={setSort} rows={data.items} empty={<EmptyState icon={LuUsers} title="No users match" />} columns={[
            { key: 'firstName', header: 'User', sortable: true, render: (u) => <div className="row gap"><Avatar name={`${u.firstName} ${u.lastName}`} src={u.avatarUrl} /><div><b>{u.firstName} {u.lastName}</b><div className="muted tiny">@{u.username} · {u.email}</div></div></div> },
            { key: 'role', header: 'Role', render: (u) => u._id === me._id ? <Badge tone="bad">{u.role}</Badge> : <Select aria-label={`Role for ${u.firstName} ${u.lastName}`} value={u.role} onChange={(e) => changeRole(u, e.target.value)} style={{ width: 132, padding: '6px 10px', fontSize: '.84rem', borderRadius: 10 }}><option value="student">student</option><option value="instructor">instructor</option><option value="admin">admin</option></Select> },
            { key: 'createdAt', header: 'Joined', sortable: true, render: (u) => fmtDate(u.createdAt) },
            { key: 'lastLoginAt', header: 'Last login', sortable: true, render: (u) => (u.lastLoginAt ? timeAgo(u.lastLoginAt) : 'never') },
            { key: 'isBlocked', header: 'Status', render: (u) => (u.isBlocked ? <Badge tone="bad">blocked</Badge> : <Badge tone="ok">active</Badge>) },
            { key: 'x', header: '', render: (u) => u.role === 'admin' || u._id === me._id ? null : <div className="row gap-sm"><Button size="sm" variant="ghost" onClick={() => toggle(u)}>{u.isBlocked ? 'Restore' : 'Block'}</Button><Button size="sm" variant="ghost" icon={LuTrash2} aria-label={`Delete ${u.firstName}`} onClick={() => remove(u)} style={{ color: 'var(--bad)' }}>Delete</Button></div> },
          ]} />
          <Pagination meta={data.meta} onPage={setPage} />
        </>)}
      {createOpen && <CreateUserModal onClose={() => setCreateOpen(false)} onCreated={reload} />}
    </>
  );
}
