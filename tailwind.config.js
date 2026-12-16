/** @type {import('tailwindcss').Config} */
const token = (name) => `rgb(var(--c-${name}) / <alpha-value>)`;

export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      // Same subtle corners as the client web (4px) on cards, buttons and inputs. 2xl stays
      // rounder for bottom sheets and drawers, like the client's tracking drawer.
      borderRadius: {
        md: '0.25rem',
        lg: '0.25rem',
        xl: '0.25rem',
      },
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
        'on-bad': token('on-bad'),
        warn: token('warn'),
      },
    },
  },
  plugins: [],
};
