// Minimal History-API router (no external dependency).
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

const RouterCtx = createContext(null);

export function matchPath(pattern, pathname) {
  const a = pattern.split('/').filter(Boolean);
  const b = pathname.split('/').filter(Boolean);
  if (pattern.endsWith('/*')) {
    a.pop();
    if (b.length < a.length) return null;
  } else if (a.length !== b.length) return null;
  const params = {};
  for (let i = 0; i < a.length; i += 1) {
    if (a[i].startsWith(':')) params[a[i].slice(1)] = decodeURIComponent(b[i]);
    else if (a[i] !== b[i]) return null;
  }
  return params;
}

export function RouterProvider({ children }) {
  const [loc, setLoc] = useState({ pathname: window.location.pathname, search: window.location.search });
  useEffect(() => {
    const on = () => setLoc({ pathname: window.location.pathname, search: window.location.search });
    window.addEventListener('popstate', on);
    return () => window.removeEventListener('popstate', on);
  }, []);
  const navigate = useCallback((to, { replace = false } = {}) => {
    window.history[replace ? 'replaceState' : 'pushState']({}, '', to);
    setLoc({ pathname: window.location.pathname, search: window.location.search });
    window.scrollTo({ top: 0 });
  }, []);
  const value = useMemo(() => ({ ...loc, navigate }), [loc, navigate]);
  return <RouterCtx.Provider value={value}>{children}</RouterCtx.Provider>;
}

export const useRouter = () => useContext(RouterCtx);
export const useNavigate = () => useContext(RouterCtx).navigate;
export const useSearchParams = () => new URLSearchParams(useContext(RouterCtx).search);

export function Link({ to, replace, onClick, children, ...rest }) {
  const { navigate } = useRouter();
  return (
    <a
      href={to}
      {...rest}
      onClick={(e) => {
        onClick?.(e);
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || rest.target === '_blank') return;
        e.preventDefault();
        navigate(to, { replace });
      }}
    >
      {children}
    </a>
  );
}

export function Redirect({ to }) {
  const { navigate } = useRouter();
  useEffect(() => { navigate(to, { replace: true }); }, [to, navigate]);
  return null;
}

// First matching route wins. route = { path, element: (params) => node }
export function Routes({ routes, fallback }) {
  const { pathname } = useRouter();
  for (const r of routes) {
    const params = matchPath(r.path, pathname);
    if (params) return r.element(params);
  }
  return fallback;
}
