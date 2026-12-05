const STORAGE_KEY = 'kivoz:censura-activa';

// Diccionario amplio para español, español chileno y variaciones frecuentes.
// Incluye raíces, abreviaturas, obstrucciones visuales y frases compuestas.
const PROFANITY_TERMS = `
puto puta putas putos pendejo pendeja pendejos pendejas cabron cabrona cabrones cabronas
mierda mierdas carajo cojones coño joder ostia gilipollas hostia imbecil imbéciles idiota idiotas
estupido estupida estupidos estupidas tarado tarada bruto bruta retrasado retrasada
bastardo bastarda desgraciado desgraciada hijo puta hijos putas hija putas
hijueputa hijueputas hijoputa hijoputas hp hdp gonorrea gonorreas
malparido malparida malparidos malnacido malnacida desgraciados desvergue

weon weona weones weonas hueon hueona hueones hueonas huevon huevona huevones
wn wna wnes aweonao aweona aweonada aweonados aweonadas
ahueonao ahueona ahueonada ahueonados ahueonadas
wea weas wea
huea hueas qliao qliaos qlia culiao culiaos culiado culiados culiada culiadas
reculiao reculiado reculiaos reculiao reculiada reculiadas
conchetumare conchetumadre conchetumar conchesumadre conchesumare
chuchatumare chuchatumadre chuchesumadre chuchesumare chuchada chuchadas chucha chuchas
ctm ctmr ctma ctmm ctmql

maricon maricons maricona mariconas marica maricas maraco maracos maraca maracas
pichula pichulas pichulazo picha pichas pico picos vagina vagina verga vergas
cara verga careverga comemierda comemierdas mamaverga mamaguevo mamaguevos mamahuevo mamahuevos
chupalo chupala chupame chupamela chupameelapinga chupameelpico
cabestro soplapollas sopla pija pito polla pollas

porongas zorra zorras puta madre andatealaputa vetealaputa vetealamierda
andatealamierda chupamela huevo huevos pelotudo pelotuda pelotudos pelotudas
boludo boluda concha conchas conchadetumadre conchud conchuda
perkin perkines perkinazo
`.trim().split(/\s+/);

const WORD_SET = new Set(PROFANITY_TERMS.map(normalize));

const ROOTS = [
  'put', 'pendej', 'cabr', 'mierd', 'gilipoll', 'imbecil', 'estupid', 'idiot',
  'weon', 'hueon', 'huevon', 'aweon', 'ahueon', 'wea', 'huea', 'culia', 'qlia',
  'reculia', 'conchetum', 'conchesum', 'chuch', 'maric', 'marac', 'pichul',
  'verg', 'mamaguev', 'mamahuev', 'comemierd', 'pelotud', 'bolud', 'careverg',
  'bastard', 'malpar', 'gonorre', 'hijueput', 'hijoput', 'chupa', 'verga'
];

const THREAT_PATTERNS = [
  /\bte voy a (?:matar|asesinar|apuñalar|disparar|golpear|pegar|violar|secuestrar)\b/,
  /\bvoy a (?:matarte|asesinarte|apuñalarte|dispararte|golpearte|pegarte|violarte|secuestrarte)\b/,
  /\b(?:te voy a|voy a) (?:destruir|partir|romper|joder)\b/,
  /\b(?:ojala|ojala) te (?:mueras|maten|violen|asesinen)\b/,
  /\b(?:te voy a|te vamos a) (?:buscar|encontrar|esperar)\b/,
  /\b(?:se donde vives|sé dónde vives|conozco tu direccion|tengo tu direccion)\b/,
  /\b(?:matar|asesinar|apuñalar|disparar|violar) a (?:todos|ellos|ellas|ustedes)\b/,
  /\b(?:odio|muerte|muera|exterminio) a (?:los|las|ese|esa|ese tipo)\b/,
  /\b(?:manda|mandate|anda) a (?:matarte|suicidarte)\b/
];

const DISCRIMINATION_TERMS = new Set([
  'racista','racistas','racismo','nazi','nazis','hitler','holocausto','genocidio',
  'negro','negra','negros','negras','judio','judia','judios','judias','mongolo','mongola',
  'gay','gays','lesbiana','lesbianas','travesti','travestis','trans','homosexual','homosexuales',
  'asqueroso','asquerosa','basura','subhumano','subhumana','inferior','basura humana'
]);

function normalize(value) {
  if (typeof value !== 'string') return '';
  return value.normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('es')
    .replace(/0/g, 'o').replace(/[1|]/g, 'i').replace(/3/g, 'e')
    .replace(/@/g, 'a').replace(/4/g, 'a').replace(/5/g, 's').replace(/7/g, 't')
    .replace(/[^a-z0-9ñ]/g, '');
}

function compactText(value) {
  return normalize(value).replace(/(.)\1{2,}/g, '$1$1');
}

function tokenIsOffensive(token) {
  const word = normalize(token);
  if (!word) return false;
  if (WORD_SET.has(word) || DISCRIMINATION_TERMS.has(word)) return true;
  if (word.length < 4) return false;
  return ROOTS.some(root => word.startsWith(root));
}

