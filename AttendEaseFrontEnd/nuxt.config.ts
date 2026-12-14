export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',

  devtools: {
    enabled: true,
  },

  runtimeConfig: {
    public: {
      apiBase: 'http://localhost:3001/api',
      defaultMonth: 'today',
      defaultDate: 'today',
      defaultCalendarDate: 'today',
    },
  },

  css: ['~/assets/css/main.css'],
});
