/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        surface: {
          950: '#090b10',
          900: '#0e1118',
          850: '#131722',
          800: '#1a2030',
          700: '#262f45',
        },
        brand: {
          400: '#7c8cff',
          500: '#5b6cf9',
          600: '#4654e6',
        },
      },
    },
  },
  plugins: [],
};
