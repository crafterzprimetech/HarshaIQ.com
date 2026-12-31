import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';

const SITE_URL = 'https://harshaiqq.vercel.app';

const STATIC_SEO_ROUTES = [
  {
    file: 'features.html',
    canonical: `${SITE_URL}/features`,
    title: 'Features – HarshaIQ AI Assistant for Coding, Study & Documents',
    description:
      'Explore HarshaIQ features: multilingual Gemini AI chat, PDF/DOCX/TXT/CSV document Q&A, code debugging tools, interactive study quizzes, Mermaid diagrams, voice chat, and Temporary Chat.',
    ogTitle: 'HarshaIQ Features – Coding Tools, Document Q&A, Study Mode & Voice Chat',
    ogDescription:
      'See everything built into HarshaIQ: 6 AI personas, 6 languages, document analysis, developer tools workbench, interactive charts, and privacy controls.',
  },
  {
    file: 'about.html',
    canonical: `${SITE_URL}/about`,
    title: 'About HarshaIQ – Multilingual AI Platform & Privacy Architecture',
    description:
      'Learn about HarshaIQ (also searched as Harsha IQ, Harsha AI, HarshaIQQ, and HarshIQ), powered by Google Gemini AI, FastAPI, React, and MongoDB for everyday productivity.',
    ogTitle: 'About HarshaIQ – Intelligent Multilingual AI Assistant',
    ogDescription:
      'Built for writing, coding, learning, and everyday productivity in English, Tamil, Hindi, Telugu, Malayalam, and Spanish.',
  },
  {
    file: 'faq.html',
    canonical: `${SITE_URL}/faq`,
    title: 'FAQ – HarshaIQ AI Assistant Questions, Privacy & Languages',
    description:
      'Answers to common questions about HarshaIQ: supported languages, Temporary Chat privacy, document formats (PDF/DOCX/TXT/CSV), voice chat daily limits, and study tools.',
    ogTitle: 'HarshaIQ FAQ – Languages, Documents, Privacy & Study Tools',
    ogDescription:
      'Everything you need to know about using HarshaIQ for writing, learning, coding, document Q&A, and private conversations.',
  },
];

function escapeHtmlAttr(value) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function harshaIqSeoRoutesPlugin() {
  return {
    name: 'harshaiq-seo-routes',
    closeBundle() {
      const distDir = path.resolve(process.cwd(), 'dist');
      const indexPath = path.join(distDir, 'index.html');
      if (!fs.existsSync(indexPath)) return;

      const baseHtml = fs.readFileSync(indexPath, 'utf-8');
      for (const route of STATIC_SEO_ROUTES) {
        const html = baseHtml
          .replace(/<title>[\s\S]*?<\/title>/, `<title>${escapeHtmlAttr(route.title)}</title>`)
          .replace(
            /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/,
            `<meta name="description" content="${escapeHtmlAttr(route.description)}" />`
          )
          .replace(
            /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/,
            `<link rel="canonical" href="${escapeHtmlAttr(route.canonical)}" />`
          )
          .replace(
            /<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/,
            `<meta property="og:url" content="${escapeHtmlAttr(route.canonical)}" />`
          )
          .replace(
            /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/,
            `<meta property="og:title" content="${escapeHtmlAttr(route.ogTitle)}" />`
          )
          .replace(
            /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/,
            `<meta property="og:description" content="${escapeHtmlAttr(route.ogDescription)}" />`
          )
          .replace(
            /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/,
            `<meta name="twitter:title" content="${escapeHtmlAttr(route.ogTitle)}" />`
          )
          .replace(
            /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/,
            `<meta name="twitter:description" content="${escapeHtmlAttr(route.ogDescription)}" />`
          );

        fs.writeFileSync(path.join(distDir, route.file), html, 'utf-8');
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), harshaIqSeoRoutesPlugin()],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'react-vendor',
              test: /node_modules[\\/](?:react|react-dom|scheduler)[\\/]/,
              priority: 30,
            },
            {
              name: 'markdown-vendor',
              test: /node_modules[\\/](?:react-markdown|unified|remark-.*|rehype-.*|mdast-.*|hast-.*|micromark.*|unist-.*|vfile.*)[\\/]/,
              priority: 20,
            },
            {
              name: 'icons-vendor',
              test: /node_modules[\\/]lucide-react[\\/]/,
              priority: 10,
            },
          ],
        },
      },
    },
  },
  server: {
    proxy: {
      '/api': 'http://127.0.0.1:8000',
    },
  },
});
