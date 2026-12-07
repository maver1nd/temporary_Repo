import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        navy: {
          bg: '#0B1020',
          surface: '#121933',
          elevated: '#172042',
          border: '#26305A',
        },
        accent: {
          purple: '#7C5CFF',
          'purple-hover': '#6B48F5',
        },
        text: {
          primary: '#F2F4FA',
          secondary: '#A3AAC7',
        },
        medal: {
          gold: '#D4AF37',
          silver: '#C0C6D4',
          bronze: '#B87333',
        },
        status: {
          success: '#22C55E',
          warning: '#F59E0B',
          danger: '#EF4444',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      borderRadius: {
        card: '12px',
      },
      maxWidth: {
        portal: '1200px',
      },
      boxShadow: {
        card: '0 8px 24px -8px rgba(4, 7, 18, 0.55)',
      },
    },
  },
  plugins: [],
};

export default config;
