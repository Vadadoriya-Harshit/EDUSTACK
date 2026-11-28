import { useId } from 'react';
import {
  LuAward,
  LuBookOpen,
  LuCheck,
  LuFlame,
  LuLock,
  LuShieldCheck,
  LuSparkles,
  LuUsers,
  LuVideo,
  LuZap,
} from 'react-icons/lu';
import { AiMark } from './ui';

/**
 * Custom spatial holographic SVG illustration for Login, Register (Student / Instructor)
 * and Forgot Password screens. Uses unique per-instance gradient IDs for safe reuse.
 */
export function AuthSceneSvg({ mode = 'login', userType = 'student', className = 'auth-svg' }) {
  const uid = useId().replace(/:/g, '');
  const isReg = mode === 'register';
  const isForgot = mode === 'forgot';
  const isInst = isReg && userType === 'instructor';

  const gGlass = `gGlass-${uid}`;
  const gGlass2 = `gGlass2-${uid}`;
  const gPrism = `gPrism-${uid}`;
  const gBeam = `gBeam-${uid}`;
  const gGlow = `gGlow-${uid}`;
  const gGold = `gGold-${uid}`;

  return (
    <svg className={className} viewBox="0 0 460 320" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={gGlass} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.48" />
          <stop offset="50%" stopColor="#ffffff" stopOpacity="0.16" />
          <stop offset="100%" stopColor="#e0f2fe" stopOpacity="0.06" />
        </linearGradient>
        <linearGradient id={gGlass2} x1="100%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.34" />
          <stop offset="100%" stopColor="#bae6fd" stopOpacity="0.08" />
        </linearGradient>
        <linearGradient id={gPrism} x1="15%" y1="0%" x2="85%" y2="100%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.82" />
          <stop offset="48%" stopColor="#bae6fd" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#c4b5fd" stopOpacity="0.22" />
        </linearGradient>
        <linearGradient id={gBeam} x1="0%" y1="50%" x2="100%" y2="50%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.12" />
          <stop offset="50%" stopColor="#ffffff" stopOpacity="0.96" />
          <stop offset="100%" stopColor="#bae6fd" stopOpacity="0.35" />
        </linearGradient>
        <radialGradient id={gGlow} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.52" />
          <stop offset="55%" stopColor="#e0f2fe" stopOpacity="0.14" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={gGold} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#fef08a" />
          <stop offset="100%" stopColor="#f59e0b" />
        </linearGradient>
      </defs>

      {/* Ambient spatial aura + tilted gyroscope orbits */}
      <circle cx="230" cy="160" r="142" fill={`url(#${gGlow})`} />
      <ellipse cx="230" cy="160" rx="188" ry="86" transform="rotate(-14 230 160)" stroke="rgba(255,255,255,0.22)" strokeWidth="1.2" strokeDasharray="5 8" className="svg-spin" />
      <ellipse cx="230" cy="160" rx="164" ry="72" transform="rotate(19 230 160)" stroke="rgba(255,255,255,0.28)" strokeWidth="1.1" strokeDasharray="2 7" className="svg-spin-rev" />
      <circle cx="230" cy="160" r="118" stroke="rgba(255,255,255,0.16)" strokeWidth="1" />

      {/* Sparkling constellations */}
      <g fill="#ffffff">
        <path d="M58 68 L62 78 L72 82 L62 86 L58 96 L54 86 L44 82 L54 78 Z" fillOpacity="0.72" className="svg-pulse" />
        <path d="M402 222 L405 229 L412 232 L405 235 L402 242 L399 235 L392 232 L399 229 Z" fillOpacity="0.78" className="svg-pulse" />
        <circle cx="386" cy="64" r="4" fillOpacity="0.6" className="svg-pulse" />
        <circle cx="66" cy="242" r="3.5" fillOpacity="0.55" />
      </g>

      {isForgot ? (
        /* ---------- FORGOT: Quantum Biometric Vault Shield ---------- */
        <g>
          {/* Floating frosted security layers */}
          <rect x="78" y="64" width="304" height="192" rx="30" fill={`url(#${gGlass})`} stroke="rgba(255,255,255,0.45)" strokeWidth="1.4" />
          <circle cx="230" cy="160" r="76" stroke="rgba(255,255,255,0.38)" strokeWidth="1.5" strokeDasharray="10 6" className="svg-spin" />
          <circle cx="230" cy="160" r="58" stroke="rgba(255,255,255,0.5)" strokeWidth="1.2" />

          {/* Hexagonal faceted shield core */}
          <path
            d="M230 88 L286 112 V158 C286 196 262 222 230 234 C198 222 174 196 174 158 V112 L230 88 Z"
            fill={`url(#${gPrism})`}
            stroke="#ffffff"
            strokeWidth="2.2"
          />
          <path d="M230 88 V234 M174 146 H286" stroke="rgba(255,255,255,0.28)" strokeWidth="1.1" />
          {/* Keyhole + Animated verification beam */}
          <circle cx="230" cy="144" r="11" fill="#ffffff" />
          <path d="M214 166 L225 177 L249 151" stroke="#0f172a" strokeOpacity="0.78" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />

          {/* Side telemetry chips */}
          <rect x="94" y="96" width="58" height="10" rx="5" fill="rgba(255,255,255,0.42)" />
          <rect x="94" y="114" width="42" height="8" rx="4" fill="rgba(255,255,255,0.24)" />
          <rect x="308" y="200" width="56" height="10" rx="5" fill="rgba(255,255,255,0.38)" />
          <circle cx="114" cy="206" r="14" fill="rgba(255,255,255,0.18)" stroke="rgba(255,255,255,0.45)" />
          <circle cx="114" cy="206" r="5" fill="#ffffff" className="svg-pulse" />
        </g>
      ) : isInst ? (
        /* ---------- REGISTER INSTRUCTOR: Isometric Broadcast & Course Studio ---------- */
        <g>
          {/* Back holographic telemetry slate */}
          <rect x="218" y="42" width="174" height="122" rx="22" transform="rotate(6 305 103)" fill={`url(#${gGlass2})`} stroke="rgba(255,255,255,0.42)" strokeWidth="1.3" />
          {/* Live audio spectrum bars */}
          {[0, 1, 2, 3, 4, 5, 6].map((i) => {
            const heights = [20, 38, 52, 30, 58, 42, 24];
            const h = heights[i];
            return (
              <rect
                key={i}
                x={244 + i * 18}
                y={128 - h}
                width="10"
                height={h}
                rx="5"
                fill="#ffffff"
                fillOpacity={0.38 + (i % 3) * 0.22}
                className="svg-bar"
                style={{ animationDelay: `${i * 0.16}s` }}
              />
            );
          })}

          {/* Primary isometric glass studio viewport */}
          <rect x="64" y="76" width="268" height="182" rx="26" fill={`url(#${gGlass})`} stroke="rgba(255,255,255,0.58)" strokeWidth="1.6" />
          {/* Stage live indicator pill */}
          <rect x="86" y="96" width="66" height="22" rx="11" fill="rgba(239,68,68,0.88)" />
          <circle cx="99" cy="107" r="4" fill="#ffffff" className="svg-pulse" />
          <rect x="108" y="104" width="32" height="6" rx="3" fill="#ffffff" />

          {/* Central Camera Aperture / Prism */}
          <circle cx="198" cy="170" r="48" fill="rgba(255,255,255,0.16)" stroke="rgba(255,255,255,0.55)" strokeWidth="1.6" />
          <circle cx="198" cy="170" r="34" stroke="rgba(255,255,255,0.75)" strokeWidth="2.4" strokeDasharray="16 8" className="svg-spin" />
          <polygon points="189,154 221,170 189,186" fill="#ffffff" fillOpacity="0.94" />

          {/* Orbiting student constellation nodes */}
          <path d="M104 220 C142 204, 152 184, 158 176 M294 128 C264 138, 246 150, 236 160 M292 222 C264 212, 246 196, 236 184" stroke={`url(#${gBeam})`} strokeWidth="2" strokeLinecap="round" className="svg-dash" />
          <circle cx="98" cy="224" r="14" fill={`url(#${gPrism})`} stroke="#ffffff" strokeWidth="1.5" />
          <circle cx="298" cy="126" r="14" fill={`url(#${gPrism})`} stroke="#ffffff" strokeWidth="1.5" />
          <circle cx="296" cy="224" r="16" fill={`url(#${gGold})`} stroke="#ffffff" strokeWidth="1.6" />
          <circle cx="296" cy="224" r="5" fill="#ffffff" />
        </g>
      ) : isReg ? (
        /* ---------- REGISTER STUDENT: Ascending Holographic Mastery Prism ---------- */
        <g>
          {/* Floating left glass progress card */}
          <rect x="52" y="136" width="142" height="122" rx="22" transform="rotate(-7 123 197)" fill={`url(#${gGlass2})`} stroke="rgba(255,255,255,0.44)" strokeWidth="1.4" />
          <rect x="70" y="162" width="76" height="9" rx="4.5" fill="rgba(255,255,255,0.55)" transform="rotate(-7 108 166)" />
          <rect x="74" y="182" width="102" height="7" rx="3.5" fill="rgba(255,255,255,0.28)" transform="rotate(-7 125 185)" />
          <circle cx="116" cy="224" r="22" stroke="rgba(255,255,255,0.28)" strokeWidth="5" />
          <circle cx="116" cy="224" r="22" stroke="#ffffff" strokeWidth="5" strokeLinecap="round" strokeDasharray="106 38" className="svg-spin" />

          {/* Main center-right glass canvas */}
          <rect x="136" y="48" width="268" height="202" rx="28" fill={`url(#${gGlass})`} stroke="rgba(255,255,255,0.56)" strokeWidth="1.6" />

          {/* Faceted 3D Crystal Emblem at apex */}
          <g className="svg-float">
            <polygon points="338,68 372,96 338,144 304,96" fill={`url(#${gPrism})`} stroke="#ffffff" strokeWidth="1.8" />
            <polygon points="338,68 372,96 338,104" fill="rgba(255,255,255,0.58)" />
            <polygon points="338,68 304,96 338,104" fill="rgba(255,255,255,0.32)" />
            <line x1="338" y1="104" x2="338" y2="144" stroke="rgba(255,255,255,0.75)" strokeWidth="1.4" />
          </g>

          {/* Ascending Orbital Trajectory connecting milestones */}
          <path d="M164 218 C196 206, 224 150, 268 158 C302 164, 314 134, 338 112" stroke={`url(#${gBeam})`} strokeWidth="3.6" strokeLinecap="round" className="svg-dash" />
          <path d="M164 218 C196 206, 224 150, 268 158 C302 164, 314 134, 338 112 V228 H164 Z" fill="rgba(255,255,255,0.11)" />

          {/* Milestone Nodes */}
          <circle cx="164" cy="218" r="10" fill="#ffffff" />
          <circle cx="242" cy="158" r="11" fill="#ffffff" className="svg-pulse" />
          <circle cx="338" cy="112" r="13" fill={`url(#${gGold})`} stroke="#ffffff" strokeWidth="2.5" />

          {/* Bottom frosted skill pills */}
          <rect x="162" y="74" width="112" height="12" rx="6" fill="rgba(255,255,255,0.48)" />
          <rect x="162" y="94" width="76" height="8" rx="4" fill="rgba(255,255,255,0.24)" />
        </g>
      ) : (
        /* ---------- LOGIN: Isometric 3D Spatial AI Classroom & Neural Cube ---------- */
        <g>
          {/* Floating skewed glass card in back */}
          <rect x="242" y="38" width="160" height="118" rx="22" transform="rotate(8 322 97)" fill={`url(#${gGlass2})`} stroke="rgba(255,255,255,0.44)" strokeWidth="1.4" />
          {/* AI citation waveform inside back card */}
          <path d="M268 112 Q284 74 300 106 T334 92 T368 108" stroke="#ffffff" strokeOpacity="0.88" strokeWidth="3" strokeLinecap="round" fill="none" className="svg-dash" />
          <circle cx="368" cy="108" r="5" fill="#ffffff" className="svg-pulse" />

          {/* Main spatial frosted glass card */}
          <rect x="64" y="64" width="276" height="196" rx="28" fill={`url(#${gGlass})`} stroke="rgba(255,255,255,0.58)" strokeWidth="1.6" />
          {/* Window chrome + subtle status dots */}
          <circle cx="92" cy="90" r="4.5" fill="rgba(255,255,255,0.75)" />
          <circle cx="107" cy="90" r="4.5" fill="rgba(255,255,255,0.45)" />
          <circle cx="122" cy="90" r="4.5" fill="rgba(255,255,255,0.25)" />
          <rect x="246" y="83" width="70" height="14" rx="7" fill="rgba(255,255,255,0.22)" />

          {/* Isometric 3D Floating Cube / Knowledge Prism on Left */}
          <g className="svg-float">
            <polygon points="152,118 206,144 152,170 98,144" fill="rgba(255,255,255,0.68)" stroke="#ffffff" strokeWidth="1.4" />
            <polygon points="98,144 152,170 152,226 98,200" fill={`url(#${gGlass2})`} stroke="rgba(255,255,255,0.75)" strokeWidth="1.4" />
            <polygon points="206,144 152,170 152,226 206,200" fill={`url(#${gPrism})`} stroke="#ffffff" strokeWidth="1.4" />
          </g>

          {/* Neural Network Connections from Prism -> Output Nodes */}
          <path d="M206 164 C236 164, 240 138, 276 138 M206 178 C242 178, 244 178, 294 178 M206 194 C238 194, 240 218, 276 218" stroke={`url(#${gBeam})`} strokeWidth="2.4" strokeLinecap="round" className="svg-dash" />
          <circle cx="282" cy="138" r="11" fill="rgba(255,255,255,0.26)" stroke="#ffffff" strokeWidth="1.6" />
          <circle cx="282" cy="138" r="4" fill="#ffffff" />
          <circle cx="298" cy="178" r="13" fill={`url(#${gGold})`} stroke="#ffffff" strokeWidth="2" className="svg-pulse" />
          <circle cx="282" cy="218" r="11" fill="rgba(255,255,255,0.26)" stroke="#ffffff" strokeWidth="1.6" />
          <circle cx="282" cy="218" r="4" fill="#ffffff" />

          {/* Bottom floating frosted badge pill inside card */}
          <rect x="292" y="216" width="96" height="58" rx="18" fill={`url(#${gGlass})`} stroke="rgba(255,255,255,0.65)" strokeWidth="1.5" />
          <rect x="308" y="232" width="44" height="8" rx="4" fill="#ffffff" fillOpacity="0.88" />
          <rect x="308" y="247" width="64" height="7" rx="3.5" fill="#ffffff" fillOpacity="0.45" />
        </g>
      )}
    </svg>
  );
}

