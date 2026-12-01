/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', '-apple-system', 'BlinkMacSystemFont', 'sans-serif']
      },
      colors: {
        brand: { 50: '#F4FAE8', 100: '#E5F3CC', 500: '#6AB708', 600: '#5A9E06', 700: '#4A8404' },
        teal: { 50: '#EFF8FA', 600: '#24768A', 700: '#1D6374', 800: '#154B58' },
        ink: { 900: '#0F172A', 700: '#334155', 600: '#475569', 500: '#64748B', 400: '#94A3B8' },
        appbg: '#F6F8FA',
        line: '#E2E8F0'
      },
      boxShadow: {
        card: '0 4px 16px rgba(15, 23, 42, 0.06)',
        soft: '0 2px 10px rgba(15, 23, 42, 0.04)'
      },
      borderRadius: { xl2: '16px' }
    }
  },
  plugins: []
}
