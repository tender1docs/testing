/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // myHE identity is monochrome — a graphite / near-black "brand" scale so the whole UI
        // (buttons, links, focus rings, active tab) reads as one black-and-white identity.
        brand: {
          50:  '#fafafa',
          100: '#f0f0f1',
          200: '#dcdcde',
          300: '#b9b9bd',
          400: '#8a8a90',
          500: '#5c5c62',
          600: '#26262b', // primary buttons / active
          700: '#18181b', // hover
          800: '#101012',
          900: '#0b0b0c',
          950: '#050506',
        },
        canvas: '#F8F9FA',
        ink: {
          DEFAULT: '#0F172A',
          soft: '#334155',
          muted: '#64748B',
          faint: '#94A3B8',
        },
        line: '#ECEEF1',
        hero: {
          from: '#FBF8F1',
          to:   '#EAF4F0',
        },
        valid:  { bg: '#ECFDF3', text: '#16A34A', ring: '#BBF7D0' },
        warn:   { bg: '#FEF7E7', text: '#B45309', ring: '#FDE68A' },
        danger: { bg: '#FEF2F2', text: '#DC2626', ring: '#FECACA' },
        pdf:    '#EF6E6E',
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'Helvetica', 'Arial', 'sans-serif'],
        // The myHE wordmark's flowing "my" — matches the shared hub topbar.
        script: ['Allura', 'Segoe Script', 'cursive'],
      },
      borderRadius: {
        xl: '12px',
        '2xl': '16px',
        '3xl': '20px',
      },
      boxShadow: {
        card: '0 1px 2px rgba(16,24,40,0.04), 0 1px 3px rgba(16,24,40,0.06)',
        soft: '0 4px 16px rgba(16,24,40,0.06)',
        lift: '0 12px 32px rgba(16,24,40,0.12)',
        glow: '0 0 0 3px rgba(24,24,27,0.16)',
      },
      keyframes: {
        'fade-up': { '0%': { opacity: 0, transform: 'translateY(8px)' }, '100%': { opacity: 1, transform: 'translateY(0)' } },
        'pulse-ring': { '0%,100%': { opacity: 0.45 }, '50%': { opacity: 1 } },
        'fade-in': { from: { opacity: 0 }, to: { opacity: 1 } },
        dash: { to: { 'stroke-dashoffset': '-24' } },
      },
      animation: {
        'fade-up': 'fade-up .4s cubic-bezier(.16,1,.3,1) both',
        'pulse-ring': 'pulse-ring 1.4s ease-in-out infinite',
        // No `both`: once it has run, the element's own opacity class takes over so a fade-OUT
        // transition still works (a forwards fill would pin it open).
        'fade-in': 'fade-in .2s ease-out',
        dash: 'dash 0.6s linear infinite',
      },
    },
  },
  plugins: [],
}
