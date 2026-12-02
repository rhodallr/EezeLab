/** @type {import('tailwindcss').Config} */
const token = (name) => `rgb(var(${name}) / <alpha-value>)`;

module.exports = {
  content: ['./app/**/*.{js,jsx}', './components/**/*.{js,jsx}', './lib/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          DEFAULT: token('--brand-primary'),
          hover: token('--brand-primary-hover'),
          contrast: token('--brand-primary-contrast'),
        },
        accent: token('--brand-accent'),
        ink: {
          DEFAULT: token('--brand-ink'),
          soft: token('--brand-ink-soft'),
        },
        muted: token('--brand-muted'),
        line: token('--brand-line'),
        surface: token('--brand-surface'),
        canvas: token('--brand-canvas'),
        night: token('--brand-night'),
        success: token('--brand-success'),
        warning: token('--brand-warning'),
        danger: token('--brand-danger'),
        info: token('--brand-info'),
      },
      fontFamily: {
        sans: ['var(--font-brand)'],
        display: ['var(--font-display)'],
        mono: ['var(--font-mono)'],
      },
      borderRadius: {
        sm: 'var(--radius-sm)',
        md: 'var(--radius-md)',
        lg: 'var(--radius-lg)',
        pill: 'var(--radius-pill)',
      },
      boxShadow: {
        card: 'var(--shadow-card)',
        float: 'var(--shadow-float)',
      },
    },
  },
  plugins: [],
};
