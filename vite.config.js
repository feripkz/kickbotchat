import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { copyFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const piperAssets = {
  name: 'copy-piper-assets',
  apply: 'build',
  closeBundle() {
    const source = resolve('node_modules/piper-tts-web/dist');
    const destination = resolve('dist');
    const files = [
      ['onnx/ort-wasm-simd-threaded.wasm', 'onnx/ort-wasm-simd-threaded.wasm'],
      ['piper/piper_phonemize.data', 'piper/piper_phonemize.data'],
      ['piper/piper_phonemize.wasm', 'piper/piper_phonemize.wasm'],
      ['worker/ExpressionWebWorker.js', 'worker/ExpressionWebWorker.js'],
      ['worker/OnnxWebWorker.js', 'worker/OnnxWebWorker.js'],
      ['worker/PhonemizeWebWorker.js', 'worker/PhonemizeWebWorker.js'],
    ];
    for (const [from, to] of files) {
      mkdirSync(resolve(destination, to, '..'), { recursive: true });
      copyFileSync(resolve(source, from), resolve(destination, to));
    }
  },
};

const censorChatAudio = {
  name: 'censor-chat-words',
  transform(code, id) {
    if (!id.endsWith('/src/main.jsx')) return null;

    const marker = 'const s = currentSettings.current;';
    if (!code.includes(marker)) return null;

    const guard = `${marker}
    if (window.kivozCensuraActiva?.() && window.kivozDetectarContenido?.([item.user, item.text].join(' '))) {
      const volumenLectura = s.volume;
      try { localStorage.setItem('kivoz:censura-volumen', String(volumenLectura)); } catch {}
    }`;

    const transformed = code.replace(marker, guard);
    return transformed === code ? null : { code: transformed, map: null };
  },
};

export default defineConfig({ plugins: [react(), censorChatAudio, piperAssets] });
