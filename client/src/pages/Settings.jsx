import { useEffect, useState } from 'react';
import { LuUser, LuPalette, LuShield, LuSun, LuMoon, LuMonitor, LuSmartphone, LuCheck, LuRotateCcw, LuSlidersHorizontal } from 'react-icons/lu';
import { api } from '../lib/api';
import { useAuth, useTheme, useToast } from '../lib/contexts';
import { useSearchParams } from '../lib/router';
import { isSoundEnabled, setSoundEnabled, sound, subscribeSound } from '../lib/sound';
import { DEFAULT_CUSTOM, THEME_PRESETS } from '../lib/themes';
import { AiMark, Avatar, Badge, Button, Card, Field, Input, PageHeader, Progress, Tabs, Textarea, cx } from '../components/ui';
import { FileDrop } from '../components/files';

function TwoFactor() {
  const { user, setUser } = useAuth();
  const toast = useToast();
  const [setup, setSetup] = useState(null);
  const [code, setCode] = useState('');
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const run = async (fn, okMsg) => { setBusy(true); try { await fn(); toast.success(okMsg); } catch (e) { toast.error(e); } finally { setBusy(false); } };
  const enabled = user.twoFactor?.enabled;
  return (
    <Card style={{ maxWidth: 640 }} className="mt">
      <div className="row between wrap gap"><div className="row gap"><LuSmartphone size={22} style={{ color: 'var(--brand)' }} /><div><h3 style={{ margin: 0 }}>Two-factor authentication</h3><span className="muted small">Protect your account with a code from an authenticator app.</span></div></div>{enabled ? <Badge tone="ok">On</Badge> : <Badge>Off</Badge>}</div>
      {!enabled && !setup && <div className="mt"><Button onClick={() => run(async () => setSetup(await api.post('/auth/2fa/setup')), 'Scan the QR code to continue')} loading={busy}>Set up two-factor</Button></div>}
      {!enabled && setup && (
        <div className="mt">
          <div className="row gap-lg wrap"><img src={setup.qr} alt="QR code for your authenticator app" width="180" height="180" style={{ borderRadius: 12, background: '#fff', padding: 6 }} />
            <div className="grow" style={{ minWidth: 220 }}><p className="small muted">1. Scan the QR code with Google Authenticator, Authy or 1Password.<br />2. Enter the 6-digit code it shows.</p><p className="tiny faint" style={{ wordBreak: 'break-all' }}>Can't scan? Enter this key manually: <b>{setup.secret}</b></p>
              <form onSubmit={(e) => { e.preventDefault(); run(async () => { const d = await api.post('/auth/2fa/enable', { code }); setUser(d.user); setSetup(null); setCode(''); }, 'Two-factor authentication is on'); }}>
                <Field label="6-digit code"><Input inputMode="numeric" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} style={{ letterSpacing: '.4em', textAlign: 'center', fontWeight: 700 }} /></Field>
                <Button type="submit" loading={busy} disabled={code.length !== 6}>Turn on</Button></form></div></div>
        </div>)}
      {enabled && (
        <form className="mt" onSubmit={(e) => { e.preventDefault(); run(async () => { const d = await api.post('/auth/2fa/disable', { password: pw, code }); setUser(d.user); setPw(''); setCode(''); }, 'Two-factor authentication is off'); }}>
          <p className="small muted">To turn it off, confirm your password and a current code.</p>
          <div className="grid g2" style={{ gap: 12 }}><Field label="Password"><Input type="password" value={pw} onChange={(e) => setPw(e.target.value)} required /></Field><Field label="Authenticator code"><Input inputMode="numeric" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} required /></Field></div>
          <Button variant="danger" type="submit" loading={busy} disabled={code.length !== 6}>Turn off two-factor</Button>
        </form>)}
    </Card>
  );
}

