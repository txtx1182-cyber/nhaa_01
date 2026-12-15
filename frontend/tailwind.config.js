/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        nhaa: {
          primary: '#164B8C',
          primaryDark: '#0F386B',
          secondary: '#60A5FA',
          surface: '#EFF6FF',
          text: '#1E293B',
        },
      },
      fontFamily: {
        sans: ['Inter', 'Noto Sans Devanagari', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
