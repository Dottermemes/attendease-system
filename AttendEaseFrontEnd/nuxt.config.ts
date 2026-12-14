export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',

  devtools: {
    enabled: true,
  },

  runtimeConfig: {
    public: {
      apiBase: 'http://localhost:3001/api',
      defaultMonth: '2026-09',
      defaultDate: '2026-09-16',
      defaultCalendarDate: '2026-09-09',
    },
  },

  css: ['~/assets/css/main.css'],
});
