/**
 * Polpo d'Amor Osteria — Worker Cloudflare del menù del giorno
 *
 *   /carica       pagina per caricare il menù (PDF o foto), protetta da password
 *   /menu         il menù caricato (lo apre il sito)
 *   /menu/info    { exists, type, updatedAt, size } (lo legge il sito)
 *
 * Configurazione (vedi ISTRUZIONI.md):
 *   - un KV namespace collegato al Worker con il nome  MENU
 *   - un secret                                        UPLOAD_PASSWORD  (la password per caricare)
 *
 * La password si inserisce una volta: il telefono la ricorda per un anno (cookie).
 * Maiuscole, minuscole e spazi non contano.
 */

// Indirizzo del sito (logo, icone, link «Guarda il sito»). Per cambiarlo senza toccare il codice
// aggiungi al Worker la variabile SITE_URL (es. https://www.polpodamor.it/).
const SITO_PREDEFINITO = 'https://polpodamor.pages.dev/';
const MAX_MB = 20;
const COOKIE = 'polpo_menu';
const UN_ANNO = 60 * 60 * 24 * 365;
const TIPI = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS' };

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';
    const method = request.method;
    const sito = indirizzoSito(env);

    if (method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    if (path === '/menu/info' && method === 'GET') return info(env);
    if (path === '/menu' && (method === 'GET' || method === 'HEAD')) return file(env, method);

    if (path === '/carica' || path.startsWith('/carica/')) {
      if (!env.MENU || !env.UPLOAD_PASSWORD) {
        return pagina(messaggio('Il caricamento non è ancora configurato', 'Manca il collegamento KV «MENU» oppure la password «UPLOAD_PASSWORD». Vedi ISTRUZIONI.md.'), 500, sito);
      }
      const esito = url.searchParams.get('esito');

      if (path === '/carica/entra' && method === 'POST') return entra(request, env);
      if (path === '/carica/esci') return vai('/carica', cookie('', 0));

      if (path === '/carica') {
        const dentro = await autorizzato(request, env);
        if (method === 'POST') return dentro ? salva(request, env) : vai('/carica?esito=accesso');
        if (method === 'GET') return pagina(dentro ? await paginaCarica(env, esito, sito) : paginaPassword(esito), 200, sito);
      }
      return vai('/carica');
    }

    if (path === '/') return Response.redirect(sito, 302);
    return new Response('Pagina non trovata', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  },
};

/* ── API per il sito ───────────────────────────────── */

async function leggiInfo(env) {
  if (!env.MENU) return { exists: false };
  const raw = await env.MENU.get('menu-info');
  if (!raw) return { exists: false };
  try { return JSON.parse(raw); } catch (e) { return { exists: false }; }
}

async function info(env) {
  return new Response(JSON.stringify(await leggiInfo(env)), {
    headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-cache' },
  });
}

