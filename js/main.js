/* Polpo d'Amor Osteria — piccoli comportamenti della pagina (nessuna dipendenza) */
(function () {
  'use strict';

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  /* Scrive il nome del piatto evidenziando gli asterischi in rosso */
  function writeDishName(node, text) {
    node.textContent = '';
    text.split('*').forEach(function (part, i) {
      if (i > 0) node.appendChild(el('span', 'ast', '*'));
      if (part) node.appendChild(document.createTextNode(part));
    });
  }

  /* ── Menu di navigazione su smartphone ── */
  var burger = document.querySelector('.burger');
  var nav = document.getElementById('nav');

  function setMenu(open) {
    burger.setAttribute('aria-expanded', String(open));
    nav.classList.toggle('is-open', open);
  }

  if (burger && nav) {
    burger.addEventListener('click', function () {
      setMenu(burger.getAttribute('aria-expanded') !== 'true');
    });
    nav.addEventListener('click', function (e) {
      if (e.target.closest('a')) setMenu(false);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && burger.getAttribute('aria-expanded') === 'true') {
        setMenu(false);
        burger.focus();
      }
    });
    window.matchMedia('(min-width: 961px)').addEventListener('change', function (mq) {
      if (mq.matches) setMenu(false);
    });
  }

  /* ── Asterischi del menù scritto nella pagina ── */
  document.querySelectorAll('.dish__name').forEach(function (node) {
    if (node.textContent.indexOf('*') !== -1) writeDishName(node, node.textContent);
  });

  /* ── Menù da Foglio Google (facoltativo) ──
     Il foglio ha tre colonne: Categoria | Piatto | Prezzo, una riga per piatto.
     Se il link non è impostato o il foglio non risponde, resta il menù scritto in index.html. */
  function parseCSV(text) {
    var rows = [], row = [], field = '', quoted = false;
    for (var i = 0; i < text.length; i++) {
      var c = text[i];
      if (quoted) {
        if (c === '"') {
          if (text[i + 1] === '"') { field += '"'; i++; } else { quoted = false; }
        } else {
          field += c;
        }
      } else if (c === '"') {
        quoted = true;
      } else if (c === ',') {
        row.push(field); field = '';
      } else if (c === '\n' || c === '\r') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        row.push(field); rows.push(row); row = []; field = '';
      } else {
        field += c;
      }
    }
    if (field !== '' || row.length) { row.push(field); rows.push(row); }
    return rows;
  }

  function formatPrice(raw) {
    var value = raw.replace(/[€\s]/g, '').replace(',', '.');
    if (value === '') return '';
    var n = Number(value);
    if (isNaN(n)) return raw; // es. "s.q." o "a peso": si mostra com'è scritto
    return '€ ' + (n % 1 === 0 ? String(n) : n.toFixed(2).replace('.', ','));
  }

  function readMenu(csv) {
    var categories = [], byKey = {};
    parseCSV(csv).forEach(function (cells, index) {
      var category = (cells[0] || '').trim();
      var dish = (cells[1] || '').trim();
      var price = (cells[2] || '').trim();
      if (!category || !dish) return;
      if (index === 0 && /^categoria$/i.test(category)) return; // riga di intestazione
      var key = category.toLowerCase();
      if (!byKey[key]) {
        byKey[key] = { title: category, dishes: [] };
        categories.push(byKey[key]);
      }
      byKey[key].dishes.push({ name: dish, price: formatPrice(price) });
    });
    return categories;
  }

  function renderMenu(categories, columns) {
    // Divide le categorie in due colonne con un numero di righe il più possibile uguale
    var total = 0, split = 1, best = Infinity, sum = 0;
    categories.forEach(function (c) { total += c.dishes.length + 1; });
    categories.forEach(function (c, i) {
      sum += c.dishes.length + 1;
      var diff = Math.abs(total - 2 * sum);
      if (diff < best) { best = diff; split = i + 1; }
    });

    [categories.slice(0, split), categories.slice(split)].forEach(function (group, col) {
      var column = columns[col];
      column.textContent = '';
      group.forEach(function (category, k) {
        var id = 'categoria-' + col + '-' + k;
        var section = el('section', 'menu-cat');
        section.setAttribute('aria-labelledby', id);
        var title = el('h3', 'menu-cat__title', category.title);
        title.id = id;
        var list = el('ul', 'dishes');
        category.dishes.forEach(function (d) {
          var extra = /^(pane e )?coperto$/i.test(d.name);
          var item = el('li', extra ? 'dish dish--extra' : 'dish');
          var name = el('span', 'dish__name');
          writeDishName(name, d.name);
          item.appendChild(name);
          if (d.price) item.appendChild(el('span', 'dish__price', d.price));
          list.appendChild(item);
        });
        section.appendChild(title);
        section.appendChild(list);
        column.appendChild(section);
      });
    });
  }

  var sheetUrl = (window.MENU_SHEET || '').trim();
  var menuColumns = document.querySelectorAll('.menu-card__cols .menu-col');
  if (sheetUrl && menuColumns.length === 2 && window.fetch) {
    fetch(sheetUrl, { cache: 'no-store' })
      .then(function (res) {
        if (!res.ok) throw new Error('Foglio non disponibile: ' + res.status);
        return res.text();
      })
      .then(function (csv) {
        var categories = readMenu(csv);
        if (categories.length) renderMenu(categories, menuColumns);
      })
      .catch(function () { /* resta il menù scritto nella pagina */ });
  }

  /* ── Mappa di Google caricata solo al clic ── */
  var map = document.getElementById('mappa');
  var mapButton = document.getElementById('mappa-carica');
  if (map && mapButton) {
    mapButton.addEventListener('click', function () {
      var query = map.getAttribute('data-query');
      var iframe = document.createElement('iframe');
      iframe.src = 'https://maps.google.com/maps?q=' + encodeURIComponent(query) + '&z=16&output=embed';
      iframe.title = 'Mappa: ' + query;
      iframe.referrerPolicy = 'no-referrer-when-downgrade';
      iframe.allowFullscreen = true;
      map.appendChild(iframe);
      map.classList.add('is-loaded');
      iframe.focus();
    });
  }

  /* ── Menù caricato dal locale sul Worker Cloudflare (PDF o foto) ──
     Senza Foglio Google diventa il menù del giorno principale e nasconde il menù
     scritto nella pagina, così non si vedono mai due menù diversi. */
  var api = (window.MENU_API || '').replace(/\/+$/, '');
  var pdfBox = document.getElementById('menu-pdf');
  if (api && pdfBox && window.fetch) {
    fetch(api + '/menu/info', { cache: 'no-store' })
      .then(function (res) { return res.ok ? res.json() : null; })
      .then(function (info) {
        if (!info || !info.exists) return;
        var isImage = info.type === 'image';
        var fileUrl = api + '/menu?v=' + encodeURIComponent(info.updatedAt || '');
        var updated = new Date(info.updatedAt);
        var known = !isNaN(updated);
        var today = known && updated.toDateString() === new Date().toDateString();
        var title = document.getElementById('menu-pdf-title');
        var link = document.getElementById('menu-pdf-link');

        link.href = fileUrl;
        if (known) {
          document.getElementById('menu-pdf-meta').textContent = today
            ? 'Aggiornato oggi alle ' + updated.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })
            : 'Aggiornato ' + updated.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' });
        }

        if (sheetUrl) {
          // Il menù è già scritto dal Foglio Google: il file caricato è un'aggiunta
          title.textContent = isImage ? 'Il menù di oggi è disponibile anche come foto' : 'Il menù di oggi è disponibile anche in PDF';
          link.textContent = isImage ? 'Apri la foto' : 'Apri il PDF';
        } else {
          pdfBox.classList.add('pdf-box--main');
          title.textContent = today ? 'Il menù di oggi' : 'L’ultimo menù';
          link.className = 'btn btn--primary';
          link.textContent = isImage ? 'Ingrandisci il menù' : (today ? 'Apri il menù di oggi' : 'Apri il menù');
          if (isImage) {
            var preview = el('a', 'pdf-box__preview');
            preview.href = fileUrl;
            preview.target = '_blank';
            preview.rel = 'noopener';
            var img = el('img');
            img.src = fileUrl;
            img.alt = 'Il menù del giorno';
            img.loading = 'lazy';
            preview.appendChild(img);
            pdfBox.insertBefore(preview, pdfBox.querySelector('.pdf-box__note'));
          }
          var staticMenu = document.querySelector('.menu-card');
          if (staticMenu) staticMenu.hidden = true;
        }
        pdfBox.hidden = false;
      })
      .catch(function () { /* Worker non raggiungibile: resta il menù scritto nella pagina */ });
  }

  /* ── Anno nel piè di pagina ── */
  var year = document.getElementById('anno');
  if (year) year.textContent = new Date().getFullYear();
})();
