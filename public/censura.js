const STORAGE_KEY = 'kivoz:censura-activa';

// Diccionario amplio de palabras ofensivas y variantes frecuentes en español/chileno.
const PROFANITY_TERMS = `
puta putas puto putos pendejo pendeja pendejos pendejas cabron cabrona cabrones cabronas
mierda mierdas carajo cojones coño joder ostia gilipollas hostia imbecil idiota idiotas
estupido estupida estupidos estupidas tarado tarada bruto bruta retrasado retrasada
bastardo bastarda desgraciado desgraciada malnacido malnacida hijo puta hijos putas hija puta
hijueputa hijueputas hijoputa hijoputas hp hdp gonorrea gonorreas malparido malparida
weon weona weones weonas hueon hueona hueones hueonas huevon huevona huevones
wn wna wnes aweonao aweona aweonada aweonados aweonadas ahueonao ahueona ahueonada
wea weas huea hueas qliao qliaos qlia culiao culiaos culiado culiados culiada culiadas
reculiao reculiado reculiaos reculiada reculiadas
conchetumare conchetumadre conchesumadre conchesumare chuchatumare chuchatumadre
chuchesumadre chuchesumare chucha chuchas chuchada chuchadas ctm ctmr ctma ctmm
maricon maricona maricones mariconas marica maricas maraco maracos maraca maracas
pichula pichulas pichulazo picha pichas pico picos vagina verga vergas careverga
comemierda comemierdas mamaguevo mamaguevos mamahuevo mamahuevos
chupalo chupala chupame chupamela chupameelapinga chupameelpico
pelotudo pelotuda pelotudos pelotudas boludo boluda concha conchas conchadetumadre
perkin perkines perkinazo zorra zorras zorrón
`.trim().split(/\s+/);

const normalize = value => String(value || '').normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLocaleLowerCase('es')
  .replace(/0/g, 'o').replace(/[1|]/g, 'i').replace(/3/g, 'e')
  .replace(/@/g, 'a').replace(/4/g, 'a').replace(/5/g, 's').replace(/7/g, 't')
  .replace(/[^a-zñ0-9]/g, '');

const WORD_SET = new Set(PROFANITY_TERMS.map(normalize));
const ROOTS = [
  'put', 'pendej', 'cabr', 'mierd', 'gilipoll', 'imbecil', 'estupid', 'idiot',
  'weon', 'hueon', 'huevon', 'aweon', 'ahueon', 'wea', 'huea', 'culia', 'qlia',
  'reculia', 'conchetum', 'conchesum', 'chuch', 'maric', 'marac', 'pichul',
  'verg', 'mamaguev', 'mamahuev', 'comemierd', 'pelotud', 'bolud', 'careverg',
  'bastard', 'malpar', 'gonorre', 'hijueput', 'hijoput'
];

function isProfanity(token) {
  const word = normalize(token);
  if (!word) return false;
  if (WORD_SET.has(word)) return true;
  if (word.length < 4) return false;
  return ROOTS.some(root => word.startsWith(root));
}

function censorIsEnabled() {
  try { return localStorage.getItem(STORAGE_KEY) === 'true'; } catch { return false; }
}

function configuredVolume(fallback = 0.8) {
  try {
    const stored = localStorage.getItem('kivoz:censura-volumen');
    if (stored !== null) {
      const volume = Number(stored);
      if (Number.isFinite(volume)) return Math.max(0, Math.min(1, volume));
    }
  } catch {}
  return Math.max(0, Math.min(1, Number(fallback) || 0));
}

let audioContext;
async function playTvCensorBeep(volume = 0.8) {
  try {
    audioContext ||= new (window.AudioContext || window.webkitAudioContext)();
    const context = audioContext;
    if (context.state === 'suspended') await context.resume();

    const now = context.currentTime;
    const gain = context.createGain();
    const cap = 0.11;
    const level = Math.max(0.012, Math.min(cap, configuredVolume(volume) * cap));

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(level, now + 0.008);
    gain.gain.setValueAtTime(level, now + 0.22);
    gain.gain.linearRampToValueAtTime(0.001, now + 0.25);
    gain.connect(context.destination);

    const oscillator = context.createOscillator();
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(1450, now);
    oscillator.frequency.linearRampToValueAtTime(1150, now + 0.25);
    oscillator.connect(gain);
    oscillator.start(now);
    oscillator.stop(now + 0.25);

    await new Promise(resolve => setTimeout(resolve, 250));
  } catch {}
}

function splitMessage(text) {
  return String(text || '').match(/[\p{L}\p{M}\p{N}_]+|[^\p{L}\p{M}\p{N}_]+/gu) || [];
}

let activeSequence = null;
const spokenParts = new WeakSet();
const originalSpeak = window.speechSynthesis?.speak?.bind(window.speechSynthesis);
const originalCancel = window.speechSynthesis?.cancel?.bind(window.speechSynthesis);

