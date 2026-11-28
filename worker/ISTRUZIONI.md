# Caricare il menù del giorno (PDF o foto)

I ristoratori toccano un’icona sul telefono, scelgono il PDF del menù (o fanno una foto al foglio)
e premono un pulsante rosso. Sul sito, sopra il menù del giorno, compare il pulsante «Apri il PDF» con data e ora.
Il menù del giorno scritto nella pagina resta sempre visibile.

Tutto passa dal Worker Cloudflare `menu-worker` (`worker.js` in questa cartella):

| Indirizzo | A cosa serve |
| --- | --- |
| `https://menu-worker.fedefas-210.workers.dev/carica` | la pagina per caricare il menù (con password) |
| `https://menu-worker.fedefas-210.workers.dev/menu` | il menù caricato, che il sito apre |
| `https://menu-worker.fedefas-210.workers.dev/menu/info` | data e tipo del menù, che il sito legge |

La password si inserisce **una sola volta per telefono**: poi il telefono la ricorda per un anno.
Maiuscole, minuscole e spazi non contano.

> **Il repository è pubblico: la password non va mai scritta nel codice o in questi file.**
> Si imposta solo su Cloudflare, come «Secret» (punto 3 qui sotto).

---

## 1. Installazione (una volta sola, dal sito di Cloudflare)

1. **Spazio per il menù.** Cloudflare → *Storage & Databases* → *KV* → *Create* → nome `polpodamor-menu`.
2. **Collegalo al Worker.** *Workers & Pages* → `menu-worker` → *Settings* → *Bindings* → *Add* → *KV namespace*.
   Variable name: `MENU` · KV namespace: `polpodamor-menu` → *Save*.
3. **Password.** Sempre in *Settings* → *Variables and Secrets* → *Add*.
   Type: **Secret** · Name: `UPLOAD_PASSWORD` · Value: la password scelta per il locale → *Save*.
4. **Nuovo codice del Worker.** *Edit code* → cancella tutto → incolla il contenuto di `worker.js` → *Deploy*.
5. **Prova.** Apri `https://menu-worker.fedefas-210.workers.dev/carica`, inserisci la password, carica un PDF qualsiasi,
   poi apri il sito: sopra il menù deve comparire «Il menù di oggi è disponibile anche in PDF».

Se il Worker di prima aveva già un PDF salvato altrove, va ricaricato una volta dalla nuova pagina.

> Da terminale, in alternativa: `npx wrangler kv namespace create MENU`, copia l’id in `wrangler.toml`,
> poi `npx wrangler secret put UPLOAD_PASSWORD` e `npx wrangler deploy` da questa cartella.

## 2. L’icona sul telefono dei ristoratori (una volta sola)

Conviene farlo direttamente sul loro telefono: ci vuole un minuto.

1. Apri `https://menu-worker.fedefas-210.workers.dev/carica` e inserisci la password: da ora il telefono la ricorda.
2. Metti l’icona sulla schermata Home:
   - **iPhone (Safari):** tocca *Condividi* (il quadrato con la freccia) → *Aggiungi alla schermata Home* → lascia il nome «Menù Polpo» → *Aggiungi*.
   - **Android (Chrome):** menu ⋮ in alto a destra → *Aggiungi a schermata Home* → *Aggiungi*.
   - **Computer:** salva la pagina nei preferiti (la stellina nella barra degli indirizzi).

Sul telefono compare l’icona con il polpo: è l’unica cosa che devono ricordare.

## 3. Ogni giorno: il testo da dare ai ristoratori

Da stampare e lasciare vicino alla cassa, o da mandare su WhatsApp:

> **Per mettere il menù sul sito**
>
> 1. Tocca l’icona **Menù Polpo** sul telefono.
> 2. Tocca **Scegli il menù** e scegli il PDF del menù (oppure fai una foto al foglio).
> 3. Tocca il pulsante rosso **Pubblica il menù**.
>
> Quando compare la scritta verde **«Fatto! Il menù è online»**, il menù è sul sito.
> Se il telefono chiede la password, scrivila e tocca **Entra**.

## Domande frequenti

- **Hanno caricato il file sbagliato?** Basta caricare quello giusto: il nuovo sostituisce il vecchio.
- **Va bene una foto?** Sì (JPG o PNG, anche scattata al momento dal telefono). Sul sito si apre dal pulsante «Apri la foto».
- **Un giorno non lo caricano?** Resta l’ultimo file caricato, con la sua data («Aggiornato venerdì 27 novembre»). Il menù scritto nella pagina non cambia.
- **Telefono nuovo?** Basta aprire di nuovo la pagina, inserire la password una volta e rimettere l’icona.
- **Quanto pesa al massimo?** 20 MB, più che sufficienti per un PDF o una foto del telefono.
- **E se qualcuno scopre la password?** Cambiala su Cloudflare (*Settings* → *Variables and Secrets* → `UPLOAD_PASSWORD`):
  tutti i telefoni dovranno inserire quella nuova. Dopo una password sbagliata la pagina aspetta un secondo, per rallentare chi prova a indovinare.
- **Costa qualcosa?** No: un caricamento al giorno e le visite di un’osteria stanno ampiamente nel piano gratuito di Cloudflare (Workers e KV).
