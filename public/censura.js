const STORAGE_KEY = 'kivoz:censura-activa';

// Términos frecuentes de lenguaje ofensivo en español, incluyendo variantes
// chilenas/latinoamericanas y abreviaturas habituales en chat.
const PROFANITY_WORDS = new Set(`
  aweona aweonao aweonaos aweonada aweonadas aweonados ahueona ahueonao ahueonada
  chucha chuchas chuchada chuchadas chuchesumadre chuchatumadre chuchatumare chuchesumare
  conchetumare conchetumadres conchetumadre conchesumadre conchesumare conchesumadres
  ctm ctma ctmm ctmr ctmre ctmql ctmmmm
  culiao culiaos culiada culiadas culiado culiados culia culias culiaos
  qliao qliaos qlia qlas qlo qlos ql qlia qliao qlq
  maraco maracos maraca maracas maricon maricona maricones mariconas marica maricas
  mierda mierdas mrd pichula pichulas pichulazo pico picos
  perkin perkines perkinazo sacowea saco wea
  puta putas puto putos putear puteada puteado puteados putearte putearlo
  cagada cagadas cagado cagados cagao cagaos cagar cago cagando cagaste caguen
  reculia reculiado reculiaos reculiao reculiada reculias
  weon weona weones weonas wn wna wnes wea weas hueon hueona hueones hueonas
  huea hueas huevon huevona huevones huevonas
  cabron cabrona cabrones cabronas carajo carajos coño joder jodido jodida
  gilipollas pendejo pendeja pendejos pendejas malparido malparida malparidos
  hijueputa hijueputas hijuepucha hijuepuchas gonorrea gonorreas careverga
  verga vergas mamaguevo mamaguevos mamahuevo mamahuevos chingada chingado
  chingar chingas chingues chinguen pinche pendeja pendejo pendejos pendejas
  zorra zorras zorron zorrón puta madre mierda mierdaql
  imbecil imbeciles estupido estupida estupidos estupidas idiota idiotas imbécil
  bastardos bastarda bastardo desgraciado desgraciada desgraciados
  racista racistas nazi nazis hitler
`.trim().split(/\s+/));

// Raíces flexivas; solo se comparan contra tokens enteros para evitar que una
// grosería accidentalmente detectada dentro de una palabra normal censure todo.
const PROFANITY_ROOTS = [
  'weon', 'hueon', 'huev', 'aweon', 'ahueon', 'culia', 'qlia', 'reculia',
  'conchetum', 'conchesum', 'chuch', 'pichul', 'maricon', 'marac', 'mierd',
  'put', 'cagad', 'cagao', 'cagar', 'cabr', 'pendej', 'malparid', 'hijueput',
  'gonorre', 'mamaguev', 'mamahuev', 'ching', 'zorr', 'imbecil', 'estupid',
  'bastard', 'desgraciad', 'verga',
];

const normalize = value => value.normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLocaleLowerCase('es')
  .replace(/[0]/g, 'o').replace(/[1!|]/g, 'i').replace(/[3]/g, 'e')
  .replace(/[@4]/g, 'a').replace(/[5$]/g, 's').replace(/[7]/g, 't')
  // Elimina separadores intercalados y repeticiones para detectar c.t.m. / weeeon.
  .replace(/[^a-z0-9]/g, '')
  .replace(/(.)\1{2,}/g, '$1$1');

const tokenIsOffensive = token => {
  const word = normalize(token);
  if (!word) return false;
  if (PROFANITY_WORDS.has(word)) return true;
  if (word.length < 4) return false;
  return PROFANITY_ROOTS.some(root => word.startsWith(root));
};

const THREAT_PATTERNS = [
  /\bte voy a (?:matar|asesinar|apuñalar|disparar|golpear|pegar|violar|secuestrar)\b/,
  /\bvoy a (?:matarte|asesinarte|apuñalarte|dispararte|golpearte|pegarte|violarte|secuestrarte)\b/,
  /\b(?:te voy a|voy a) (?:hacer|dejar) (?:mierda|cagar|sufrir)\b/,
  /\b(?:ojala|ojalá) te (?:mueras|maten|violen|maten)\b/,
  /\b(?:te espero|se donde vives|se donde encontrarte)\b/,
  /\b(?:mata|maten|matar) (?:a )?(?:todos|esa gente|los|las)\b/,
  /\b(?:odio|muerte a) (?:los|las)\b/,
  /\b(?:negro|negra|judio|judia|gay|lesbiana|trans) (?:de mierda|asqueroso|asquerosa|debe morir)\b/,
  /\b(?:te voy a|quiero) (?:violar|abusar de|forzar)\b/,
  /\b(?:mandate|anda a) (?:matar|suicidarte)\b/,
];

function detectOffensiveContent(value) {
  if (typeof value !== 'string' || !value) return false;
  const normalizedText = value.normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('es')
    .replace(/[0]/g, 'o').replace(/[1!|]/g, 'i').replace(/[3]/g, 'e')
    .replace(/[@4]/g, 'a').replace(/[5$]/g, 's').replace(/[7]/g, 't')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/(.)\1{2,}/g, '$1$1')
    .trim();
  if (THREAT_PATTERNS.some(pattern => pattern.test(normalizedText))) return true;

  const tokens = value.match(/[\p{L}\p{N}]+/gu) || [];
  if (tokens.some(tokenIsOffensive)) return true;

  // Insultos compuestos aunque se escriban juntos o con signos separadores.
  const compact = normalize(value);
  return /(?:hijodeputa|hijadeputa|conchadetumadre|conchatumadre|hijodelagranputa|andatealaputa|andatealamierda|vetealamierda|vetealaputa|chupalamonda|chupala)/.test(compact);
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
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const now = context.currentTime;
    oscillator.type = 'square';
    oscillator.frequency.setValueAtTime(1000, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.015, Math.min(0.2, volume * 0.2)), now + 0.025);
    gain.gain.setValueAtTime(Math.max(0.015, Math.min(0.2, volume * 0.2)), now + 0.42);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start(now);
    oscillator.stop(now + 0.49);
    await new Promise(resolve => setTimeout(resolve, 500));
  } catch {
    // El contenido ofensivo permanece bloqueado aunque el navegador silencie audio.
  }
}

// El módulo principal usa estas funciones para cortar la reproducción antes de
// que el texto llegue a Web Speech o a la generación local de audio Piper.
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

  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.id = 'kivoz-censura';
  toggle.className = 'censura-control';
  toggle.setAttribute('role', 'switch');
  toggle.setAttribute('aria-label', 'Activar censura automática de contenido ofensivo');
  toggle.setAttribute('aria-checked', String(censorIsEnabled()));
  toggle.innerHTML = '<span class="censura-copy"><strong>Censura automática</strong><small>Bloquea insultos, lenguaje discriminatorio y amenazas frecuentes antes de generar la voz. La detección es orientativa y no garantiza evitar sanciones.</small></span><i class="censura-switch" aria-hidden="true"></i>';
  toggle.addEventListener('click', () => {
    const enabled = !censorIsEnabled();
    toggle.setAttribute('aria-checked', String(enabled));
    try { localStorage.setItem(STORAGE_KEY, String(enabled)); } catch { /* El interruptor funciona durante esta sesión. */ }
  });
  strip.querySelector('button:not(#kivoz-censura)').insertAdjacentElement('afterend', toggle);
}

new MutationObserver(mountToggle).observe(document.documentElement, { childList: true, subtree: true });
mountToggle();
