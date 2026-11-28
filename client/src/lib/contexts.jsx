import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { LuCheck, LuInfo, LuTrophy, LuTriangleAlert, LuX } from 'react-icons/lu';
import { api } from './api';
import { sound } from './sound';
import { applyPaletteVars, DEFAULT_CUSTOM } from './themes';

/* ---------------- Auth ---------------- */
const AuthCtx = createContext(null);
export const useAuth = () => useContext(AuthCtx);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const themeCtx = useTheme();

  const syncUserTheme = useCallback((u) => {
    const prefs = u?.preferences;
    if (!prefs || !themeCtx) return;
    if (prefs.theme && !localStorage.getItem('edustack-theme')) themeCtx.setTheme(prefs.theme);
    if (prefs.palette && !localStorage.getItem('edustack-palette')) {
      if (prefs.customColors?.brand) themeCtx.setCustomColors(prefs.customColors);
      themeCtx.setPalette(prefs.palette);
    }
  }, [themeCtx]);

  useEffect(() => {
    api.get('/auth/me').then((d) => { setUser(d.user); syncUserTheme(d.user); }).catch(() => setUser(null)).finally(() => setLoading(false));
    const expired = () => setUser(null);
    window.addEventListener('auth:expired', expired);
    return () => window.removeEventListener('auth:expired', expired);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const value = useMemo(() => ({
    user, loading, setUser,
    // Returns { requires2fa: true } when the account has two-factor enabled and no code was supplied.
    async login(email, password, code) {
      const d = await api.post('/auth/login', { email, password, ...(code ? { code } : {}) });
      if (d.requires2fa) return { requires2fa: true };
      setUser(d.user);
      if (d.user?.preferences?.palette) {
        if (d.user.preferences.customColors?.brand) themeCtx?.setCustomColors(d.user.preferences.customColors);
        themeCtx?.setPalette(d.user.preferences.palette);
      }
      if (d.user?.preferences?.theme) themeCtx?.setTheme(d.user.preferences.theme);
      return d.user;
    },
    async verifyOtp(email, otp) { const d = await api.post('/auth/verify-otp', { email, otp }); setUser(d.user); return d.user; },
    async logout() { await api.post('/auth/logout').catch(() => {}); setUser(null); },
  }), [user, loading, themeCtx]);
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

/* ---------------- Theme ---------------- */
const ThemeCtx = createContext(null);
export const useTheme = () => useContext(ThemeCtx);

const readCustom = () => {
  try {
    const raw = JSON.parse(localStorage.getItem('edustack-custom-colors') || '{}');
    if (raw.brand && raw.brand2 && raw.brand3) return raw;
  } catch { /* ignore */ }
  return DEFAULT_CUSTOM;
};

export function ThemeProvider({ children }) {
  const [theme, setThemeState] = useState(() => localStorage.getItem('edustack-theme') || 'system');
  const [palette, setPaletteState] = useState(() => localStorage.getItem('edustack-palette') || 'aurora');
  const [customColors, setCustomState] = useState(readCustom);

  const applyAll = useCallback((t, p, c) => {
    const dark = t === 'dark' || (t === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    applyPaletteVars(p, c, dark);
  }, []);

  useEffect(() => {
    applyAll(theme, palette, customColors);
    const mq = matchMedia('(prefers-color-scheme: dark)');
    const on = () => theme === 'system' && applyAll('system', palette, customColors);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [theme, palette, customColors, applyAll]);

  const setTheme = useCallback((t) => { localStorage.setItem('edustack-theme', t); setThemeState(t); }, []);
  const toggle = useCallback(() => setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'), [setTheme]);
  const setPalette = useCallback((p) => { localStorage.setItem('edustack-palette', p); setPaletteState(p); }, []);
  const setCustomColors = useCallback((c) => { localStorage.setItem('edustack-custom-colors', JSON.stringify(c)); setCustomState(c); }, []);

  return <ThemeCtx.Provider value={{ theme, setTheme, toggle, palette, setPalette, customColors, setCustomColors }}>{children}</ThemeCtx.Provider>;
}

/* ---------------- Toasts + confirm dialog ---------------- */
const UiCtx = createContext(null);
export const useToast = () => useContext(UiCtx).toast;
export const useConfirm = () => useContext(UiCtx).confirm;

const ICONS = { success: LuCheck, error: LuTriangleAlert, info: LuInfo, reward: LuTrophy };

export function UiProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const [dialog, setDialog] = useState(null);
  const idRef = useRef(0);

  const push = useCallback((type, message) => {
    const id = ++idRef.current;
    setToasts((t) => [...t.slice(-3), { id, type, message }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), type === 'error' ? 6000 : 3500);
  }, []);
  const toast = useMemo(() => ({
    success: (m) => { sound.success(); push('success', m); },
    error: (m) => { sound.error(); push('error', m?.message || m); },
    info: (m) => { sound.tap(); push('info', m); },
    // Shows XP / level-up / badge rewards returned by the API (ignored when null).
    reward: (r) => {
      if (!r) return;
      const parts = [`+${r.xp} XP`];
      if (r.leveledUp) parts.push(`Level ${r.level}!`);
      (r.badges || []).forEach((b) => parts.push(`Badge: ${b.name}`));
      sound.reward();
      push('reward', parts.join('  ·  '));
    },
  }), [push]);
  const confirm = useCallback((opts) => new Promise((resolve) => setDialog({ ...opts, resolve })), []);
  const close = (v) => { dialog.resolve(v); setDialog(null); };

  return (
    <UiCtx.Provider value={{ toast, confirm }}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {toasts.map((t) => {
          const Icon = ICONS[t.type];
          return (
            <div key={t.id} className={`toast toast-${t.type}`}>
              <Icon /> <span>{t.message}</span>
              <button className="icon-btn" aria-label="Dismiss" onClick={() => setToasts((x) => x.filter((y) => y.id !== t.id))}><LuX /></button>
            </div>
          );
        })}
      </div>
      {dialog && (
        <div className="overlay" onClick={() => close(false)}>
          <div className="modal modal-sm" role="alertdialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <h3>{dialog.title || 'Are you sure?'}</h3>
            <p className="muted">{dialog.message}</p>
            <div className="row end gap">
              <button className="btn btn-ghost" onClick={() => close(false)}>Cancel</button>
              <button className={`btn ${dialog.danger ? 'btn-danger' : 'btn-primary'}`} autoFocus onClick={() => close(true)}>{dialog.confirmText || 'Confirm'}</button>
            </div>
          </div>
        </div>
      )}
    </UiCtx.Provider>
  );
}
