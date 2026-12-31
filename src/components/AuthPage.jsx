import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, ArrowDown, CheckCircle2, Eye, EyeOff } from 'lucide-react';
import { SEO_ROUTES } from '../data/seoConfig';
import { TRANSLATIONS } from '../data/translations';
import { api, getStoredTheme } from '../services/api';
import PublicSeoSections from './PublicSeoSections';

const ROUTE_HERO_COPY = {
  '/features': {
    heading: 'HarshaIQ Features – Coding, Document Q&A, Study & Voice',
    lead: 'Explore every built-in AI tool in HarshaIQ: 6 languages, 6 expert personas, PDF/DOCX/TXT/CSV analysis, developer debugging, interactive Mermaid & chart diagrams, flashcards, and Temporary Chat.',
  },
  '/about': {
    heading: 'About HarshaIQ (Harsha IQ / Harsha AI Assistant)',
    lead: 'HarshaIQ is a fast, multilingual AI workspace powered by Google Gemini AI, React, Vite, FastAPI, and MongoDB for writing, studying, coding, and private daily assistance.',
  },
  '/faq': {
    heading: 'HarshaIQ Frequently Asked Questions',
    lead: 'Find clear answers about supported languages, Temporary Chat privacy, document formats, daily voice chat allowance, and how to reach the HarshaIQ team.',
  },
};

