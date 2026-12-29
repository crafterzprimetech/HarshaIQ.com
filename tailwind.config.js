/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          'Geist',
          '"Plus Jakarta Sans"',
          '"Noto Sans Tamil"',
          '-apple-system',
          'BlinkMacSystemFont',
          '"Segoe UI"',
          'Roboto',
          '"Nirmala UI"',
          'sans-serif',
        ],
        serif: [
          '"Plus Jakarta Sans"',
          'Geist',
          '"Noto Sans Tamil"',
          'sans-serif',
        ],
        mono: [
          '"Geist Mono"',
          '"JetBrains Mono"',
          'ui-monospace',
          'SFMono-Regular',
          'Menlo',
          'Monaco',
          'Consolas',
          'monospace',
        ],
      },
      colors: {
        navy: '#0a0f1d',
        surface: '#111827',
        card: 'rgba(17, 24, 39, 0.72)',
      },
    },
  },
  plugins: [],
};
