export const PERSONAS = [
  {
    id: 'general',
    label: 'General Assistant',
    short: 'General',
    description: 'Balanced, clear everyday help across any topic.',
  },
  {
    id: 'developer',
    label: 'Developer',
    short: 'Developer',
    description: 'Production code, debugging, architecture, and best practices.',
  },
  {
    id: 'teacher',
    label: 'Teacher',
    short: 'Teacher',
    description: 'Step-by-step explanations with analogies and quick checks.',
  },
  {
    id: 'researcher',
    label: 'Researcher',
    short: 'Researcher',
    description: 'Structured analysis, comparisons, and nuanced trade-offs.',
  },
  {
    id: 'writer',
    label: 'Writer',
    short: 'Writer',
    description: 'Polished emails, essays, storytelling, and clear editing.',
  },
  {
    id: 'interview',
    label: 'Interview Assistant',
    short: 'Interview',
    description: 'Mock interviews, STAR stories, and DSA/system design prep.',
  },
];

export const PROMPT_LIBRARY = [
  {
    id: 'code-review',
    category: 'Developer',
    title: 'Senior Code Review',
    prompt:
      'Review the following code for bugs, security risks, edge cases, and readability improvements. Provide a refactored version:\n\n```\n// Paste your code here\n```',
  },
  {
    id: 'system-design',
    category: 'Developer',
    title: 'Architecture & Trade-offs',
    prompt:
      'Design a scalable architecture for [describe feature/system], including data model, API endpoints, caching strategy, and failure-mode handling.',
  },
  {
    id: 'feynman-study',
    category: 'Study',
    title: 'Learn with Feynman Technique',
    prompt:
      'Teach me [topic] from first principles as if I am a beginner, then quiz me with 3 short questions to test my understanding.',
  },
  {
    id: 'study-plan',
    category: 'Study',
    title: 'Focused Study Roadmap',
    prompt:
      'Create a 7-day structured study plan to master [subject], with daily goals, practice exercises, and common pitfalls to avoid.',
  },
  {
    id: 'mock-interview',
    category: 'Interview',
    title: 'Interactive Mock Interview',
    prompt:
      'Act as an interviewer for a [role] position. Ask me one technical or behavioral question at a time, wait for my answer, and give constructive feedback.',
  },
  {
    id: 'star-story',
    category: 'Interview',
    title: 'Polish STAR Answer',
    prompt:
      'Help me refine this experience into a crisp STAR (Situation, Task, Action, Result) interview answer with measurable impact:\n\n[Describe experience]',
  },
  {
    id: 'research-brief',
    category: 'Research',
    title: 'Deep Comparison Matrix',
    prompt:
      'Compare [Option A] vs [Option B] vs [Option C] across performance, cost, learning curve, pros/cons, and ideal use cases in a markdown table.',
  },
  {
    id: 'exec-email',
    category: 'Writing',
    title: 'Crisp Professional Email',
    prompt:
      'Rewrite the following draft into a clear, polite, and concise professional email with a strong subject line:\n\n[Paste draft]',
  },
];