function speakCensored(utterance) {
  const parts = splitMessage(utterance.text);
  if (!parts.some(part => isProfanity(part))) {
    return originalSpeak(utterance);
  }

  const sequence = { canceled: false };
  activeSequence = sequence;

  const speakPart = (index) => {
    if (sequence.canceled || activeSequence !== sequence) return;
    if (index >= parts.length) {
      activeSequence = null;
      utterance.onend?.({ utterance, charIndex: utterance.text.length, charLength: 0 });
      return;
    }

    const partText = parts[index];
    if (isProfanity(partText)) {
      playTvCensorBeep(utterance.volume).finally(() => speakPart(index + 1));
      return;
    }

    if (/^\s+$/.test(partText)) {
      speakPart(index + 1);
      return;
    }

    const part = new SpeechSynthesisUtterance(partText);
    spokenParts.add(part);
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
    if (!censorIsEnabled() || !utterance || spokenParts.has(utterance)) {
      return originalSpeak(utterance);
    }
    if (!(utterance instanceof SpeechSynthesisUtterance)) {
      return originalSpeak(utterance);
    }
    speakCensored(utterance);
  };

  window.speechSynthesis.cancel = () => {
    if (activeSequence) activeSequence.canceled = true;
    activeSequence = null;
    return originalCancel();
  };
}

window.kivozCensuraActiva = censorIsEnabled;
window.kivozDetectarContenido = text => splitMessage(text).some(isProfanity);
window.kivozEmitirPitido = playTvCensorBeep;

function mountToggle() {
  const strip = document.querySelector('.connection-strip');
  const connectButton = strip?.querySelector('button:not(#kivoz-censura)');
  if (!strip || !connectButton || strip.querySelector('#kivoz-censura')) return;

  if (!document.getElementById('kivoz-censura-styles')) {
    const style = document.createElement('style');
    style.id = 'kivoz-censura-styles';
    style.textContent = `
      .censura-control{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:14px;width:100%;margin:2px 0 0;padding:13px 15px;border:1px solid var(--line);border-radius:12px;background:linear-gradient(135deg,var(--panel-raised),var(--panel-soft));color:var(--text);cursor:pointer;box-shadow:0 8px 24px #00000012;transition:.2s ease}
      .censura-control:hover{border-color:var(--accent);transform:translateY(-1px)}
      .censura-copy{display:flex;flex-direction:column;gap:4px;text-align:left}
      .censura-copy strong{font-size:12px;font-weight:700}.censura-copy small{max-width:620px;color:var(--muted);font-size:9.5px;line-height:1.55}
      .censura-switch{position:relative;width:40px;height:22px;flex-shrink:0;border-radius:22px;background:var(--line-strong);transition:.22s}.censura-switch:after{position:absolute;top:3px;left:3px;width:16px;height:16px;border-radius:50%;background:var(--muted);content:'';transition:.22s}
      .censura-control[aria-checked=true]{border-color:color-mix(in srgb,var(--accent) 72%,var(--line));background:linear-gradient(135deg,color-mix(in srgb,var(--accent) 10%,var(--panel-raised)),var(--panel-soft))}.censura-control[aria-checked=true] .censura-switch{background:var(--accent)}.censura-control[aria-checked=true] .censura-switch:after{transform:translateX(18px);background:var(--accent-ink)}
      .censura-control:focus-visible{outline:2px solid var(--accent);outline-offset:3px}
      @media(min-width:951px){.connection-strip:has(#kivoz-censura){flex-wrap:wrap}.connection-strip:has(#kivoz-censura) #kivoz-censura{flex-basis:100%}}
      @media(max-width:680px){.censura-control{padding:12px}.censura-copy strong{font-size:11px}.censura-copy small{font-size:9px}}
    `;
    document.head.append(style);
  }

  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.id = 'kivoz-censura';
  toggle.className = 'censura-control';
  toggle.setAttribute('role', 'switch');
  toggle.setAttribute('aria-label', 'Activar censura automática por palabras');
  toggle.setAttribute('aria-checked', String(censorIsEnabled()));
  toggle.innerHTML = '<span class="censura-copy"><strong>Censura automática</strong><small>Censura solo palabras detectadas con un pitido suave estilo televisión. Lee el usuario y el resto del mensaje con normalidad.</small></span><i class="censura-switch" aria-hidden="true"></i>';
  toggle.addEventListener('click', () => {
    const next = !censorIsEnabled();
    toggle.setAttribute('aria-checked', String(next));
    try { localStorage.setItem(STORAGE_KEY, String(next)); } catch {}
  });
  connectButton.insertAdjacentElement('afterend', toggle);
}

new MutationObserver(mountToggle).observe(document.documentElement, { childList: true, subtree: true });
mountToggle();