async function file(env, method) {
  const trovato = env.MENU ? await env.MENU.getWithMetadata('menu-file', { type: 'arrayBuffer' }) : null;
  if (!trovato || !trovato.value) {
    return new Response('Nessun menù caricato', { status: 404, headers: { ...CORS, 'Content-Type': 'text/plain; charset=utf-8' } });
  }
  const tipo = (trovato.metadata && trovato.metadata.contentType) || 'application/pdf';
  return new Response(method === 'HEAD' ? null : trovato.value, {
    headers: {
      ...CORS,
      'Content-Type': tipo,
      'Content-Disposition': `inline; filename="menu-polpo-damor.${TIPI[tipo] || 'pdf'}"`,
      'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

/* ── Password ──────────────────────────────────────── */

const normalizza = (s) => String(s || '').trim().toLowerCase();

/* Il cookie non contiene la password ma una sua firma: cambiando la password, i vecchi accessi scadono */
async function firma(env) {
  const chiave = await crypto.subtle.importKey('raw', new TextEncoder().encode(normalizza(env.UPLOAD_PASSWORD)), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', chiave, new TextEncoder().encode('polpodamor-menu-v1'));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function autorizzato(request, env) {
  const cookies = request.headers.get('Cookie') || '';
  const trovato = cookies.split(';').map((c) => c.trim()).find((c) => c.startsWith(COOKIE + '='));
  if (!trovato) return false;
  return uguali(trovato.slice(COOKIE.length + 1), await firma(env));
}

async function entra(request, env) {
  let password = '';
  try { password = (await request.formData()).get('password'); } catch (e) { password = ''; }
  if (typeof password !== 'string' || !uguali(normalizza(password), normalizza(env.UPLOAD_PASSWORD))) {
    await new Promise((r) => setTimeout(r, 1000)); // rallenta chi prova a indovinare
    return vai('/carica?esito=password');
  }
  return vai('/carica', cookie(await firma(env), UN_ANNO));
}

function cookie(valore, maxAge) {
  return `${COOKIE}=${valore}; Path=/carica; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Lax`;
}

function vai(location, setCookie) {
  const headers = { Location: location, 'Cache-Control': 'no-store' };
  if (setCookie) headers['Set-Cookie'] = setCookie;
  return new Response(null, { status: 303, headers });
}

/* Confronto a tempo costante */
function uguali(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/* ── Caricamento ───────────────────────────────────── */

async function salva(request, env) {
  let form;
  try { form = await request.formData(); } catch (e) { return vai('/carica?esito=errore'); }
  const scelto = form.get('menu');
  if (!scelto || typeof scelto === 'string' || !scelto.size) return vai('/carica?esito=vuoto');
  if (scelto.size > MAX_MB * 1024 * 1024) return vai('/carica?esito=grande');

  const bytes = new Uint8Array(await scelto.arrayBuffer());
  const tipo = riconosci(bytes);
  if (!tipo) return vai('/carica?esito=formato');

  const adesso = new Date().toISOString();
  try {
    await env.MENU.put('menu-file', bytes, { metadata: { contentType: tipo, updatedAt: adesso } });
    await env.MENU.put('menu-info', JSON.stringify({
      exists: true,
      type: tipo === 'application/pdf' ? 'pdf' : 'image',
      contentType: tipo,
      size: bytes.length,
      updatedAt: adesso,
    }));
  } catch (e) {
    return vai('/carica?esito=errore');
  }
  return vai('/carica?esito=ok');
}

/* Riconosce il tipo dal contenuto del file, non dal nome */
function riconosci(b) {
  const inizio = String.fromCharCode(...b.subarray(0, 1024));
  if (inizio.includes('%PDF-')) return 'application/pdf';
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
  if (inizio.startsWith('RIFF') && inizio.slice(8, 12) === 'WEBP') return 'image/webp';
  return null;
}

/* ── Pagine ────────────────────────────────────────── */

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function quando(iso) {
  const d = new Date(iso);
  if (isNaN(d)) return '';
  const tz = { timeZone: 'Europe/Rome' };
  const giorno = (x) => x.toLocaleDateString('it-IT', { ...tz, year: 'numeric', month: '2-digit', day: '2-digit' });
  const ora = d.toLocaleTimeString('it-IT', { ...tz, hour: '2-digit', minute: '2-digit' });
  if (giorno(d) === giorno(new Date())) return `oggi alle ${ora}`;
  return `${d.toLocaleDateString('it-IT', { ...tz, weekday: 'long', day: 'numeric', month: 'long' })} alle ${ora}`;
}

const ESITI = {
  ok: ['ok', 'Fatto! Il menù è online.', 'Sul sito si vede entro un minuto.'],
  vuoto: ['errore', 'Non hai scelto nessun file.', 'Tocca «Scegli il menù», scegli il file e poi tocca «Pubblica il menù».'],
  grande: ['errore', 'Il file è troppo grande.', `Il massimo è ${MAX_MB} MB. Prova con un PDF più leggero o con una foto.`],
  formato: ['errore', 'Questo file non va bene.', 'Carica un PDF oppure una foto (JPG o PNG).'],
  errore: ['errore', 'Qualcosa è andato storto.', 'Riprova tra un momento.'],
};

function avviso(tipo, titolo, testo, extra = '') {
  return `<div class="box esito ${tipo}" role="status"><strong>${titolo}</strong><p>${testo}</p>${extra}</div>`;
}

const ICONA_FILE = '<svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M10 9H8"/><path d="M16 13H8"/><path d="M16 17H8"/></svg>';

const STILE = `
*{box-sizing:border-box}
body{margin:0;background:#F6E8D6;color:#1A1D1E;font:20px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;-webkit-text-size-adjust:100%}
main{max-width:560px;margin:0 auto;padding:28px 20px 48px}
.logo{display:block;width:96px;height:96px;margin:0 auto 12px}
h1{margin:0 0 20px;text-align:center;font-size:30px;line-height:1.2;color:#0E5A63}
p{margin:0}
.box{background:#fff;border-radius:14px;padding:22px;margin-bottom:20px;box-shadow:0 8px 24px rgba(14,51,54,.08)}
.esito{border:3px solid}
.esito strong{display:block;font-size:26px;line-height:1.25;margin-bottom:6px}
.esito.ok{border-color:#1E7B45;background:#E9F7EF}
.esito.ok strong{color:#1E7B45}
.esito.errore{border-color:#B51D36;background:#FBEAEC}
.esito.errore strong{color:#B51D36}
.esito a{display:inline-block;margin-top:14px;color:#0E5A63;font-weight:700}
.stato{font-size:18px;color:#3F4546}
.stato a{color:#0E5A63;font-weight:700}
.passo{display:flex;align-items:center;gap:14px;font-size:24px;font-weight:700;margin:6px 0 14px}
.num{flex:none;display:grid;place-items:center;width:44px;height:44px;border-radius:50%;background:#0E5A63;color:#fff;font-size:22px}
.scegli{display:block;cursor:pointer;margin-bottom:28px}
.scegli input{position:absolute;width:1px;height:1px;opacity:0;overflow:hidden}
.scegli__btn{display:flex;align-items:center;justify-content:center;gap:12px;min-height:76px;padding:16px;border:3px solid #0E5A63;border-radius:14px;background:#fff;color:#0E5A63;font-size:26px;font-weight:700}
.scegli:focus-within .scegli__btn{outline:4px solid #3BB3C2;outline-offset:3px}
.scegli__nome{display:block;margin-top:10px;text-align:center;font-size:18px;color:#5E6364;word-break:break-word}
.scegli__nome.ok{color:#1E7B45;font-weight:700}
.scegli__nome.errore{color:#B51D36;font-weight:700}
.campo{display:block;font-size:22px;font-weight:700;margin-bottom:10px}
.password{display:flex;gap:10px;margin-bottom:20px}
.password input{flex:1;min-width:0;min-height:68px;padding:12px 16px;border:3px solid #0E5A63;border-radius:14px;font:inherit;font-size:24px}
.password input:focus{outline:4px solid #3BB3C2;outline-offset:2px}
.mostra{flex:none;min-width:96px;border:3px solid #0E5A63;border-radius:14px;background:#fff;color:#0E5A63;font:inherit;font-size:18px;font-weight:700;cursor:pointer}
.pubblica{display:block;width:100%;min-height:80px;border:0;border-radius:14px;background:#D1203D;color:#fff;font:inherit;font-size:28px;font-weight:800;cursor:pointer}
.pubblica:disabled{background:#8A8F90}
.pubblica:focus-visible,.mostra:focus-visible{outline:4px solid #0E5A63;outline-offset:3px}
.aiuto{margin-top:26px;font-size:17px;color:#5E6364;text-align:center}
.aiuto a{color:#5E6364}
`;

function indirizzoSito(env) {
  const s = String(env.SITE_URL || SITO_PREDEFINITO).trim();
  return s.endsWith('/') ? s : s + '/';
}

function pagina(contenuto, status, sito) {
  const html = `<!DOCTYPE html>
<html lang="it">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<meta name="apple-mobile-web-app-title" content="Menù Polpo">
<title>Menù Polpo</title>
<link rel="icon" href="${sito}assets/favicon-32.png">
<link rel="apple-touch-icon" href="${sito}assets/apple-touch-icon.png">
<style>${STILE}</style>
</head>
<body>
<main>
<img class="logo" src="${sito}assets/logo.svg" alt="Polpo d’Amor Osteria" width="96" height="96">
${contenuto}
</main>
</body>
</html>`;
  return new Response(html, {
    status,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
      'X-Robots-Tag': 'noindex, nofollow',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': `default-src 'none'; img-src ${new URL(sito).origin}; style-src 'unsafe-inline'; script-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'`,
    },
  });
}

function messaggio(titolo, testo) {
  return `<h1>${esc(titolo)}</h1><div class="box"><p>${esc(testo)}</p></div>`;
}

function paginaPassword(esito) {
  const errore = esito === 'password'
    ? avviso('errore', 'Password sbagliata.', 'Controlla e riprova.')
    : esito === 'accesso'
      ? avviso('errore', 'Serve la password.', 'Inseriscila qui sotto, poi carica di nuovo il menù.')
      : '';
  return `
<h1>Carica il menù del giorno</h1>
${errore}
<form class="box" method="post" action="/carica/entra">
  <label class="campo" for="password">Password</label>
  <div class="password">
    <input id="password" name="password" type="password" autocomplete="current-password" autocapitalize="none" autocorrect="off" spellcheck="false" required>
    <button class="mostra" id="mostra" type="button" hidden>Mostra</button>
  </div>
  <button class="pubblica" type="submit">Entra</button>
</form>
<p class="aiuto">La password si inserisce solo la prima volta: poi il telefono la ricorda.</p>
<script>
(function () {
  var campo = document.getElementById('password');
  var mostra = document.getElementById('mostra');
  mostra.hidden = false;
  mostra.addEventListener('click', function () {
    var nascosta = campo.type === 'password';
    campo.type = nascosta ? 'text' : 'password';
    mostra.textContent = nascosta ? 'Nascondi' : 'Mostra';
    campo.focus();
  });
})();
</script>`;
}

async function paginaCarica(env, esito, sito) {
  const attuale = await leggiInfo(env);
  const e = ESITI[esito];
  const messaggioEsito = e ? avviso(e[0], e[1], e[2], esito === 'ok' ? `<a href="${sito}#menu">Guarda il sito</a>` : '') : '';
  const stato = attuale.exists
    ? `Sul sito adesso c’è il menù caricato <strong>${esc(quando(attuale.updatedAt))}</strong>. <a href="/menu" target="_blank">Guardalo</a>`
    : 'Sul sito non c’è ancora nessun menù caricato.';

  return `
<h1>Carica il menù del giorno</h1>
${messaggioEsito}
<div class="box stato"><p>${stato}</p></div>
<form class="box" id="modulo" method="post" action="/carica" enctype="multipart/form-data">
  <p class="passo"><span class="num">1</span><span>Scegli il menù</span></p>
  <label class="scegli">
    <input type="file" name="menu" id="file" accept="application/pdf,image/jpeg,image/png,image/webp">
    <span class="scegli__btn">${ICONA_FILE} Scegli il menù</span>
    <span class="scegli__nome" id="nome">Il PDF del menù oppure una foto del foglio</span>
  </label>
  <p class="passo"><span class="num">2</span><span>Mettilo sul sito</span></p>
  <button class="pubblica" id="invia" type="submit">Pubblica il menù</button>
</form>
<p class="aiuto">Il nuovo menù sostituisce quello di prima.<br><a href="/carica/esci">Esci da questo telefono</a></p>
<script>
(function () {
  var file = document.getElementById('file');
  var nome = document.getElementById('nome');
  var invia = document.getElementById('invia');
  file.addEventListener('change', function () {
    if (file.files && file.files[0]) {
      nome.textContent = '\\u2713 ' + file.files[0].name;
      nome.className = 'scegli__nome ok';
    }
  });
  document.getElementById('modulo').addEventListener('submit', function (e) {
    if (!file.files || !file.files[0]) {
      e.preventDefault();
      nome.textContent = 'Prima tocca \\u00ABScegli il menù\\u00BB';
      nome.className = 'scegli__nome errore';
      return;
    }
    invia.disabled = true;
    invia.textContent = 'Sto caricando\\u2026';
  });
})();
</script>`;
}
