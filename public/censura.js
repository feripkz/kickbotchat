const STORAGE_KEY = 'kivoz:censura-activa';
const WORDS = new Set([
  'weon', 'weones', 'hueon', 'hueones', 'wn', 'wea', 'weas', 'huea', 'hueas',
  'aweonao', 'aweonada', 'aweona', 'ahueonao', 'ahueonada',
  'conchetumare', 'conchetumadre', 'conchesumadre', 'conchesumare', 'ctm', 'ctmr',
  'chucha', 'chuchada', 'chuchesumadre', 'chuchatumadre',
  'culiao', 'culiada', 'culiado', 'culiaos', 'qliao', 'qlao', 'qla', 'qlo', 'cl',
  'maricon', 'maricona', 'maracos', 'maraca', 'maracas',
  'pico', 'pichula', 'pichulazo', 'concha', 'conchesumadre',
  'puta', 'puto', 'putas', 'putos', 'mierda', 'mierdas',
  'cagar', 'cagada', 'cagado', 'cagada', 'cagao', 'reculiao', 'reculiado',
  'perkin', 'perkinazo', 'saco', 'wea'
]);
const normalize = word => word.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es')
  .replace(/[0]/g, 'o').replace(/[1!|]/g, 'i').replace(/[3]/g, 'e').replace(/[@4]/g, 'a')
  .replace(/[5$]/g, 's').replace(/[7]/g, 't');
const isProfanity = token => {
  const word = normalize(token).replace(/[^a-z0-9]/g, '');
  if (WORDS.has(word)) return true;
  return /^(?:weon|hueon|aweon|ahueon|conchetum|conchesum|chuch|culia|qlia|reculia|mierd|put[ao]|cagad|cagao|maric|marac|pichul)/.test(word);
};

let enabled = false;
try { enabled = localStorage.getItem(STORAGE_KEY) === 'true'; } catch { /* Storage puede estar deshabilitado. */ }
let audioContext;
let activeSequence = null;
const originalSpeak = window.speechSynthesis?.speak?.bind(window.speechSynthesis);
const originalCancel = window.speechSynthesis?.cancel?.bind(window.speechSynthesis);
const internalUtterances = new WeakSet();

function playBeep(volume) {
  try {
    audioContext ||= new (window.AudioContext || window.webkitAudioContext)();
    const context = audioContext;
    const start = () => {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.value = 880;
      gain.gain.setValueAtTime(Math.max(0.01, Math.min(1, volume)), context.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.18);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start();
      oscillator.stop(context.currentTime + 0.18);
    };
    if (context.state === 'suspended') context.resume().then(start).catch(() => {});
    else start();
  } catch { /* Si el navegador no permite Web Audio, se conserva la lectura. */ }
  return new Promise(resolve => setTimeout(resolve, 190));
}

function speakCensored(utterance) {
  const parts = utterance.text.match(/[\p{L}\p{N}_]+|[^\p{L}\p{N}_]+/gu) || [utterance.text];
  if (!parts.some(isProfanity)) return originalSpeak(utterance);

  const sequence = { canceled: false, utterance };
  activeSequence = sequence;
  const speakPart = async index => {
    if (sequence.canceled || activeSequence !== sequence) return;
    if (index >= parts.length) {
      activeSequence = null;
      utterance.onend?.(new SpeechSynthesisEvent('end', { utterance, charIndex: utterance.text.length, charLength: 0, elapsedTime: 0, name: '' }));
      return;
    }
    if (isProfanity(parts[index])) {
      await playBeep(utterance.volume);
      speakPart(index + 1);
      return;
    }
    const part = new SpeechSynthesisUtterance(parts[index]);
    internalUtterances.add(part);
    part.voice = utterance.voice;
    part.lang = utterance.lang;
    part.rate = utterance.rate;
    part.pitch = utterance.pitch;
    part.volume = utterance.volume;
    part.onend = () => speakPart(index + 1);
    part.onerror = event => {
      if (sequence.canceled || activeSequence !== sequence) return;
      activeSequence = null;
      utterance.onerror?.({ ...event, utterance });
    };
    originalSpeak(part);
  };
  speakPart(0);
}

if (originalSpeak && originalCancel) {
  window.speechSynthesis.speak = utterance => {
    if (!enabled || internalUtterances.has(utterance) || !(utterance instanceof SpeechSynthesisUtterance)) {
      return originalSpeak(utterance);
    }
    speakCensored(utterance);
  };
  window.speechSynthesis.cancel = () => {
    if (activeSequence) {
      activeSequence.canceled = true;
      activeSequence = null;
    }
    return originalCancel();
  };
}

function mountToggle() {
  const strip = document.querySelector('.connection-strip');
  const connectButton = strip?.querySelector('button');
  if (!strip || !connectButton || strip.querySelector('#kivoz-censura')) return;

  const style = document.createElement('style');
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
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.id = 'kivoz-censura';
  toggle.className = 'censura-control';
  toggle.setAttribute('role', 'switch');
  toggle.setAttribute('aria-label', 'Censura automática de groserías');
  toggle.setAttribute('aria-checked', String(enabled));
  toggle.innerHTML = `<span class="censura-copy"><strong>Censura</strong><small>Reemplaza groserías al leer con un pitido. Se guarda en este dispositivo.</small></span><i class="censura-switch" aria-hidden="true"></i>`;
  toggle.addEventListener('click', () => {
    enabled = !enabled;
    toggle.setAttribute('aria-checked', String(enabled));
    try { localStorage.setItem(STORAGE_KEY, String(enabled)); } catch { /* La selección sigue activa durante esta sesión. */ }
  });
  connectButton.insertAdjacentElement('afterend', toggle);
}

new MutationObserver(mountToggle).observe(document.documentElement, { childList: true, subtree: true });
mountToggle();
