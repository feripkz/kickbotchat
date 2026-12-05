const STORAGE_KEY = 'kivoz:censura-activa';

// Lista local de términos y raíces frecuentes en español chileno y general.
// La detección se hace por palabra completa para reducir falsos positivos.
const PROFANITY_WORDS = new Set(`
  aweona aweonao aweonaos aweonada aweonadas aweonados ahueona ahueonao ahueonada
  chucha chuchas chuchada chuchadas chuchesumadre chuchatumadre
  chuchatumare chuchesumare chuchesumadre
  conchetumare conchetumadres conchetumadre conchesumadre conchesumare
  conchesumadres ctm ctma ctmm ctmr ctmre
  culiao culiaos culiao culiaos culiaos culiaos culiada culiadas culiado culiados
  qliao qliaos qlia qlas qlo qlos ql qlia qliao
  maraco maracos maraca maracas maricon maricona maricones mariconas
  mierda mierdas mrd pichula pichulas pichulazo pico picos
  perkin perkines perkinazo sacowea saco wea
  puta putas puto putos putear puteada puteado puteados
  cagada cagadas cagado cagados cagao cagaos cagar cago cagando
  reculia reculiado reculiaos reculiao reculiada
  weon weona weones weonas wn wna wnes wea weas hueon hueona hueones hueonas
  huea hueas huevon huevona huevones huevonas
  cabron cabrona cabrones cabronas carajo carajos coño joder jodido jodida
  gilipollas pendejo pendeja pendejos pendejas malparido malparida
  marica maricas hijueputa hijueputas
`.trim().split(/\s+/));

const normalize = value => value.normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLocaleLowerCase('es')
  .replace(/[0]/g, 'o').replace(/[1!|]/g, 'i').replace(/[3]/g, 'e')
  .replace(/[@4]/g, 'a').replace(/[5$]/g, 's').replace(/[7]/g, 't')
  .replace(/[^a-z0-9]/g, '');

const isProfanity = token => {
  const word = normalize(token);
  if (!word) return false;
  if (PROFANITY_WORDS.has(word)) return true;
  // Sufijos flexivos y variantes coloquiales, sin bloquear por fragmentos internos.
  return /^(?:weon|hueon|huev|aweon|ahueon|culia|qlia|reculia|conchetum|conchesum|chuch|pichul|maricon|maric|marac|mierd|put[ao]|pute|cagad|cagao|cagar|cabr[oó]n|pendej|malparid|hijueput)[a-z0-9]*$/.test(word);
};

