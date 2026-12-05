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

// The list is an editable starting point, not a complete moderation policy.
// Spanish seed terms adapted from LDNOOBW under CC BY 4.0; see the attribution
// link rendered in the dictionary screen.
const censorship = {
  name: 'editable-chat-dictionary',
  transform(code, id) {
    if (!id.endsWith('/src/main.jsx')) return null;
    let transformed = code;
    const defaultsMarker = "const defaults = { channel: '', tiktokChannel: '', command: '!aa', voice: '', voiceRules: [], rate: 1, pitch: 1, volume: .8, readName: true, skipLinks: true, skipEmotes: true, cooldown: 3, maxLength: 200, blocked: '', audience: 'all' };";
    const words = 'asesinato, asno, bastardo, bollera, cabrón, caca, chupada, chupapollas, chupetón, concha, concha de tu madre, coño, coprofagía, culo, drogas, esperma, fiesta de salchichas, follador, follar, gilipichis, gilipollas, hacer una paja, haciendo el amor, heroína, hija de puta, hijaputa, hijo de puta, hijoputa, idiota, imbécil, infierno, jilipollas, kapullo, lameculos, maciza, macizorra, maldito, mamada, marica, maricón, mariconazo, mierda, nazi, orina, pedo, pendejo, pervertido, pezón, pinche, pis, prostituta, puta, racista, ramera, sádico, semen, sexo, sexo oral, soplagaitas, soplapollas, tetas grandes, tía buena, travesti, trío, verga, vete a la mierda, vulva';
    if (transformed.includes(defaultsMarker)) {
      transformed = transformed.replace(defaultsMarker, `const DEFAULT_CENSORED_WORDS = ${JSON.stringify(words)};\nconst parseCensorship = raw => {\n  const enabled = !String(raw || '').startsWith('!off\\n');\n  const explicit = String(raw || '').startsWith('!on\\n') || !enabled;\n  const source = String(raw || '').replace(/^!(?:on|off)\\n/, '');\n  const entries = source.split(',').map(word => word.trim()).filter(Boolean);\n  const legacy = !explicit && entries.length ? entries : [];\n  const list = explicit ? entries : [...DEFAULT_CENSORED_WORDS.split(', '), ...legacy];\n  return { enabled, words: [...new Map(list.map(word => [word.normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').toLocaleLowerCase(), word.trim()])).values()].filter(Boolean) };\n};\nconst packCensorship = (enabled, words) => \\`!\\${enabled ? 'on' : 'off'}\\n\\${words.map(word => word.trim()).filter(Boolean).join(', ')}\\`;\nconst hasBlockedWord = (text, words) => {\n  const normalized = \\` \\${String(text).normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').toLocaleLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()} \\`;\n  return words.some(word => { const term = word.normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').toLocaleLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); return term && normalized.includes(\\` \\${term} \\`); });\n};\n${defaultsMarker.replace("blocked: ''", `blocked: '!on\\\\n${words}'`)}`);
    }
    transformed = transformed.replace(
      "const nav = [{ name: 'Panel general', icon: LayoutDashboard }, { name: 'Voces', icon: Mic2 }, { name: 'Reglas de lectura', icon: ListFilter }, { name: 'Actividad', icon: AudioLines }];",
      "const nav = [{ name: 'Panel general', icon: LayoutDashboard }, { name: 'Voces', icon: Mic2 }, { name: 'Reglas de lectura', icon: ListFilter }, { name: 'Diccionario', icon: ShieldCheck }, { name: 'Actividad', icon: AudioLines }];",
    );
    transformed = transformed.replace(
      "    const badges = Array.isArray(payload.sender?.identity?.badges) ? payload.sender.identity.badges : [];",
      `    if (matched && text) {\n      const censorship = parseCensorship(s.blocked);\n      if (censorship.enabled && hasBlockedWord(text, censorship.words)) {\n        const item = { id, user, text, content, platform, time: time(), state: 'Palabra bloqueada' };\n        setHistory(h => [item, ...h].slice(0, 150));\n        setFiltered(n => n + 1);\n        return;\n      }\n    }\n    const badges = Array.isArray(payload.sender?.identity?.badges) ? payload.sender.identity.badges : []`,
    );
    transformed = transformed.replace("    const blocked = s.blocked.split(',').map(w => w.trim().toLocaleLowerCase()).filter(Boolean);\n", '');
    transformed = transformed.replace(" : blocked.some(w => text.toLocaleLowerCase().includes(w)) ? 'Palabra bloqueada' : '';", " : '';");
    transformed = transformed.replace(
      '<div className="field"><label htmlFor="blocked">Palabras bloqueadas</label><input id="blocked" placeholder="Separa las palabras con comas" value={settings.blocked} onChange={e => patch(\'blocked\', e.target.value)}/></div>',
      '<div className="dictionary-shortcut"><div><strong>Diccionario de censura</strong><small>Administra las palabras que hacen que un mensaje se omita.</small></div><button className="button secondary" onClick={() => setPage(\'Diccionario\')}>Abrir diccionario <ArrowRight size={15}/></button></div>',
    );
    const rulesMarker = "  {page === 'Reglas de lectura' && <section className=\"card standalone\">";
    if (transformed.includes(rulesMarker) && !transformed.includes("page === 'Diccionario' &&")) {
      const dictionaryPage = `  {page === 'Diccionario' && <section className=\"card standalone dictionary-page\">\n    <div className=\"card-heading\"><div className=\"section-title\"><span className=\"section-icon\"><ShieldCheck size={19}/></span><h2>Diccionario de palabras censuradas</h2></div><span className=\"tag\">{parseCensorship(settings.blocked).words.length} PALABRAS</span></div>\n    <p className=\"muted\">Cuando la censura está activa, los mensajes con una coincidencia se descartan antes de entrar a la cola de voz.</p>\n    <div className=\"dictionary-toggle\"><div><strong>{parseCensorship(settings.blocked).enabled ? 'Censura activada' : 'Censura desactivada'}</strong><small>El cambio se conserva al guardar los ajustes.</small></div><button type=\"button\" className={parseCensorship(settings.blocked).enabled ? 'button primary' : 'button secondary'} aria-pressed={parseCensorship(settings.blocked).enabled} onClick={() => { const current = parseCensorship(settings.blocked); patch('blocked', packCensorship(!current.enabled, current.words)); }}> {parseCensorship(settings.blocked).enabled ? 'Desactivar' : 'Activar'} censura</button></div>\n    <label className=\"dictionary-label\" htmlFor=\"censored-words\">Palabras y frases (una por línea)</label>\n    <textarea id=\"censored-words\" className=\"dictionary-editor\" rows={18} maxLength={2000} spellCheck=\"false\" value={parseCensorship(settings.blocked).words.join('\\n')} onChange={event => { const current = parseCensorship(settings.blocked); patch('blocked', packCensorship(current.enabled, event.target.value.split(/[\\n,]+/).map(word => word.trim()).filter(Boolean))); }}/>\n    <div className=\"dictionary-footer\"><span>{parseCensorship(settings.blocked).words.length} términos · coincidencia por palabra o frase</span><button className=\"button secondary\" onClick={save} disabled={saving || !loaded}>{saving ? 'Guardando…' : 'Guardar diccionario'}</button></div>\n    <p className=\"dictionary-attribution\">Lista inicial en español basada en <a href=\"https://github.com/LDNOOBW/List-of-Dirty-Naughty-Obscene-and-Otherwise-Bad-Words\" target=\"_blank\" rel=\"noreferrer\">LDNOOBW/List-of-Dirty-Naughty-Obscene-and-Otherwise-Bad-Words</a>, CC BY 4.0. Revisada y editable; comprueba los falsos positivos antes de usarla en directo.</p>\n  </section>}\n`;
      transformed = transformed.replace(rulesMarker, `${dictionaryPage}${rulesMarker}`);
    }
    return transformed === code ? null : { code: transformed, map: null };
  },
};

export default defineConfig({ plugins: [react(), censorship, piperAssets] });
