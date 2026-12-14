import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';

// Never ship handover ZIP archives or prompt docs from public/media into dist/media.
function excludeHandoverMedia() {
  return {
    name: 'exclude-handover-media',
    closeBundle() {
      const mediaDist = path.resolve('dist/media');
      if (!fs.existsSync(mediaDist)) return;
      for (const entry of fs.readdirSync(mediaDist)) {
        if (entry.endsWith('.zip') || entry === 'MASTER-IMPLEMENTATION-PROMPT.md') {
          fs.rmSync(path.join(mediaDist, entry), { force: true });
        }
      }
      if (fs.readdirSync(mediaDist).length === 0) {
        fs.rmdirSync(mediaDist);
      }
    },
  };
}

export default defineConfig({
  server: { proxy: { '/api': 'http://127.0.0.1:8080' } },
  build: { sourcemap: false },
  plugins: [excludeHandoverMedia()],
});