export default function AuthPage({ onLogin, language, routePath = '/', onNavigate }) {
  const [mode, setMode] = useState('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const passwordInputRef = useRef(null);

  const t = TRANSLATIONS[language] || TRANSLATIONS.en;
  const isLight = getStoredTheme() === 'light';
  const routeMeta = SEO_ROUTES[routePath] || SEO_ROUTES['/'];
  const isHomeRoute = routePath === '/';
  const heroCopy = ROUTE_HERO_COPY[routePath];

  useEffect(() => {
    document.documentElement.classList.toggle('theme-light', isLight);
    document.documentElement.classList.toggle('theme-dark', !isLight);
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute('content', isLight ? '#f7f7f8' : '#000000');
    }
  }, [isLight]);

  useEffect(() => {
    // Pre-warm serverless backend + DB pool and prefetch ChatInterface chunk while user enters credentials.
    api.warmup();
    void import('./ChatInterface');
  }, []);

  const handleLinkClick = (event, targetPath) => {
    if (!onNavigate) return;
    event.preventDefault();
    onNavigate(targetPath);
  };

  const scrollToAuth = () => {
    document.getElementById('auth-panel')?.scrollIntoView({ behavior: 'smooth' });
  };

  const switchMode = () => {
    setMode((current) => (current === 'signin' ? 'register' : 'signin'));
    setError('');
    setSuccess('');
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (submitting) return;
    setError('');
    setSuccess('');

    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !password) {
      setError('Please fill in all required fields.');
      return;
    }

    if (mode === 'register') {
      if (!name.trim()) {
        setError('Please enter your full name.');
        return;
      }
      if (password.length < 8) {
        setError('Password must be at least 8 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    }

    setSubmitting(true);
    try {
      if (mode === 'register') {
        await api.register({ name: name.trim(), email: trimmedEmail, password });
        setMode('signin');
        setName('');
        setEmail(trimmedEmail);
        setPassword('');
        setConfirmPassword('');
        setShowPassword(false);
        setShowConfirmPassword(false);
        setSuccess('Account created successfully. Please sign in to continue.');
        window.setTimeout(() => passwordInputRef.current?.focus(), 40);
      } else {
        const authenticatedUser = await api.login({ email: trimmedEmail, password });
        onLogin(authenticatedUser);
      }
    } catch (err) {
      setError(err.message || 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const fieldClass = isLight
    ? 'h-[46px] w-full rounded-[10px] border border-black/20 bg-white px-3.5 text-base sm:text-sm text-[#000000] outline-none transition placeholder:text-black/45 focus:border-black/50'
    : 'h-[46px] w-full rounded-[10px] border border-white/25 bg-[#000000] px-3.5 text-base sm:text-sm text-[#ffffff] outline-none transition placeholder:text-white/55 focus:border-white/70';
  const passwordInputClass = `${fieldClass} pr-12`;
  const eyeBtnClass = isLight
    ? 'absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center text-black/55 transition hover:text-black'
    : 'absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center text-white/60 transition hover:text-white';
  const navLinkClass = (active) =>
    `rounded-lg px-2 py-1.5 text-[11px] sm:px-2.5 sm:text-xs font-medium transition whitespace-nowrap ${
      active
        ? isLight
          ? 'bg-black/10 text-black'
          : 'bg-white/15 text-white'
        : isLight
          ? 'text-black/70 hover:bg-black/5 hover:text-black'
          : 'text-white/75 hover:bg-white/10 hover:text-white'
    }`;

  const authCardSection = (
    <section
      id="auth-panel"
      aria-labelledby="auth-heading"
      className={`mx-auto flex w-full max-w-[380px] flex-col items-center justify-center px-4 sm:px-5 ${
        isHomeRoute ? 'min-h-[calc(100dvh-3.5rem)] py-8 sm:py-10' : 'py-10 sm:py-12'
      }`}
    >
      <div className="mb-6 flex w-full flex-col items-center text-center">
        <div className="relative mb-1.5 h-[62px] w-[min(280px,84vw)] overflow-hidden sm:h-[68px] sm:w-[min(300px,85vw)]">
          <img
            src="/harshaiq-logo.png"
            alt="HarshaIQ AI Assistant Logo"
            width="512"
            height="512"
            fetchpriority="high"
            className={`pointer-events-none absolute left-1/2 top-1/2 h-[420px] w-[420px] max-w-none -translate-x-1/2 -translate-y-1/2 sm:h-[440px] sm:w-[440px] ${
              isLight ? 'invert hue-rotate-180 mix-blend-multiply' : 'mix-blend-screen'
            }`}
          />
        </div>
        {isHomeRoute ? (
          <>
            <h1
              id="auth-heading"
              className={`font-serif text-[23px] font-semibold tracking-tight sm:text-[25px] ${
                isLight ? 'text-[#000000]' : 'text-[#ffffff]'
              }`}
            >
              HarshaIQ – {mode === 'signin' ? t.authWelcome : t.createAccount}
            </h1>
            <p className={`mt-1.5 text-xs leading-relaxed ${isLight ? 'text-black/65' : 'text-white/70'}`}>
              Smart AI assistant for writing, learning, coding, and document Q&amp;A.
            </p>
          </>
        ) : (
          <h2
            id="auth-heading"
            className={`font-serif text-[23px] font-semibold tracking-tight sm:text-[24px] ${
              isLight ? 'text-[#000000]' : 'text-[#ffffff]'
            }`}
          >
            {mode === 'signin' ? t.authWelcome : t.createAccount}
          </h2>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className={`mb-4 flex w-full items-start gap-2.5 rounded-xl p-3 text-sm ${
            isLight ? 'border border-red-200 bg-red-50 text-red-700' : 'border border-red-900/60 bg-[#1a0505] text-red-200'
          }`}
        >
          <AlertCircle size={18} className="mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {success && (
        <div
          role="status"
          className={`mb-4 flex w-full items-start gap-2.5 rounded-xl p-3 text-sm ${
            isLight ? 'border border-green-200 bg-green-50 text-green-700' : 'border border-green-900/60 bg-[#051a08] text-green-200'
          }`}
        >
          <CheckCircle2 size={18} className="mt-0.5 shrink-0" />
          <span>{success}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="w-full space-y-3.5" aria-busy={submitting}>
        {mode === 'register' && (
          <label className="block">
            <span className="sr-only">{t.fullName}</span>
            <input
              type="text"
              name="name"
              autoComplete="name"
              autoCapitalize="words"
              required
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder={t.fullName}
              className={fieldClass}
            />
          </label>
        )}

        <label className="block">
          <span className="sr-only">{t.email}</span>
          <input
            type="email"
            name="email"
            autoComplete="email"
            inputMode="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder={t.email}
            className={fieldClass}
          />
        </label>

        <label className="relative block">
          <span className="sr-only">{t.password}</span>
          <input
            ref={passwordInputRef}
            type={showPassword ? 'text' : 'password'}
            name="password"
            autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder={t.password}
            className={passwordInputClass}
          />
          <button
            type="button"
            onClick={() => setShowPassword((visible) => !visible)}
            aria-label={showPassword ? 'Hide password' : 'Show password'}
            className={eyeBtnClass}
          >
            {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
          </button>
        </label>

        {mode === 'register' && (
          <label className="relative block">
            <span className="sr-only">{t.confirmPassword}</span>
            <input
              type={showConfirmPassword ? 'text' : 'password'}
              name="confirmPassword"
              autoComplete="new-password"
              required
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              placeholder={t.confirmPassword}
              className={passwordInputClass}
            />
            <button
              type="button"
              onClick={() => setShowConfirmPassword((visible) => !visible)}
              aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
              className={eyeBtnClass}
            >
              {showConfirmPassword ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
          </label>
        )}

        <button
          type="submit"
          disabled={submitting}
          className={`mt-1 flex h-[46px] w-full items-center justify-center rounded-[10px] px-4 text-sm font-semibold transition disabled:cursor-wait disabled:opacity-65 ${
            isLight ? 'bg-[#000000] text-white hover:bg-black/85' : 'bg-white text-black hover:bg-white/90'
          }`}
        >
          {submitting
            ? mode === 'signin'
              ? 'Signing in…'
              : 'Creating account…'
            : mode === 'signin'
              ? t.signIn
              : t.createAccount}
        </button>
      </form>

      <p className={`mt-6 text-center text-xs ${isLight ? 'text-black/65' : 'text-white/65'}`}>
        {mode === 'signin' ? t.noAccount : t.haveAccount}{' '}
        <button
          type="button"
          onClick={switchMode}
          className={`ml-0.5 font-semibold transition ${
            isLight ? 'text-[#e05d1c] hover:text-[#c74e12]' : 'text-[#ff8247] hover:text-[#ff9a6b]'
          }`}
        >
          {mode === 'signin' ? t.signUp : t.signIn}
        </button>
      </p>

      {isHomeRoute && (
        <a
          href="#features"
          className={`mt-7 inline-flex items-center gap-1 text-xs font-medium transition hover:opacity-80 ${
            isLight ? 'text-black/55' : 'text-white/60'
          }`}
        >
          <span>Explore features &amp; FAQ</span>
          <ArrowDown size={13} aria-hidden="true" />
        </a>
      )}
    </section>
  );

  return (
    <div
      className={`min-h-screen min-h-[100dvh] overflow-x-hidden ${
        isLight ? 'bg-[#f7f7f8] text-[#000000]' : 'bg-[#000000] text-[#ffffff]'
      }`}
    >
      <header
        className={`sticky top-0 z-20 border-b backdrop-blur-md ${
          isLight
            ? 'border-black/10 bg-[#f7f7f8]/95'
            : 'border-white/15 bg-[#000000]/95'
        }`}
      >
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-2 px-3 sm:gap-3 sm:px-5">
          <a
            href="/"
            onClick={(e) => handleLinkClick(e, '/')}
            className="shrink-0 text-sm font-semibold tracking-tight"
          >
            Harsha<span className="text-[#f97316]">IQ</span>
          </a>

          <nav aria-label="Primary navigation" className="flex min-w-0 items-center gap-0.5 sm:gap-2">
            <a
              href="/"
              onClick={(e) => handleLinkClick(e, '/')}
              className={`${navLinkClass(routePath === '/')} hidden sm:inline-block`}
            >
              Home
            </a>
            <a
              href="/features"
              onClick={(e) => handleLinkClick(e, '/features')}
              className={navLinkClass(routePath === '/features')}
            >
              Features
            </a>
            <a
              href="/about"
              onClick={(e) => handleLinkClick(e, '/about')}
              className={navLinkClass(routePath === '/about')}
            >
              About
            </a>
            <a
              href="/faq"
              onClick={(e) => handleLinkClick(e, '/faq')}
              className={navLinkClass(routePath === '/faq')}
            >
              FAQ
            </a>
            <button
              type="button"
              onClick={scrollToAuth}
              className={`ml-1 shrink-0 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition sm:px-3 sm:text-xs ${
                isLight ? 'bg-black text-white hover:bg-black/85' : 'bg-white text-black hover:bg-white/90'
              }`}
            >
              {t.signIn}
            </button>
          </nav>
        </div>
      </header>

      <main>
        {!isHomeRoute && heroCopy && (
          <section className="mx-auto max-w-5xl px-5 pt-8 pb-2 sm:pt-10">
            <h1
              className={`font-serif text-2xl font-semibold tracking-tight sm:text-4xl ${
                isLight ? 'text-[#000000]' : 'text-[#ffffff]'
              }`}
            >
              {heroCopy.heading}
            </h1>
            <p
              className={`mt-3 max-w-3xl text-sm leading-relaxed sm:text-base ${
                isLight ? 'text-black/70' : 'text-white/75'
              }`}
            >
              {heroCopy.lead}
            </p>
          </section>
        )}

        {isHomeRoute ? (
          <>
            {authCardSection}
            <PublicSeoSections
              isLight={isLight}
              activeSection={routeMeta.section}
              onNavigate={onNavigate}
              onFocusAuth={scrollToAuth}
            />
          </>
        ) : (
          <>
            <PublicSeoSections
              isLight={isLight}
              activeSection={routeMeta.section}
              onNavigate={onNavigate}
              onFocusAuth={scrollToAuth}
            />
            <div className={`border-t ${isLight ? 'border-black/10' : 'border-white/15'}`}>
              {authCardSection}
            </div>
          </>
        )}
      </main>
    </div>
  );
}
