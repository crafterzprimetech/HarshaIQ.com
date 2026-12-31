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

export default function App() {
  const sharedSlug = (() => {
    try {
      return new URLSearchParams(window.location.search).get('share');
    } catch {
      return null;
    }
  })();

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

    applyRouteSeo(SEO_ROUTES['/']);
  }, [sharedSlug, user]);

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
    return <AuthPage onLogin={setUser} language={language} />;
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
