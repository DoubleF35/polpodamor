# Polpo d’Amor Osteria — sito web

Sito di una pagina dell’osteria: menù del giorno, presentazione, orari, contatti e mappa.
È un sito statico (HTML + CSS + poco JavaScript, senza librerie né passaggi di build), pensato per GitHub Pages.

## Struttura

```
index.html            la pagina (testi, menù del giorno, contatti)
css/style.css         stile: colori, font, impaginazione
js/main.js            pulsante del PDF caricato dal locale, Foglio Google, menu su smartphone, mappa al clic
worker/               Worker Cloudflare con la pagina per caricare il menù (istruzioni in worker/ISTRUZIONI.md)
menu-modello.csv      modello da importare nel Foglio Google del menù (alternativa)
assets/logo.svg       logo (anche favicon)
assets/favicon-32.png, assets/apple-touch-icon.png   icone
assets/og-image.jpg   anteprima quando il link viene condiviso (WhatsApp, Facebook…)
assets/fonts/         font Jost e Lora ospitati sul sito (licenza SIL OFL)
.nojekyll             dice a GitHub Pages di pubblicare i file così come sono
```

## Come aggiorna il menù il locale

Il **menù del giorno** che si vede sul sito è quello scritto in `index.html` (vedi più sotto).

**In più, il PDF dal telefono.** I ristoratori toccano l’icona «Menù Polpo», scelgono il PDF (o una foto del foglio)
e premono «Pubblica il menù». La pagina è protetta da una password che si inserisce una volta sola.
Sul sito, sopra il menù del giorno, compare il pulsante «Apri il PDF» con data e ora del caricamento.

Installazione sul Worker Cloudflare, icona sul telefono e testo da dare al locale: **[worker/ISTRUZIONI.md](worker/ISTRUZIONI.md)**.
Il pulsante del PDF è spento finché non installi il nuovo Worker: poi in `index.html`, nella riga `window.MENU_API = ''`, metti tra gli apici `https://menu-worker.fedefas-210.workers.dev`.
Se il Worker non risponde, il pulsante semplicemente non compare.

### In alternativa: Foglio Google

Il personale aggiorna il menù da un Foglio Google, anche dall’app Fogli sul telefono, senza toccare il sito.
Il sito legge il foglio a ogni visita: le modifiche compaiono online dopo qualche minuto.

**Preparazione (una volta sola)**

1. Crea un nuovo Foglio Google (es. “Menù Polpo d’Amor”).
2. **File → Importa → Carica** e scegli `menu-modello.csv` di questo repository → “Sostituisci foglio”.
   Ottieni tre colonne: **Categoria | Piatto | Prezzo**, una riga per piatto.
3. **File → Condividi → Pubblica sul web**: scegli il foglio, formato **Valori separati da virgola (.csv)**, poi **Pubblica**. Copia il link.
4. In `index.html` incolla il link nella riga `window.MENU_SHEET = '';` (tra gli apici) e pubblica la modifica.
5. **Condividi** il foglio con le persone del locale come *Editor*.

**Ogni giorno (per il personale)**

- Una riga per piatto: Categoria, Piatto, Prezzo (solo il numero: `12` oppure `12,50`).
- L’ordine delle righe è l’ordine sul sito. Le categorie si creano da sole: basta scriverle (es. “Dolci”).
- Per togliere un piatto cancella la riga; per aggiungerlo scrivi una riga nuova.
- L’asterisco dei prodotti surgelati o abbattuti va nel nome: `Polpo* scottato…`.
- Non cambiare la prima riga (Categoria, Piatto, Prezzo).

Con il foglio collegato, l’elenco dei piatti viene dal foglio e un eventuale PDF caricato compare come aggiunta.

### Il menù del giorno in `index.html`

È il menù che si vede sul sito (se non è collegato un Foglio Google).

In `index.html` cerca il commento `COME AGGIORNARE IL MENÙ`. Ogni piatto è una riga:

```html
<li class="dish"><span class="dish__name">Alici marinate</span><span class="dish__price">€ 11</span></li>
```

- Per aggiungere un piatto copia una riga e cambia nome e prezzo; per toglierlo cancella la riga.
- L’asterisco dei prodotti surgelati o abbattuti si scrive nel nome (`Polpo* scottato…`): diventa rosso da solo.
- Colonna 1: antipasti e primi. Colonna 2: secondi e contorni.

## Aggiornare contatti, orari e dati legali

Indirizzo, email e orari compaiono in più punti: usa “Trova e sostituisci” su `index.html`.

| Dato | Testo da cercare |
| --- | --- |
| Indirizzo | `Saluzzo` (testi, mappa e link “Indicazioni stradali”) |
| Email | `osteriapolpodamor@gmail.com` |
| Orari | `19:00` e `12:30` (sezione contatti, footer, dati strutturati in alto) |
| Partita IVA | `P.IVA` nel footer |

I link a Instagram e Facebook sono già pronti nel footer, commentati: basta inserire gli indirizzi reali e togliere il commento.

## Pubblicare il sito

### Cloudflare Pages (consigliato: stesso account del Worker)

1. Prepara uno zip con `index.html`, `css/`, `js/` e `assets/`.
2. Cloudflare → **Workers & Pages → Create → Pages → Upload assets**.
3. Nome del progetto: `polpodamor` → trascina lo zip → **Deploy**.
4. Il sito è online su `https://polpodamor.pages.dev/`. Per aggiornarlo: nel progetto, **Create deployment** e carica il nuovo zip.

Se Cloudflare assegna un indirizzo diverso (o userete un dominio vostro, es. `www.polpodamor.it`),
aggiornate in `index.html` gli indirizzi `https://polpodamor.pages.dev/` (canonical, anteprima social, dati strutturati)
e nel Worker aggiungete la variabile `SITE_URL` con il nuovo indirizzo.

### GitHub Pages (in alternativa)

Su GitHub: **Settings → Pages → Deploy from a branch** → branch `main`, cartella **/ (root)** → Save.
L’indirizzo sarà `https://doublef35.github.io/polpodamor/`: in quel caso aggiornate gli stessi indirizzi.

## Note

- I font sono ospitati sul sito: nessuna richiesta a Google Fonts.
- La mappa di Google si carica solo quando il visitatore preme “Mostra la mappa”, quindi aprendo la pagina non partono cookie di terze parti.
- Per provarlo in locale: `python3 -m http.server` nella cartella del progetto, poi apri `http://localhost:8000`.
