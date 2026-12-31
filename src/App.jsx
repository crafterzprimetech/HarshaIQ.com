import React, { lazy, Suspense, useEffect, useState } from 'react';
import AuthPage from './components/AuthPage';
import { SEO_ROUTES, SITE_URL } from './data/seoConfig';
import { api, clearAccessToken, getAccessToken } from './services/api';
import { applyRouteSeo } from './utils/seo';

const ChatInterface = lazy(() => import('./components/ChatInterface'));
const SharedChatView = lazy(() => import('./components/SharedChatView'));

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
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(Boolean(getAccessToken()));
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
    if (!getAccessToken()) return undefined;
    let cancelled = false;
    api
      .me()
      .then((authenticatedUser) => {
        if (!cancelled) setUser(authenticatedUser);
      })
      .catch(() => clearAccessToken())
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
      applyRouteSeo(SEO_ROUTES['/']);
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

  if (sharedSlug) {
    return (
      <Suspense
        fallback={
          <div className="flex min-h-screen items-center justify-center bg-[#f7f7f8] text-sm text-slate-600">
            Loading shared chat…
          </div>
        }
      >
        <SharedChatView slug={sharedSlug} />
      </Suspense>
    );
  }

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f7f7f8] text-sm text-slate-600">
        Restoring your secure session…
      </div>
    );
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
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#f7f7f8] text-sm text-slate-600">
          Loading your assistant…
        </div>
      }
    >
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
