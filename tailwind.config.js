/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/**/*.{js,jsx,ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // Field-at-night greens, darkest to lightest
        turf: {
          950: '#07120c',
          900: '#0c1a13',
          850: '#0f2118',
          800: '#13291f',
          750: '#173126',
          700: '#1c3a2c',
          600: '#284636',
          500: '#3a5c4a',
        },
        chalk: '#f3f0e4',
        muted: '#a3b8ab',
        dim: '#6f8a7b',
        gold: { DEFAULT: '#e3a83d', light: '#f0bd5a', dark: '#cf9530' },
        sky: { DEFAULT: '#7ec3ea', light: '#98d0f0' },
        flag: '#ff7a45',
        // legacy aliases still used by a few class strings
        brand: { DEFAULT: '#e3a83d', dark: '#b8842a' },
        surface: { 1: '#0c1a13', 2: '#11231a', 3: '#183026', 4: '#1f3a2d' },
        border: { DEFAULT: '#284636', light: '#3a5c4a' },
      },
      fontFamily: {
        display: ['"Big Shoulders Display"', 'sans-serif'],
        body: ['Figtree', 'sans-serif'],
        sans: ['Figtree', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 0 0 rgba(255,255,255,0.04) inset, 0 10px 30px -12px rgba(0,0,0,0.6)',
        glow: '0 0 0 1px rgba(227,168,61,0.35), 0 12px 40px -10px rgba(227,168,61,0.45)',
      },
      keyframes: {
        'sheet-up': { '0%': { transform: 'translateY(100%)' }, '100%': { transform: 'translateY(0)' } },
        'pop-in': { '0%': { opacity: 0, transform: 'scale(0.96)' }, '100%': { opacity: 1, transform: 'scale(1)' } },
        'toast-in': { '0%': { opacity: 0, transform: 'translateY(12px)' }, '100%': { opacity: 1, transform: 'translateY(0)' } },
      },
      animation: {
        'sheet-up': 'sheet-up 260ms cubic-bezier(0.2, 0.9, 0.3, 1) both',
        'pop-in': 'pop-in 200ms ease-out both',
        'toast-in': 'toast-in 220ms ease-out both',
      },
    },
  },
  plugins: [],
};