function detectOffensiveContent(value) {
  if (typeof value !== 'string' || !value.trim()) return false;
  const normalizedText = value.normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('es')
    .replace(/0/g, 'o').replace(/[1|]/g, 'i').replace(/3/g, 'e')
    .replace(/@/g, 'a').replace(/4/g, 'a').replace(/5/g, 's').replace(/7/g, 't')
    .replace(/[^a-z0-9ñ ]/g, ' ')
    .replace(/\s+/g, ' ').trim();

  if (THREAT_PATTERNS.some(pattern => pattern.test(normalizedText))) return true;

  const tokens = value.match(/[\p{L}\p{N}]+/gu) || [];
  if (tokens.some(tokenIsOffensive)) return true;

  const compact = compactText(value);
  return /(hijodeputa|hijadeputa|hijodelagranputa|conchetumare|conchadetumadre|conchatumadre|andatealaputa|andatealamierda|vetealaputa|vetealamierda|chupamela|chupamelo|mamaguevo|mamahuevo)/.test(compact);
}

function censorIsEnabled() {
  try { return localStorage.getItem(STORAGE_KEY) === 'true'; } catch { return false; }
}

let audioContext;
async function playCensorBeep(volume = 0.8) {
  try {
    audioContext ||= new (window.AudioContext || window.webkitAudioContext)();
    const context = audioContext;
    if (context.state === 'suspended') await context.resume();

    const duration = 1.55;
    const now = context.currentTime;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(Math.max(0.03, Math.min(0.22, volume * 0.25)), now + 0.025);
    gain.gain.setValueAtTime(Math.max(0.03, Math.min(0.22, volume * 0.25)), now + duration - 0.08);
    gain.gain.linearRampToValueAtTime(0.001, now + duration);
    gain.connect(context.destination);

    for (let index = 0; index < 3; index++) {
      const oscillator = context.createOscillator();
      oscillator.type = 'square';
      oscillator.frequency.value = index === 1 ? 920 : 1000;
      oscillator.connect(gain);
      oscillator.start(now + index * 0.52);
      oscillator.stop(now + index * 0.52 + 0.5);
    }
    await new Promise(resolve => setTimeout(resolve, duration * 1000));
  } catch {
    // La sección ofensiva sigue bloqueada aunque el navegador no permita Web Audio.
  }
}

window.kivozCensuraActiva = censorIsEnabled;
window.kivozDetectarContenido = detectOffensiveContent;
window.kivozEmitirPitido = playCensorBeep;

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
      .censura-copy strong{font-size:12px;font-weight:700}
      .censura-copy small{max-width:620px;color:var(--muted);font-size:9.5px;line-height:1.55}
      .censura-switch{position:relative;width:40px;height:22px;flex-shrink:0;border-radius:22px;background:var(--line-strong);transition:.22s}
      .censura-switch:after{position:absolute;top:3px;left:3px;width:16px;height:16px;border-radius:50%;background:var(--muted);content:'';transition:.22s}
      .censura-control[aria-checked=true]{border-color:color-mix(in srgb,var(--accent) 72%,var(--line));background:linear-gradient(135deg,color-mix(in srgb,var(--accent) 10%,var(--panel-raised)),var(--panel-soft))}
      .censura-control[aria-checked=true] .censura-switch{background:var(--accent)}
      .censura-control[aria-checked=true] .censura-switch:after{transform:translateX(18px);background:var(--accent-ink)}
      .censura-control:focus-visible{outline:2px solid var(--accent);outline-offset:3px}
      @media(min-width:951px){.connection-strip:has(#kivoz-censura){flex-wrap:wrap}.connection-strip:has(#kivoz-censura) #kivoz-censura{flex-basis:100%}}
      @media(max-width:680px){.censura-control{padding:12px}.censura-copy strong{font-size:11px}.censura-copy small{font-size:9px}}
    `;
    document.head.append(style);
  }

  const enabled = censorIsEnabled();
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.id = 'kivoz-censura';
  toggle.className = 'censura-control';
  toggle.setAttribute('role', 'switch');
  toggle.setAttribute('aria-label', 'Activar censura automática de contenido ofensivo');
  toggle.setAttribute('aria-checked', String(enabled));
  toggle.innerHTML = '<span class="censura-copy"><strong>Censura automática</strong><small>Detecta groserías, insultos, amenazas y lenguaje discriminatorio en cualquier variante. El mensaje bloqueado conserva un pitido largo de censura.</small></span><i class="censura-switch" aria-hidden="true"></i>';
  toggle.addEventListener('click', () => {
    const next = !censorIsEnabled();
    toggle.setAttribute('aria-checked', String(next));
    try { localStorage.setItem(STORAGE_KEY, String(next)); } catch { /* La selección se conserva durante la sesión. */ }
  });
  connectButton.insertAdjacentElement('afterend', toggle);
}

new MutationObserver(mountToggle).observe(document.documentElement, { childList: true, subtree: true });
mountToggle();