/** Animated SVG backdrop + floating Liquid Glass showcase panel for Login / Register / Forgot screens. */
export function AuthShowcase({ mode = 'login', userType = 'student' }) {
  const isReg = mode === 'register';
  const isForgot = mode === 'forgot';
  const isInst = isReg && userType === 'instructor';

  const heading = isForgot
    ? 'Protected access, instant recovery.'
    : isReg
      ? isInst
        ? 'Teach live, scale with AI.'
        : 'Start learning without limits.'
      : 'Your AI-powered classroom.';

  const lead = isForgot
    ? 'Verified 6-digit codes, httpOnly sessions, and device-aware security keep your account safe.'
    : isReg
      ? isInst
        ? 'Launch courses in minutes, draft smart quizzes with AI, host HD live sessions, and track student progress.'
        : 'Master skills with cited AI answers, interactive live classes, flashcards, and QR-verified certificates.'
      : 'Live classes, a tutor that cites your exact lesson, adaptive quizzes, and verifiable certificates.';

  return (
    <div className="auth-showcase">
      <div className="auth-copy">
        <span className="auth-kicker">
          {isForgot ? <><LuShieldCheck /> Account Security</> : isReg ? <><LuZap /> {isInst ? 'Instructor Studio' : 'Student Workspace'}</> : <><AiMark /> Liquid Glass Workspace</>}
        </span>
        <h1>{heading}</h1>
        <p className="auth-lead">{lead}</p>
      </div>

      <div className="auth-stage" aria-hidden="true">
        <AuthSceneSvg mode={mode} userType={userType} className="auth-svg" />

        {/* Floating Apple-style translucent glass chips */}
        <div className="auth-float auth-float-a">
          {isForgot ? <LuLock size={16} /> : isInst ? <LuVideo size={16} /> : isReg ? <LuFlame size={16} /> : <AiMark size={16} />}
          <div>
            <b>{isForgot ? '2FA & OTP Guard' : isInst ? 'HD Live Classes' : isReg ? 'Daily XP Streaks' : 'EduStack AI Ready'}</b>
            <span>{isForgot ? 'Encrypted sessions' : isInst ? 'Recordings + AI summary' : isReg ? 'Level up as you learn' : 'Cited answers in seconds'}</span>
          </div>
        </div>

        <div className="auth-float auth-float-b">
          {isForgot ? <LuCheck size={16} /> : isInst ? <LuUsers size={16} /> : isReg ? <LuAward size={16} /> : <LuBookOpen size={16} />}
          <div>
            <b>{isForgot ? 'Instant Reset' : isInst ? 'Smart Rosters' : isReg ? 'Verified QR Certs' : 'Adaptive Pace'}</b>
            <span>{isForgot ? 'Back in < 30s' : isInst ? 'PDF / Excel exports' : isReg ? 'Shareable proof' : 'Flashcards + quizzes'}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Compact SVG hero strip displayed on mobile/tablet where the side panel collapses. */
export function AuthMobileBanner({ mode = 'login', userType = 'student' }) {
  const isReg = mode === 'register';
  const isForgot = mode === 'forgot';
  const isInst = isReg && userType === 'instructor';
  const tag = isForgot ? 'Verified Recovery' : isInst ? 'Instructor Studio' : isReg ? 'Learner Onboarding' : 'AI Spatial Classroom';
  const sub = isForgot ? 'OTP & 2FA protected account access' : isInst ? 'Live classes, AI quizzes & recordings' : isReg ? 'Learn with live classes & AI tutor' : 'Lessons, cited AI tutor & live rooms';
  return (
    <div className="auth-mobile-banner" aria-hidden="true">
      <div className="auth-mobile-copy">
        <span className="auth-mobile-pill"><LuSparkles size={12} /> {tag}</span>
        <p>{sub}</p>
      </div>
      <AuthSceneSvg mode={mode} userType={userType} className="auth-mobile-svg" />
    </div>
  );
}

/** Ambient geometric SVG constellation layered behind the public Landing hero mockup. */
export function LandingHeroArtwork() {
  const uid = useId().replace(/:/g, '');
  const gHero = `heroCurve-${uid}`;
  return (
    <svg className="hero-svg-bg" viewBox="0 0 540 420" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={gHero} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="var(--brand)" stopOpacity="0.62" />
          <stop offset="50%" stopColor="var(--brand-2)" stopOpacity="0.46" />
          <stop offset="100%" stopColor="var(--brand-3)" stopOpacity="0.62" />
        </linearGradient>
      </defs>
      <ellipse cx="270" cy="210" rx="205" ry="155" transform="rotate(-12 270 210)" stroke={`url(#${gHero})`} strokeWidth="1.2" strokeDasharray="8 10" className="svg-spin-slow" />
      <circle cx="270" cy="210" r="142" stroke={`url(#${gHero})`} strokeWidth="1" opacity="0.58" />
      <path d="M36 310 C130 220, 220 350, 320 215 C395 112, 465 150, 514 82" stroke={`url(#${gHero})`} strokeWidth="2.5" strokeLinecap="round" className="svg-dash" />
      <circle cx="102" cy="112" r="6" fill="var(--brand)" opacity="0.7" className="svg-pulse" />
      <circle cx="446" cy="316" r="7" fill="var(--brand-3)" opacity="0.7" className="svg-pulse" />
    </svg>
  );
}
