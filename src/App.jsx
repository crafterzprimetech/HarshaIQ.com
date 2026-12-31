import React, { lazy, Suspense, useEffect, useState } from 'react';
import AuthPage from './components/AuthPage';
import { SEO_ROUTES, SITE_URL } from './data/seoConfig';
import {
  api,
  clearAccessToken,
  getAccessToken,
  getCachedUser,
  getStoredTheme,
  setCachedUser,
} from './services/api';
import { applyRouteSeo } from './utils/seo';

const ChatInterface = lazy(() => import('./components/ChatInterface'));
const SharedChatView = lazy(() => import('./components/SharedChatView'));

if (typeof window !== 'undefined' && getAccessToken()) {
  void import('./components/ChatInterface');
}

function normalizePathname(rawPath) {
  if (!rawPath || rawPath === '/') return '/';
  const trimmed = rawPath.replace(/\/+$/, '');
  return trimmed || '/';
}

export default function App() {
  const sharedSlug = (() => {
    try {
      return new URLSearchParams(window.location.search).get('share');
    } catch {
      return null;
    }
  })();

  const [pathname, setPathname] = useState(() =>
    typeof window !== 'undefined' ? normalizePathname(window.location.pathname) : '/'
  );
  const [user, setUser] = useState(() => (getAccessToken() ? getCachedUser() : null));
  const [authLoading, setAuthLoading] = useState(() =>
    Boolean(getAccessToken() && !getCachedUser())
  );
  const [language, setLanguage] = useState(() => {
    try {
      return localStorage.getItem('harsha_ai_language') || 'en';
    } catch {
      return 'en';
    }
  });

  useEffect(() => {
    const handlePopState = () => {
      setPathname(normalizePathname(window.location.pathname));
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigateTo = (targetPath) => {
    const [rawPath, hashPart] = targetPath.split('#');
    const nextPath = normalizePathname(rawPath || '/');
    const nextUrl = hashPart ? `${nextPath}#${hashPart}` : nextPath;

    if (typeof window !== 'undefined' && window.location.pathname + window.location.hash !== nextUrl) {
      window.history.pushState({}, '', nextUrl);
    }
    setPathname(nextPath);

    if (hashPart && typeof document !== 'undefined') {
      window.setTimeout(() => {
        document.getElementById(hashPart)?.scrollIntoView({ behavior: 'smooth' });
      }, 40);
    } else if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleLanguageChange = (nextLang) => {
    const resolved = nextLang || 'en';
    setLanguage(resolved);
    try {
      localStorage.setItem('harsha_ai_language', resolved);
    } catch {
      // ignore storage errors
    }
  };

  useEffect(() => {
    const token = getAccessToken();
    if (!token) return undefined;
    // Start loading ChatInterface immediately in parallel with token check.
    void import('./components/ChatInterface');
    let cancelled = false;
    api
      .me()
      .then((authenticatedUser) => {
        if (!cancelled) {
          setUser(authenticatedUser);
          setCachedUser(authenticatedUser);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        if (err?.status === 401 || err?.status === 403 || !getCachedUser()) {
          clearAccessToken();
          setUser(null);
        }
      })
      .finally(() => {
        if (!cancelled) setAuthLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const isKnownPublicRoute = Object.prototype.hasOwnProperty.call(SEO_ROUTES, pathname);

  useEffect(() => {
    if (sharedSlug) {
      applyRouteSeo({
        title: 'Shared Conversation – HarshaIQ',
        description: 'Read-only shared conversation snapshot created with HarshaIQ.',
        canonical: `${SITE_URL}/?share=${encodeURIComponent(sharedSlug)}`,
        robots: 'noindex, nofollow',
      });
      return;
    }

    if (user) {
      applyRouteSeo({
        ...SEO_ROUTES['/'],
        title: 'HarshaIQ',
      });
      return;
    }

    if (isKnownPublicRoute) {
      applyRouteSeo(SEO_ROUTES[pathname]);
      return;
    }

    applyRouteSeo({
      title: 'Page Not Found – HarshaIQ',
      description: 'The requested page on HarshaIQ could not be found.',
      canonical: `${SITE_URL}${pathname}`,
      robots: 'noindex, follow',
    });
  }, [pathname, isKnownPublicRoute, sharedSlug, user]);

  const isDark = getStoredTheme() === 'dark';
  const fallbackClass = `flex min-h-screen items-center justify-center text-sm ${
    isDark ? 'bg-[#000000] text-white/70' : 'bg-[#f7f7f8] text-slate-600'
  }`;

  if (sharedSlug) {
    return (
      <Suspense fallback={<div className={fallbackClass}>Loading shared chat…</div>}>
        <SharedChatView slug={sharedSlug} />
      </Suspense>
    );
  }

  if (authLoading) {
    return <div className={fallbackClass}>Restoring your secure session…</div>;
  }

  if (!user) {
    if (!isKnownPublicRoute) {
      return (
        <main className="flex min-h-screen flex-col items-center justify-center bg-[#f7f7f8] px-5 text-center text-[#000000]">
          <h1 className="font-serif text-3xl font-semibold tracking-tight">404 – Page Not Found</h1>
          <p className="mt-2 max-w-md text-sm text-black/65">
            The page you requested does not exist on HarshaIQ. Return to the main AI assistant workspace below.
          </p>
          <a
            href="/"
            onClick={(event) => {
              event.preventDefault();
              navigateTo('/');
            }}
            className="mt-6 rounded-xl bg-black px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-black/85"
          >
            Back to HarshaIQ Home
          </a>
        </main>
      );
    }

    return (
      <AuthPage
        onLogin={setUser}
        language={language}
        routePath={pathname}
        onNavigate={navigateTo}
      />
    );
  }

  return (
    <Suspense fallback={<div className={fallbackClass}>Loading your assistant…</div>}>
      <ChatInterface
        user={user}
        onLogout={() => {
          clearAccessToken();
          setUser(null);
        }}
        language={language}
        onLanguageChange={handleLanguageChange}
      />
    </Suspense>
  );
}
