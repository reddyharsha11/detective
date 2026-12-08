/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', 'sans-serif'],
        display: ['"Space Grotesk"', '"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace']
      },
      colors: {
        page: 'rgb(var(--color-bg-page) / <alpha-value>)',
        surface: 'rgb(var(--color-bg-surface) / <alpha-value>)',
        elevated: 'rgb(var(--color-bg-elevated) / <alpha-value>)',
        ink: 'rgb(var(--color-ink) / <alpha-value>)',
        subtle: 'rgb(var(--color-border-subtle) / <alpha-value>)',
        control: 'rgb(var(--color-border-control) / <alpha-value>)',
        primary: 'rgb(var(--color-text-primary) / <alpha-value>)',
        muted: 'rgb(var(--color-text-muted) / <alpha-value>)',
        lilac: {
          DEFAULT: 'rgb(var(--color-lilac) / <alpha-value>)',
          hover: 'rgb(var(--color-lilac-hover) / <alpha-value>)'
        },
        limeacid: {
          DEFAULT: 'rgb(var(--color-lime) / <alpha-value>)',
          hover: 'rgb(var(--color-lime-hover) / <alpha-value>)'
        },
        accent: {
          DEFAULT: 'rgb(var(--color-accent) / <alpha-value>)',
          hover: 'rgb(var(--color-accent-hover) / <alpha-value>)',
          secondary: 'rgb(var(--color-accent-secondary) / <alpha-value>)',
          soft: 'rgb(var(--color-accent-soft) / <alpha-value>)'
        },
        btn: {
          primary: 'rgb(var(--color-btn-primary) / <alpha-value>)',
          'primary-hover': 'rgb(var(--color-btn-primary-hover) / <alpha-value>)'
        },
        success: {
          DEFAULT: 'rgb(var(--color-success) / <alpha-value>)',
          bg: 'rgb(var(--color-success-bg) / <alpha-value>)',
          border: 'rgb(var(--color-success-border) / <alpha-value>)'
        },
        warning: {
          DEFAULT: 'rgb(var(--color-warning) / <alpha-value>)',
          bg: 'rgb(var(--color-warning-bg) / <alpha-value>)',
          border: 'rgb(var(--color-warning-border) / <alpha-value>)'
        },
        danger: {
          DEFAULT: 'rgb(var(--color-danger) / <alpha-value>)',
          bg: 'rgb(var(--color-danger-bg) / <alpha-value>)',
          border: 'rgb(var(--color-danger-border) / <alpha-value>)'
        }
      },
      boxShadow: {
        neo: '3px 3px 0px 0px rgb(var(--color-shadow-ink))',
        'neo-lg': '5px 5px 0px 0px rgb(var(--color-shadow-ink))',
        'neo-sm': '2px 2px 0px 0px rgb(var(--color-shadow-ink))'
      },
      transitionDuration: {
        theme: '180ms'
      }
    }
  },
  plugins: []
};
