/** @type {import('tailwindcss').Config} */
// "Broadcast night": the look of a live NFL broadcast graphics package.
// Navy field, flat solid panels, money green for actions and anything that's
// yours, signal red-orange for anything live. Gold is reserved for medals.
module.exports = {
  content: ["./src/**/*.{js,jsx,ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // Surfaces, darkest to lightest
        ink: {
          950: '#060a14',
          900: '#0a0f1c', // app background
          850: '#0e1525',
          800: '#121a2c', // panels
          750: '#172034',
          700: '#1c263c', // raised / inputs / pressed
          600: '#263150',
          500: '#3a4766',
        },
        line: '#212b42',
        chalk: '#f3f5f9',
        muted: '#98a3b8',
        dim: '#626e86',
        cash: { DEFAULT: '#36e08c', light: '#62eaa7', dark: '#1fc375' },
        signal: { DEFAULT: '#ff5b3a', light: '#ff7d62' },
        sky: { DEFAULT: '#5db7ff', light: '#86caff' },
        medal: '#ffc941',
      },
      fontFamily: {
        display: ['Archivo', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        body: ['Archivo', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        sans: ['Archivo', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      borderRadius: {
        panel: '22px',
      },
      boxShadow: {
        card: 'none',
        float: '0 18px 40px -16px rgba(0,0,0,0.7), 0 0 0 1px rgba(255,255,255,0.06)',
        glow: '0 0 0 1px rgba(54,224,140,0.45)',
      },
      keyframes: {
        'sheet-up': { '0%': { transform: 'translateY(100%)' }, '100%': { transform: 'translateY(0)' } },
        'pop-in': { '0%': { opacity: 0, transform: 'scale(0.96)' }, '100%': { opacity: 1, transform: 'scale(1)' } },
        'toast-in': { '0%': { opacity: 0, transform: 'translateY(12px)' }, '100%': { opacity: 1, transform: 'translateY(0)' } },
      },
      animation: {
        'sheet-up': 'sheet-up 320ms cubic-bezier(0.2, 0.9, 0.25, 1) both',
        'pop-in': 'pop-in 200ms ease-out both',
        'toast-in': 'toast-in 220ms ease-out both',
      },
    },
  },
  plugins: [],
};
