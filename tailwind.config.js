/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/**/*.{js,jsx,ts,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: { DEFAULT: '#e3a83d', dark: '#b8842a' },
        orange: { DEFAULT: '#ff7a45' },
        surface: { 1: '#0c1a13', 2: '#11231a', 3: '#183026', 4: '#1f3a2d' },
        border: { DEFAULT: '#284636', light: '#3a5c4a' },
      },
      fontFamily: {
        display: ['"Big Shoulders Display"', 'sans-serif'],
        body: ['Figtree', 'sans-serif'],
        sans: ['Figtree', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
