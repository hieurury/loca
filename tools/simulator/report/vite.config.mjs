import base from '../../../apps/web/vite.config.ts';

export default {
  ...base,
  envDir: false,
  cacheDir: process.env.LOCA_REPORT_VITE_CACHE,
  server: {
    ...base.server,
    proxy: {
      '/uploads': { target: 'http://127.0.0.1:3096', changeOrigin: true },
    },
  },
};
