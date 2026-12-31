import React from 'react';
import {
  BookOpen,
  Code2,
  FileText,
  Globe,
  HelpCircle,
  Lock,
  Mail,
  Mic,
  Sparkles,
} from 'lucide-react';
import {
  BRAND_NAME,
  PUBLIC_FAQS,
  PUBLIC_FEATURES,
  SITE_URL,
} from '../data/seoConfig';

const FEATURE_ICONS = [Globe, Code2, FileText, BookOpen, Mic, Lock];

export default function PublicSeoSections({ isLight, activeSection = 'home', onNavigate, onFocusAuth }) {
  const cardClass = isLight
    ? 'rounded-2xl border border-black/10 bg-white p-5 shadow-sm'
    : 'rounded-2xl border border-white/15 bg-[#000000] p-5';
  const mutedClass = isLight ? 'text-black/70' : 'text-white/75';
  const subtleClass = isLight ? 'text-black/55' : 'text-white/60';
  const headingClass = isLight ? 'text-[#000000]' : 'text-[#ffffff]';
  const badgeClass = isLight
    ? 'inline-flex items-center gap-1.5 rounded-full border border-black/10 bg-black/[0.04] px-2.5 py-1 text-[11px] font-medium text-black/75'
    : 'inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-2.5 py-1 text-[11px] font-medium text-white/80';

  const handleNavClick = (event, targetPath) => {
    if (!onNavigate) return;
    event.preventDefault();
    onNavigate(targetPath);
  };

  const featuresBlock = (
    <section
      id="features"
      aria-labelledby="features-heading"
      className="scroll-mt-20 py-10"
    >
      <div className="mb-6 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className={badgeClass}>
            <Sparkles size={12} aria-hidden="true" /> Platform Capabilities
          </span>
          <h2
            id="features-heading"
            className={`mt-2.5 font-serif text-2xl font-semibold tracking-tight sm:text-3xl ${headingClass}`}
          >
            Built for Writing, Coding, Learning &amp; Document Q&amp;A
          </h2>
        </div>
        <p className={`max-w-md text-sm leading-relaxed ${mutedClass}`}>
          Every tool inside {BRAND_NAME} runs live with Google Gemini AI and open document parsers—no placeholder features.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {PUBLIC_FEATURES.map((feature, idx) => {
          const Icon = FEATURE_ICONS[idx % FEATURE_ICONS.length];
          return (
            <article key={feature.title} className={cardClass}>
              <div className="mb-3 flex items-center gap-2.5">
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                    isLight ? 'bg-black/5 text-[#e05d1c]' : 'bg-white/10 text-[#ff8247]'
                  }`}
                >
                  <Icon size={18} aria-hidden="true" />
                </span>
                <span className={`text-xs font-semibold uppercase tracking-wider ${subtleClass}`}>
                  {feature.category}
                </span>
              </div>
              <h3 className={`text-base font-semibold tracking-tight ${headingClass}`}>
                {feature.title}
              </h3>
              <p className={`mt-2 text-sm leading-relaxed ${mutedClass}`}>
                {feature.description}
              </p>
            </article>
          );
        })}
      </div>
    </section>
  );

  const aboutBlock = (
    <section
      id="about"
      aria-labelledby="about-heading"
      className={`scroll-mt-20 border-t py-10 ${isLight ? 'border-black/10' : 'border-white/10'}`}
    >
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <h2
            id="about-heading"
            className={`font-serif text-2xl font-semibold tracking-tight sm:text-3xl ${headingClass}`}
          >
            About {BRAND_NAME}
          </h2>
          <p className={`mt-3 text-sm leading-relaxed sm:text-base ${mutedClass}`}>
            {BRAND_NAME} is a modern multilingual AI assistant built with React, Vite, FastAPI, MongoDB, and Google Gemini AI. Whether you look up{' '}
            <strong className={headingClass}>HarshaIQ</strong>,{' '}
            <strong className={headingClass}>Harsha IQ</strong>,{' '}
            <strong className={headingClass}>Harsha AI</strong>,{' '}
            <strong className={headingClass}>HarshaIQQ</strong>, or{' '}
            <strong className={headingClass}>HarshIQ</strong>, the official live web application is{' '}
            <a
              href={`${SITE_URL}/`}
              onClick={(e) => handleNavClick(e, '/')}
              className={`font-medium underline underline-offset-4 ${
                isLight ? 'text-[#c74e12]' : 'text-[#ff9a6b]'
              }`}
            >
              {SITE_URL.replace('https://', '')}
            </a>
            .
          </p>
          <p className={`mt-3 text-sm leading-relaxed sm:text-base ${mutedClass}`}>
            Designed for students, software developers, writers, and everyday learners, HarshaIQ brings together focused AI personas, developer utilities, multi-document PDF/DOCX/TXT/CSV analysis, study flashcards, and Temporary Chat in a fast light-and-dark responsive interface.
          </p>
        </div>

        <aside className={`lg:col-span-5 ${cardClass}`}>
          <h3 className={`text-base font-semibold ${headingClass}`}>
            Quick Platform Overview
          </h3>
          <dl className="mt-3 space-y-2.5 text-sm">
            <div className={`flex justify-between gap-3 border-b pb-2 ${isLight ? 'border-black/10' : 'border-white/10'}`}>
              <dt className={subtleClass}>Official Brand</dt>
              <dd className={`font-medium ${headingClass}`}>HarshaIQ (HarshaIQ AI Assistant)</dd>
            </div>
            <div className={`flex justify-between gap-3 border-b pb-2 ${isLight ? 'border-black/10' : 'border-white/10'}`}>
              <dt className={subtleClass}>Languages</dt>
              <dd className={`text-right font-medium ${headingClass}`}>English, Tamil, Hindi, Telugu, Malayalam, Spanish</dd>
            </div>
            <div className={`flex justify-between gap-3 border-b pb-2 ${isLight ? 'border-black/10' : 'border-white/10'}`}>
              <dt className={subtleClass}>Document Support</dt>
              <dd className={`text-right font-medium ${headingClass}`}>PDF, DOCX, TXT, CSV (up to 5 MB)</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className={subtleClass}>Privacy Options</dt>
              <dd className={`text-right font-medium ${headingClass}`}>Temporary Chat, Memory Toggle, JSON Export</dd>
            </div>
          </dl>
        </aside>
      </div>
    </section>
  );

  const faqBlock = (
    <section
      id="faq"
      aria-labelledby="faq-heading"
      className={`scroll-mt-20 border-t py-10 ${isLight ? 'border-black/10' : 'border-white/10'}`}
    >
      <div className="mb-6 flex items-center gap-2.5">
        <HelpCircle size={20} className={isLight ? 'text-[#e05d1c]' : 'text-[#ff8247]'} aria-hidden="true" />
        <h2
          id="faq-heading"
          className={`font-serif text-2xl font-semibold tracking-tight sm:text-3xl ${headingClass}`}
        >
          Frequently Asked Questions
        </h2>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {PUBLIC_FAQS.map((item) => (
          <article key={item.question} className={cardClass}>
            <h3 className={`text-base font-semibold leading-snug ${headingClass}`}>
              {item.question}
            </h3>
            <p className={`mt-2 text-sm leading-relaxed [overflow-wrap:anywhere] ${mutedClass}`}>
              {item.answer}
            </p>
          </article>
        ))}
      </div>
    </section>
  );

  const sectionsInOrder =
    activeSection === 'about'
      ? [aboutBlock, featuresBlock, faqBlock]
      : activeSection === 'faq'
        ? [faqBlock, featuresBlock, aboutBlock]
        : [featuresBlock, aboutBlock, faqBlock];

  return (
    <div className="mx-auto w-full max-w-5xl px-5 pb-12">
      {sectionsInOrder}

      <footer
        id="contact"
        className={`mt-4 border-t pt-8 pb-4 text-sm ${isLight ? 'border-black/10' : 'border-white/10'}`}
      >
        <div className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className={`text-base font-semibold ${headingClass}`}>
              Contact &amp; Official Resources
            </h2>
            <p className={`mt-1.5 max-w-md text-xs leading-relaxed ${mutedClass}`}>
              Official platform:{' '}
              <a
                href={`${SITE_URL}/`}
                onClick={(e) => handleNavClick(e, '/')}
                className="underline underline-offset-4"
              >
                {SITE_URL}/
              </a>
              . For bug reports, feature suggestions, or source code documentation, open an issue on GitHub.
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-3 text-xs">
              <a
                href="https://github.com/crafterzprimetech/HarshaIQ.com"
                target="_blank"
                rel="noopener noreferrer"
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-medium transition ${
                  isLight
                    ? 'border-black/15 bg-white text-black hover:bg-black/5'
                    : 'border-white/15 bg-white/5 text-white hover:bg-white/10'
                }`}
              >
                <Mail size={13} aria-hidden="true" /> GitHub Repository
              </a>
              <a
                href="https://github.com/crafterzprimetech/HarshaIQ.com/issues"
                target="_blank"
                rel="noopener noreferrer"
                className={`underline underline-offset-4 ${mutedClass} hover:opacity-80`}
              >
                Report an Issue / Feedback
              </a>
              {onFocusAuth && (
                <button
                  type="button"
                  onClick={onFocusAuth}
                  className={`font-semibold underline underline-offset-4 ${
                    isLight ? 'text-[#c74e12]' : 'text-[#ff9a6b]'
                  }`}
                >
                  Sign In / Create Account
                </button>
              )}
            </div>
          </div>

          <nav aria-label="Footer navigation" className="flex flex-wrap gap-x-5 gap-y-2 text-xs font-medium">
            <a href="/" onClick={(e) => handleNavClick(e, '/')} className={`${mutedClass} hover:underline`}>
              Home
            </a>
            <a href="/features" onClick={(e) => handleNavClick(e, '/features')} className={`${mutedClass} hover:underline`}>
              Features
            </a>
            <a href="/about" onClick={(e) => handleNavClick(e, '/about')} className={`${mutedClass} hover:underline`}>
              About
            </a>
            <a href="/faq" onClick={(e) => handleNavClick(e, '/faq')} className={`${mutedClass} hover:underline`}>
              FAQ
            </a>
          </nav>
        </div>

        <p className={`mt-6 text-xs ${subtleClass}`}>
          © {new Date().getFullYear()} {BRAND_NAME}. Intelligent AI Assistant powered by Google Gemini AI.
        </p>
      </footer>
    </div>
  );
}