export default function Settings() {
  const { user, setUser } = useAuth();
  const { theme, setTheme, palette, setPalette, customColors, setCustomColors } = useTheme();
  const toast = useToast();
  const initialTab = useSearchParams().get('tab');
  const [tab, setTab] = useState(['profile', 'appearance', 'security'].includes(initialTab) ? initialTab : 'profile');
  useEffect(() => { if (['profile', 'appearance', 'security'].includes(initialTab)) setTab(initialTab); }, [initialTab]);
  const [p, setP] = useState({ firstName: user.firstName, lastName: user.lastName, bio: user.bio || '', avatarUrl: user.avatarUrl || '' });
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '' });
  const [busy, setBusy] = useState(false);
  const [sfx, setSfx] = useState(isSoundEnabled);
  useEffect(() => subscribeSound(setSfx), []);

  const save = async (patch, msg = 'Saved') => {
    setBusy(true);
    try { const d = await api.patch('/users/me', patch); setUser(d.user); toast.success(msg); } catch (e) { toast.error(e); } finally { setBusy(false); }
  };
  const syncAppearance = (prefs) => {
    api.patch('/users/me', { preferences: prefs }).then((d) => setUser(d.user)).catch(() => { });
  };
  const pickPreset = (id) => {
    setPalette(id);
    syncAppearance({ palette: id });
    toast.success(`Theme updated to ${THEME_PRESETS.find((x) => x.id === id)?.name || 'Custom'}`);
  };
  const updateCustom = (key, hex) => {
    const next = { ...customColors, [key]: hex };
    setCustomColors(next);
    setPalette('custom');
    syncAppearance({ palette: 'custom', customColors: next });
  };

  return (
    <>
      <PageHeader title="Settings" subtitle="Manage your profile, appearance and security." />
      <Tabs value={tab} onChange={setTab} tabs={[{ id: 'profile', label: 'Profile', icon: LuUser }, { id: 'appearance', label: 'Appearance', icon: LuPalette }, { id: 'security', label: 'Security', icon: LuShield }]} />
      {tab === 'profile' && (
        <Card style={{ maxWidth: 640 }}>
          <div className="row gap mb"><Avatar name={user.fullName} src={user.avatarUrl} size="lg" /><div><b>{user.fullName}</b><div className="muted small">{user.email} · @{user.username}</div><Badge tone="brand" className="mt">{user.role}</Badge></div></div>
          <form onSubmit={(e) => { e.preventDefault(); save({ ...p, avatarUrl: p.avatarUrl || '' }, 'Profile updated'); }}>
            <div className="grid g2" style={{ gap: 12 }}><Field label="First name"><Input value={p.firstName} onChange={(e) => setP({ ...p, firstName: e.target.value })} required /></Field><Field label="Last name"><Input value={p.lastName} onChange={(e) => setP({ ...p, lastName: e.target.value })} required /></Field></div>
            <Field label="Profile photo"><FileDrop purpose="avatar" shape="circle" compact hint="shown in live classes when your camera is off" value={p.avatarUrl ? { url: p.avatarUrl, kind: 'image', name: 'Profile photo' } : null} onChange={(f) => setP({ ...p, avatarUrl: f ? f.url : '' })} /></Field>
            <Field label="Bio"><Textarea value={p.bio} maxLength={500} onChange={(e) => setP({ ...p, bio: e.target.value })} /></Field>
            <Button type="submit" loading={busy}>Save changes</Button>
          </form>
        </Card>
      )}
      {tab === 'appearance' && (
        <div className="col gap" style={{ maxWidth: 880 }}>
          <Card>
            <h3>Display mode</h3><p className="muted small">Choose light, dark, or match your system preference.</p>
            <div className="grid g3">
              {[['light', 'Light', LuSun], ['dark', 'Dark', LuMoon], ['system', 'System', LuMonitor]].map(([v, l, Icon]) => (
                <button key={v} type="button" className={cx('option', theme === v && 'sel')} style={{ flexDirection: 'column', margin: 0, padding: 18 }} onClick={() => { sound.tap(); setTheme(v); syncAppearance({ theme: v }); }} aria-pressed={theme === v}><Icon size={22} />{l}</button>
              ))}
            </div>
          </Card>

          <Card>
            <div className="row between wrap gap mb">
              <div><h3 style={{ margin: 0 }}>Color combinations</h3><p className="muted small" style={{ margin: '4px 0 0' }}>Pick a curated gradient palette for buttons, badges, charts and accents.</p></div>
              <Badge tone="brand">{palette === 'custom' ? 'Custom palette' : (THEME_PRESETS.find((x) => x.id === palette)?.name || 'Aurora Indigo')}</Badge>
            </div>
            <div className="theme-grid">
              {THEME_PRESETS.map((preset) => (
                <button key={preset.id} type="button" className={cx('theme-card', palette === preset.id && 'sel')} onClick={() => pickPreset(preset.id)}>
                  <div className="theme-bar" style={{ background: `linear-gradient(135deg, ${preset.brand} 0%, ${preset.brand2} 55%, ${preset.brand3} 120%)` }}>
                    {palette === preset.id && <span className="theme-check"><LuCheck /></span>}
                  </div>
                  <div className="row between gap-sm">
                    <div><b className="small">{preset.name}</b><div className="tiny muted">{preset.tagline}</div></div>
                    <span className="theme-dots"><i style={{ background: preset.brand }} /><i style={{ background: preset.brand2 }} /><i style={{ background: preset.brand3 }} /></span>
                  </div>
                </button>
              ))}
            </div>

            <hr className="divider" />
            <div className="row between wrap gap mb">
              <div className="row gap-sm"><LuSlidersHorizontal style={{ color: 'var(--brand)' }} /><div><h4 style={{ margin: 0 }}>Custom color combo</h4><span className="tiny muted">Build your own 3-stop gradient palette</span></div></div>
              <Button size="sm" variant="ghost" icon={LuRotateCcw} onClick={() => { setCustomColors(DEFAULT_CUSTOM); pickPreset('aurora'); }}>Reset default</Button>
            </div>
            <div className="grid g3">
              {[['brand', 'Primary'], ['brand2', 'Secondary'], ['brand3', 'Highlight']].map(([k, label]) => (
                <label key={k} className="color-well">
                  <input type="color" value={customColors[k]} onChange={(e) => updateCustom(k, e.target.value)} aria-label={`${label} color`} />
                  <div className="grow"><b className="small">{label}</b><div className="tiny muted" style={{ fontFamily: 'monospace' }}>{customColors[k].toUpperCase()}</div></div>
                </label>
              ))}
            </div>

            <div className="theme-preview-stage mt">
              <div className="card glass theme-preview-card">
                <div className="row between wrap gap mb">
                  <div className="row gap-sm"><AiMark style={{ color: 'var(--brand)' }} /><b>Live Glass Preview</b><Badge tone="brand">Active theme</Badge></div>
                  <div className="row gap-sm"><Button size="sm" variant="ghost" type="button">Secondary</Button><Button size="sm" type="button">Primary action</Button></div>
                </div>
                <Progress value={72} />
              </div>
            </div>
          </Card>

          <Card>
            <div className="col gap">
              <label className="row between" style={{ cursor: 'pointer' }}><span><b>UI sound effects</b><div className="muted small">Subtle glass taps, chimes, and feedback sounds.</div></span>
                <input type="checkbox" className="ios-switch" checked={sfx} onChange={(e) => { const next = e.target.checked; setSoundEnabled(next); if (next) sound.toggle(true); }} /></label>
              <hr className="divider" style={{ margin: '4px 0' }} />
              <label className="row between" style={{ cursor: 'pointer' }}><span><b>Email notifications</b><div className="muted small">Receive important updates by email.</div></span>
                <input type="checkbox" className="ios-switch" checked={user.preferences?.emailNotifications ?? true} onChange={(e) => { sound.toggle(e.target.checked); save({ preferences: { emailNotifications: e.target.checked } }, 'Preference saved'); }} /></label>
            </div>
          </Card>
        </div>
      )}
      {tab === 'security' && (
        <Card style={{ maxWidth: 640 }}>
          <h3>Change password</h3>
          <form onSubmit={async (e) => { e.preventDefault(); setBusy(true); try { await api.post('/auth/change-password', pw); toast.success('Password changed. Other devices were signed out.'); setPw({ currentPassword: '', newPassword: '' }); } catch (er) { toast.error(er); } finally { setBusy(false); } }}>
            <Field label="Current password"><Input type="password" autoComplete="current-password" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} required /></Field>
            <Field label="New password"><Input type="password" autoComplete="new-password" value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} required minLength={8} /></Field>
            <Button type="submit" loading={busy}>Update password</Button>
          </form>
        </Card>
      )}
      {tab === 'security' && <TwoFactor />}
    </>
  );
}