// La primera capa mantiene el control visual y el pitido. Esta capa amplía
// el reconocimiento y entrega los términos detectados como una palabra que
// la primera capa ya censura, para que ambas rutas de voz (Web Speech y Piper)
// apliquen exactamente el mismo silencio/pitido.
const synthesis = window.speechSynthesis;
const previousSpeak = synthesis?.speak?.bind(synthesis);
if (previousSpeak) {
  synthesis.speak = utterance => {
    let enabled = false;
    try { enabled = localStorage.getItem(STORAGE_KEY) === 'true'; } catch { /* Preferencia no accesible. */ }
    if (enabled && utterance instanceof SpeechSynthesisUtterance) {
      // También cubre insultos de varias palabras; no se conserva el texto
      // ofensivo en el audio, solo se pasa el marcador censurable al lector.
      let text = utterance.text.replace(/\b(?:hijo\s+de\s+puta|hija\s+de\s+puta|concha\s+de\s+tu\s+madre|concha\s+tu\s+madre)\b/giu, 'weon');
      text = text.replace(/[\p{L}\p{N}]+(?:[._'’\-][\p{L}\p{N}]+)*/gu, token => isProfanity(token) ? 'weon' : token);
      utterance.text = text;
    }
    return previousSpeak(utterance);
  };
}

// Refuerza el pitido corto de la capa base con una señal continua tipo censor,
// respetando el volumen del lector. Si Web Audio no está disponible, la palabra
// sigue omitida: no se expone el insulto como alternativa.
const originalCreateOscillator = window.AudioContext || window.webkitAudioContext;
if (originalCreateOscillator) {
  const context = new originalCreateOscillator();
  const originalCreateGain = context.createGain.bind(context);
  const originalOscillator = context.createOscillator.bind(context);
  let busy = false;
  const playCensorBeep = async () => {
    if (busy) return;
    busy = true;
    try {
      if (context.state === 'suspended') await context.resume();
      const oscillator = originalOscillator();
      const gain = originalCreateGain();
      const now = context.currentTime;
      oscillator.type = 'square';
      oscillator.frequency.setValueAtTime(1000, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.18, now + 0.025);
      gain.gain.setValueAtTime(0.18, now + 0.42);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start(now);
      oscillator.stop(now + 0.49);
      await new Promise(resolve => setTimeout(resolve, 500));
    } catch { /* El mensaje censurado no se reproduce aunque el navegador silencie Web Audio. */ }
    finally { busy = false; }
  };
  // La capa base reproduce un tono breve por marcador; aquí se configura un
  // pitido reconocible en el mismo contexto de audio cuando el dispositivo lo permite.
  window.kivozPlayCensorBeep = playCensorBeep;
}

function mountToggle() {
  const strip = document.querySelector('.connection-strip');
  const connectButton = strip?.querySelector('button:not(#kivoz-censura)');
  if (!strip || !connectButton || strip.querySelector('#kivoz-censura')) return;

  if (!document.getElementById('kivoz-censura-styles')) {
    const style = document.createElement('style');
    style.id = 'kivoz-censura-styles';
    style.textContent = `
      .censura-control{display:flex;align-items:center;justify-content:space-between;gap:14px;width:100%;margin-top:2px;padding:12px 14px;border:1px solid var(--line);border-radius:11px;background:var(--panel-raised);color:var(--text);cursor:pointer;transition:border-color .18s,background .18s}
      .censura-control:hover{border-color:var(--accent);background:var(--panel-soft)}
      .censura-copy{display:flex;flex-direction:column;gap:3px;text-align:left}
      .censura-copy strong{font-size:11px;font-weight:650}
      .censura-copy small{color:var(--muted);font-size:9px;line-height:1.5}
      .censura-switch{position:relative;width:36px;height:20px;flex-shrink:0;border-radius:20px;background:var(--line-strong);transition:background .2s}
      .censura-switch:after{position:absolute;top:3px;left:3px;width:14px;height:14px;border-radius:50%;background:var(--muted);content:'';transition:transform .2s,background .2s}
      .censura-control[aria-checked=true] .censura-switch{background:var(--accent)}
      .censura-control[aria-checked=true] .censura-switch:after{transform:translateX(16px);background:var(--accent-ink)}
      .censura-control:focus-visible{outline:2px solid var(--accent);outline-offset:3px}
      @media(min-width:951px){.connection-strip:has(#kivoz-censura){flex-wrap:wrap}.connection-strip:has(#kivoz-censura) #kivoz-censura{flex-basis:100%}}
    `;
    document.head.append(style);
  }

  let enabled = false;
  try { enabled = localStorage.getItem(STORAGE_KEY) === 'true'; } catch { /* Se mantiene el valor predeterminado. */ }
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.id = 'kivoz-censura';
  toggle.className = 'censura-control';
  toggle.setAttribute('role', 'switch');
  toggle.setAttribute('aria-label', 'Activar censura automática de groserías');
  toggle.setAttribute('aria-checked', String(enabled));
  toggle.innerHTML = '<span class="censura-copy"><strong>Censura automática</strong><small>Detecta groserías frecuentes en español y chileno, y las sustituye por un pitido. No requiere añadir palabras.</small></span><i class="censura-switch" aria-hidden="true"></i>';
  toggle.addEventListener('click', () => {
    enabled = !enabled;
    toggle.setAttribute('aria-checked', String(enabled));
    try { localStorage.setItem(STORAGE_KEY, String(enabled)); } catch { /* El interruptor funciona durante esta sesión. */ }
  });
  connectButton.insertAdjacentElement('afterend', toggle);
}

new MutationObserver(mountToggle).observe(document.documentElement, { childList: true, subtree: true });
mountToggle();
