import React, { lazy, Suspense, useState, useEffect } from 'react';
import AuthPage from './components/AuthPage';
import { api, clearAccessToken, getAccessToken } from './services/api';

const ChatInterface = lazy(() => import('./components/ChatInterface'));
const SharedChatView = lazy(() => import('./components/SharedChatView'));

export default function App() {
  const sharedSlug = (() => {
    try {
      return new URLSearchParams(window.location.search).get('share');
    } catch {
      return null;
    }
  })();

  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(Boolean(getAccessToken()));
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
    if (!getAccessToken()) return undefined;
    let cancelled = false;
    api.me()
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

  if (sharedSlug) {
    return (
      <Suspense
        fallback={
          <div className="flex min-h-screen items-center justify-center text-sm text-slate-400">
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
      <div className="min-h-screen flex items-center justify-center text-sm text-slate-400">
        Restoring your secure session…
      </div>
    );
  }

  if (!user) {
    return (
      <AuthPage
        onLogin={setUser}
        language={language}
      />
    );
  }

  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center text-sm text-slate-400">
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
