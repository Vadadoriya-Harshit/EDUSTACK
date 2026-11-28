import { lazy, Suspense } from 'react';
import { Redirect, Routes, useRouter } from './lib/router';
import { useAuth } from './lib/contexts';
import { AppShell, PublicLayout, homeFor } from './components/layout';
import { EmptyState, Button } from './components/ui';
import { LuCompass } from 'react-icons/lu';
import { Link } from './lib/router';

import Landing from './pages/Landing';
import { Login, Register, Forgot } from './pages/Auth';
import Catalog from './pages/Catalog';
import CourseDetail from './pages/CourseDetail';
import Verify from './pages/Verify';
import StudentDashboard from './pages/student/Dashboard';
import MyCourses from './pages/student/MyCourses';
import Settings from './pages/Settings';
import Notifications from './pages/Notifications';
import Calendar from './pages/Calendar';
import Achievements from './pages/student/Achievements';

// Heavier / role-specific screens are code-split.
const Player = lazy(() => import('./pages/student/Player'));
const LiveRoom = lazy(() => import('./pages/LiveRoom'));
const Assistant = lazy(() => import('./pages/Assistant'));
const InstructorDashboard = lazy(() => import('./pages/instructor/Dashboard'));
const InstructorCourses = lazy(() => import('./pages/instructor/Courses'));
const CourseManage = lazy(() => import('./pages/instructor/CourseManage'));
const AdminOverview = lazy(() => import('./pages/admin/Overview'));
const AdminUsers = lazy(() => import('./pages/admin/Users'));
const AdminCourses = lazy(() => import('./pages/admin/Courses'));
const AdminActivity = lazy(() => import('./pages/admin/Activity'));
const AdminSystem = lazy(() => import('./pages/admin/System'));

const Splash = () => <div style={{ minHeight: '60vh', display: 'grid', placeItems: 'center' }}><span className="spinner" style={{ width: 32, height: 32, color: 'var(--brand)' }} /></div>;

function Guard({ roles, children }) {
  const { user, loading } = useAuth();
  const { pathname, search } = useRouter();
  if (loading) return <Splash />;
  if (!user) return <Redirect to={`/login?next=${encodeURIComponent(pathname + search)}`} />;
  if (roles && !roles.includes(user.role)) return <Redirect to={homeFor(user.role)} />;
  return <AppShell><Suspense fallback={<Splash />}>{children}</Suspense></AppShell>;
}
const pub = (el) => <PublicLayout>{el}</PublicLayout>;
const S = ['student'], I = ['instructor', 'admin'], A = ['admin'];

const routes = [
  { path: '/', element: () => pub(<Landing />) },
  { path: '/courses', element: () => pub(<Catalog />) },
  { path: '/courses/:id', element: (p) => pub(<CourseDetail id={p.id} />) },
  { path: '/verify', element: () => pub(<Verify />) },
  { path: '/verify/:certId', element: (p) => pub(<Verify certId={p.certId} />) },
  { path: '/login', element: () => <Login /> },
  { path: '/register', element: () => <Register /> },
  { path: '/forgot', element: () => <Forgot /> },

  { path: '/dashboard', element: () => <Guard roles={S}><StudentDashboard /></Guard> },
  { path: '/my-courses', element: () => <Guard roles={S}><MyCourses /></Guard> },
  { path: '/learn/:id', element: (p) => <Guard roles={['student', 'instructor', 'admin']}><Player id={p.id} /></Guard> },
  { path: '/live/:courseId/:liveId', element: (p) => <Guard><LiveRoom courseId={p.courseId} liveId={p.liveId} /></Guard> },

  { path: '/instructor', element: () => <Guard roles={I}><InstructorDashboard /></Guard> },
  { path: '/instructor/courses', element: () => <Guard roles={I}><InstructorCourses /></Guard> },
  { path: '/instructor/courses/:id', element: (p) => <Guard roles={I}><CourseManage id={p.id} /></Guard> },

  { path: '/admin', element: () => <Guard roles={A}><AdminOverview /></Guard> },
  { path: '/admin/users', element: () => <Guard roles={A}><AdminUsers /></Guard> },
  { path: '/admin/courses', element: () => <Guard roles={A}><AdminCourses /></Guard> },
  { path: '/admin/activity', element: () => <Guard roles={A}><AdminActivity /></Guard> },
  { path: '/admin/system', element: () => <Guard roles={A}><AdminSystem /></Guard> },

  { path: '/achievements', element: () => <Guard roles={S}><Achievements /></Guard> },
  { path: '/calendar', element: () => <Guard><Calendar /></Guard> },
  { path: '/assistant', element: () => <Guard><Assistant /></Guard> },
  { path: '/settings', element: () => <Guard><Settings /></Guard> },
  { path: '/notifications', element: () => <Guard><Notifications /></Guard> },
];

export default function App() {
  return (
    <Routes
      routes={routes}
      fallback={pub(<div className="container" style={{ padding: '80px 0' }}><EmptyState icon={LuCompass} title="Page not found" text="The page you are looking for does not exist or was moved." action={<Link to="/" className="btn btn-primary">Back to home</Link>} /></div>)}
    />
  );
}
