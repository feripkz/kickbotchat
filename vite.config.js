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

// Corta el mensaje en la cola antes de entregarlo a Web Speech o Piper, así la
// censura funciona también con voces generadas localmente y no solo con el
// sintetizador del navegador. Se bloquea el mensaje completo ante contenido
// detectado para no arriesgar la lectura de partes de una amenaza/insulto.
const censorChatAudio = {
  name: 'censor-chat-audio',
  transform(code, id) {
    if (!id.endsWith('/src/main.jsx')) return null;
    const marker = 'const s = currentSettings.current;';
    if (!code.includes(marker)) return null;
    const guard = `${marker}\n    if (window.kivozCensuraActiva?.() && window.kivozDetectarContenido?.([item.user, item.text].join(' '))) {\n      window.kivozEmitirPitido?.(s.volume).then(() => finishItem(item, true));\n      return;\n    }`;
    const transformed = code.replace(marker, guard);
    return transformed === code ? null : { code: transformed, map: null };
  },
};

export default defineConfig({ plugins: [react(), censorChatAudio, piperAssets] });
