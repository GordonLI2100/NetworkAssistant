import path from 'path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, '.', '');
    return {
      server: {
        port: 3000,
        host: '0.0.0.0',
      },
      plugins: [react()],
      define: {
        'process.env.API_KEY': JSON.stringify(env.GEMINI_API_KEY),
        'process.env.GEMINI_API_KEY': JSON.stringify(env.GEMINI_API_KEY),
        'process.env.DB_PATH': JSON.stringify(env.DB_PATH),
        'process.env.DB_TABLE': JSON.stringify(env.DB_TABLE),
        'process.env.SOURCE_COLUMN': JSON.stringify(env.SOURCE_COLUMN),
        'process.env.TARGET_COLUMN': JSON.stringify(env.TARGET_COLUMN),
        'process.env.INTERACTION_COLUMN': JSON.stringify(env.INTERACTION_COLUMN),
        'process.env.SCORE_COLUMN': JSON.stringify(env.SCORE_COLUMN),
        'process.env.TYPE_COLUMN': JSON.stringify(env.TYPE_COLUMN),
        'process.env.RESULT_LIMIT': JSON.stringify(env.RESULT_LIMIT)
      },
      resolve: {
        alias: {
          '@': path.resolve(__dirname, '.'),
        }
      }
    };
});
