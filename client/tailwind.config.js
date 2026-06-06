export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        night: '#0a0f1e',
        panel: '#111827',
        panelSoft: '#162034',
        biotech: '#00d4aa',
        warning: '#f59e0b',
        danger: '#ef4444',
        ink: '#e2e8f0'
      },
      fontFamily: {
        display: ['Space Grotesk', 'Syne', 'system-ui', 'sans-serif'],
        sans: ['DM Sans', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace']
      },
      boxShadow: {
        glow: '0 0 28px rgba(0, 212, 170, 0.22)'
      }
    }
  },
  plugins: []
};
