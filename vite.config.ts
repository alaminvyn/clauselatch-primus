import { defineConfig } from 'vite';
import official from './api/official.ts';

export default defineConfig({
  server: { host: '127.0.0.1' },
  plugins: [{
    name: 'official-register',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.url?.split('?', 1)[0] === '/api/official') void official(req, res);
        else next();
      });
    },
  }],
});
