/** @type {import('tailwindcss').Config} */
const token = (name) => `rgb(var(--c-${name}) / <alpha-value>)`;

export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      // The Silica Drive phone app's palette (dashboardDark / dashboardLight), set in index.css.
      colors: {
        bg: token('bg'),
        sheet: token('sheet'),
        card: token('card'),
        raised: token('raised'),
        line: token('line'),
        ink: token('ink'),
        ink2: token('ink2'),
        muted: token('muted'),
        accent: token('accent'),
        'on-accent': token('on-accent'),
        ok: token('ok'),
        bad: token('bad'),
        warn: token('warn'),
      },
    },
  },
  plugins: [],
};
