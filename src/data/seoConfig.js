export const SITE_URL = 'https://harshaiqq.vercel.app';

export const BRAND_NAME = 'HarshaIQ';

export const BRAND_VARIATIONS = [
  'HarshaIQ',
  'Harsha IQ',
  'HarshaIQQ',
  'HarshIQ',
  'Harsha AI',
  'HarshaIQ AI',
  'HarshaIQ Assistant',
];

export const SEO_ROUTES = {
  '/': {
    path: '/',
    canonical: `${SITE_URL}/`,
    title: 'HarshaIQ - Smart AI Assistant for Writing, Learning & Coding',
    description:
      'Discover HarshaIQ, your intelligent AI assistant for writing, coding, learning and everyday tasks. Experience smarter conversations and AI-powered productivity.',
    ogTitle: 'HarshaIQ - Smart AI Assistant for Writing, Learning & Coding',
    ogDescription:
      'Chat in 6 languages, analyze PDF/DOCX/CSV documents, debug code, generate study flashcards & quizzes, and use Temporary Chat with HarshaIQ.',
    robots: 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1',
    section: 'home',
  },
  '/features': {
    path: '/features',
    canonical: `${SITE_URL}/features`,
    title: 'Features – HarshaIQ AI Assistant for Coding, Study & Documents',
    description:
      'Explore HarshaIQ features: multilingual Gemini AI chat, PDF/DOCX/TXT/CSV document Q&A, code debugging tools, interactive study quizzes, Mermaid diagrams, voice chat, and Temporary Chat.',
    ogTitle: 'HarshaIQ Features – Coding Tools, Document Q&A, Study Mode & Voice Chat',
    ogDescription:
      'See everything built into HarshaIQ: 6 AI personas, 6 languages, document analysis, developer tools workbench, interactive charts, and privacy controls.',
    robots: 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1',
    section: 'features',
  },
  '/about': {
    path: '/about',
    canonical: `${SITE_URL}/about`,
    title: 'About HarshaIQ – Multilingual AI Platform & Privacy Architecture',
    description:
      'Learn about HarshaIQ (also searched as Harsha IQ, Harsha AI, HarshaIQQ, and HarshIQ), powered by Google Gemini AI, FastAPI, React, and MongoDB for everyday productivity.',
    ogTitle: 'About HarshaIQ – Intelligent Multilingual AI Assistant',
    ogDescription:
      'Built for writing, coding, learning, and everyday productivity in English, Tamil, Hindi, Telugu, Malayalam, and Spanish.',
    robots: 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1',
    section: 'about',
  },
  '/faq': {
    path: '/faq',
    canonical: `${SITE_URL}/faq`,
    title: 'FAQ – HarshaIQ AI Assistant Questions, Privacy & Languages',
    description:
      'Answers to common questions about HarshaIQ: supported languages, Temporary Chat privacy, document formats (PDF/DOCX/TXT/CSV), voice chat daily limits, and study tools.',
    ogTitle: 'HarshaIQ FAQ – Languages, Documents, Privacy & Study Tools',
    ogDescription:
      'Everything you need to know about using HarshaIQ for writing, learning, coding, document Q&A, and private conversations.',
    robots: 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1',
    section: 'faq',
  },
};

export const PUBLIC_FEATURES = [
  {
    category: 'Multilingual AI Chat',
    title: '6 Languages & 6 Specialized Personas',
    description:
      'Switch seamlessly between English, Tamil, Hindi, Telugu, Malayalam, and Spanish with tailored personas: General Assistant, Developer, Teacher, Researcher, Writer, and Interview Assistant.',
  },
  {
    category: 'Developer Workbench',
    title: 'Code Explanation, Debugging & Diagrams',
    description:
      'Explain, debug, format, or detect programming languages, run slash commands (/code, /debug, /quiz), compare responses side by side, and preview Mermaid flowcharts, data charts, and live HTML/SVG.',
  },
  {
    category: 'Document Intelligence',
    title: 'PDF, DOCX, TXT & CSV Q&A',
    description:
      'Upload documents up to 5 MB, attach up to 3 files at once for multi-document analysis and summarization, inspect extracted text, and export answers cleanly as PDF, DOCX, Markdown, or TXT.',
  },
  {
    category: 'Student Study Suite',
    title: 'Study Mode, Flashcards & Graded Quizzes',
    description:
      'Learn step by step with Study Mode, generate difficulty-tiered flashcards and multiple-choice quizzes from any topic or uploaded document, track quiz scores, and use the built-in 25/5 Focus Timer.',
  },
  {
    category: 'Multimodal & Voice',
    title: 'Visual Analysis & Hands-Free Voice Chat',
    description:
      'Attach PNG, JPEG, or WebP screenshots for AI analysis, fetch public web page context directly from URLs in chat, listen via Read Aloud, or converse using browser Voice Chat (5 min/day limit).',
  },
  {
    category: 'Privacy & Workspace Controls',
    title: 'Temporary Chat, Folders & Data Export',
    description:
      'Keep sensitive prompts out of persistent history with in-memory Temporary Chat, toggle AI memory anytime, organize chats into folders with auto-expiry (24h/7d), export your full JSON archive, or delete your account.',
  },
];

export const PUBLIC_FAQS = [
  {
    question: 'What is HarshaIQ (also searched as Harsha IQ, Harsha AI, HarshaIQQ, or HarshIQ)?',
    answer:
      'HarshaIQ is a web-based multilingual AI assistant powered by Google Gemini AI, designed for writing, coding, learning, document Q&A, and everyday productivity. The official website is https://harshaiqq.vercel.app/.',
  },
  {
    question: 'Which languages does the HarshaIQ AI Assistant support?',
    answer:
      'HarshaIQ supports 6 languages for both the interface and AI responses: English, Tamil (தமிழ்), Hindi (हिन्दी), Telugu (తెలుగు), Malayalam (മലയാളം), and Spanish (Español).',
  },
  {
    question: 'What document formats can I upload to HarshaIQ?',
    answer:
      'You can upload PDF, DOCX, TXT, and CSV files up to 5 MB each, preview the extracted text, attach up to 3 documents to a conversation for targeted Q&A or summarization, and export AI outputs as PDF, DOCX, TXT, or Markdown.',
  },
  {
    question: 'How does Temporary Chat protect privacy in HarshaIQ?',
    answer:
      'When Temporary Chat is enabled, conversations live only in temporary server session memory (automatically expiring after 2 hours), are excluded from your saved MongoDB chat history, and do not read from or write to your long-term AI Memory.',
  },
  {
    question: 'How do Voice Chat and Study Tools work?',
    answer:
      'Voice Chat uses your browser Speech Recognition and speech synthesis for hands-free conversations with a 5-minute daily usage allowance (resetting daily at 00:00 UTC). Study Mode provides guided teaching, interactive flashcards, graded quizzes, score tracking, and a 25/5 Pomodoro focus timer.',
  },
  {
    question: 'How can I contact the HarshaIQ team or report an issue?',
    answer:
      'You can reach the open-source repository and issue tracker at https://github.com/crafterzprimetech/HarshaIQ.com for bug reports, feature feedback, or technical inquiries.',
  },
];
