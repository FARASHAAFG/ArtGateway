// This is a read-only front end for the API.
// Routes:
//   #/artworks            list  (search, period, sort, pages)
//   #/artworks/5          one artwork + museum details
//   #/artists             list  (search, nationality, sort, pages)
//   #/artists/3           one artist, their artworks + museum details

(() => {
  'use strict';

  const { Api } = window;
  const app = document.getElementById('app');
  const PAGE_SIZE = 12;

  // helpers

  function h(tag, attrs, ...children) {
    const el = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs || {})) {
      if (value === null || value === undefined || value === false) continue;
      if (key === 'class') el.className = value;
      else if (key.startsWith('on')) el.addEventListener(key.slice(2).toLowerCase(), value);
      else el.setAttribute(key, value === true ? '' : value);
    }
    for (const child of children.flat()) {
      if (child === null || child === undefined || child === false) continue;
      el.append(child instanceof Node ? child : document.createTextNode(String(child)));
    }
    return el;
  }

  function hashFor(path, params = {}) {
    const qs = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v !== '' && v !== null && v !== undefined)
    ).toString();
    return '#' + path + (qs ? '?' + qs : '');
  }

  function parseHash() {
    const raw = location.hash.replace(/^#/, '') || '/artworks';
    const [path, qs = ''] = raw.split('?');
    return {
      parts: path.split('/').filter(Boolean),
      query: Object.fromEntries(new URLSearchParams(qs)),
    };
  }


  function museumUrl(url) {
    return typeof url === 'string' && /^https:\/\/www\.artic\.edu\//.test(url) ? url : null;
  }

  function years(birth, death) {
    if (birth == null && death == null) return '';
    return `${birth ?? '?'} – ${death ?? ''}`.trim();
  }

  const debounce = (fn, ms) => {
    let timer;
    return (...args) => { clearTimeout(timer); timer = setTimeout(() => fn(...args), ms); };
  };



  let lookups = null;
  function loadLookups() {
    if (!lookups) {
      lookups = (async () => {
        const artists = new Map();
        const museums = new Map();
        const nationalities = new Set();
        try {
          let page = 1;
          let totalPages = 1;
          while (page <= totalPages && page <= 10) {
            const res = await Api.get('/artists', { limit: 100, page, sort: 'name' });
            totalPages = res.pagination.total_pages;
            res.data.forEach((a) => {
              artists.set(a.id, a);
              if (a.nationality) nationalities.add(a.nationality);
            });
            page += 1;
          }
          (await Api.get('/museums')).forEach((m) => museums.set(m.id, m));
        } catch (err) {
          lookups = null; // try again next time
        }
        return { artists, museums, nationalities: [...nationalities].sort() };
      })();
    }
    return lookups;
  }

  let periods = null;
  function loadPeriods() {
    if (!periods) {
      periods = Api.get('/artworks', { limit: 100, sort: 'period' })
        .then((res) => [...new Set(res.data.map((a) => a.period).filter(Boolean))].sort())
        .catch(() => { periods = null; return []; });
    }
    return periods;
  }

  const artistName = (look, id) => (look.artists.get(id) ? look.artists.get(id).name : `Artist #${id}`);

  function statusBox(kind, message, extra) {
    return h('div', { class: `status ${kind}`, role: kind === 'error' ? 'alert' : 'status' },
      h('p', {}, message), extra);
  }

  function errorBox(err) {
    if (err instanceof Api.ApiError) {
      const detailLines = err.details && typeof err.details === 'object'
        ? Object.values(err.details).map((d) => h('li', {}, d)) : [];
      return statusBox('error', err.message, [
        detailLines.length ? h('ul', {}, detailLines) : null,
        err.requestId ? h('p', { class: 'small' }, `Request id: ${err.requestId}`) : null,
      ]);
    }
    return statusBox('error', 'Something went wrong while showing this page.');
  }

  function notFound(what) {
    return h('div', {},
      h('h1', {}, 'Not found'),
      h('p', {}, `We could not find that ${what}.`),
      h('p', {}, h('a', { href: `#/${what}s` }, `Back to ${what}s`)));
  }

  function field(label, value) {
    if (value === null || value === undefined || value === '') return null;
    return [h('dt', {}, label), h('dd', {}, value)];
  }

  //list pages

  function renderList(cfg, query, signal) {
    document.title = `${cfg.title} · ArtGateway`;
    const state = {
      q: query.q || '',
      filter: query.filter || '',
      sort: query.sort || '',
      order: query.order === 'desc' ? 'desc' : 'asc',
      page: Math.max(1, parseInt(query.page, 10) || 1),
    };

    const results = h('div', { class: 'results' });
    const count = h('p', { class: 'count', 'aria-live': 'polite' });

    function update(changes, push) {
      Object.assign(state, changes);
      const url = hashFor(`/${cfg.path}`, {
        q: state.q, filter: state.filter, sort: state.sort,
        order: state.sort ? state.order : '', page: state.page > 1 ? state.page : '',
      });
      if (push) history.pushState(null, '', url); else history.replaceState(null, '', url);
      lastHash = location.hash;
      loadResults();
    }

    const search = h('input', {
      type: 'search', id: 'q', value: state.q, placeholder: cfg.searchPlaceholder,
      autocomplete: 'off', 'aria-label': cfg.searchLabel,
      onInput: debounce((e) => update({ q: e.target.value.trim(), page: 1 }), 300),
    });

    const filter = h('select', {
      id: 'filter', 'aria-label': cfg.filterLabel,
      onChange: (e) => update({ filter: e.target.value, page: 1 }),
    }, h('option', { value: '' }, cfg.filterAll));

    const sort = h('select', {
      id: 'sort', 'aria-label': 'Sort by',
      onChange: (e) => update({ sort: e.target.value, page: 1 }),
    }, cfg.sorts.map(([value, label]) => h('option', { value, selected: value === state.sort }, label)));

    const order = h('select', {
      id: 'order', 'aria-label': 'Sort order',
      onChange: (e) => update({ order: e.target.value, page: 1 }),
    },
    h('option', { value: 'asc', selected: state.order === 'asc' }, 'Ascending'),
    h('option', { value: 'desc', selected: state.order === 'desc' }, 'Descending'));

    // Fill the filter dropdown once the values are known.
    cfg.filterValues().then((values) => {
      if (signal.aborted) return;
      if (state.filter && !values.includes(state.filter)) values = [...values, state.filter];
      values.forEach((v) => filter.append(h('option', { value: v, selected: v === state.filter }, v)));
    });

    let latest = 0; 
    async function loadResults() {
      const mine = ++latest;
      count.textContent = '';
      results.replaceChildren(h('p', { class: 'loading' }, 'Loading…'));
      try {
        const [res, look] = await Promise.all([
          Api.get(cfg.endpoint, {
            [cfg.searchParam]: state.q,
            [cfg.filterParam]: state.filter,
            sort: state.sort,
            order: state.sort ? state.order : '',
            limit: PAGE_SIZE,
            page: state.page,
          }, signal),
          loadLookups(),
        ]);
        if (signal.aborted || mine !== latest) return;

        const { total_items: total, total_pages: pages, current_page: current } = res.pagination;
        count.textContent = `${total} ${total === 1 ? cfg.one : cfg.many}`;

        if (!res.data.length) {
          results.replaceChildren(statusBox('empty', `No ${cfg.many} match these filters.`,
            h('p', {}, h('a', { href: hashFor(`/${cfg.path}`) }, 'Clear filters'))));
          return;
        }

        results.replaceChildren(
          h('ul', { class: 'grid' }, res.data.map((item) => h('li', {}, cfg.card(item, look)))),
          pages > 1 ? pager(current, pages) : null);
      } catch (err) {
        if (err.name === 'AbortError' || mine !== latest) return;
        results.replaceChildren(errorBox(err));
      }
    }

    function pager(current, pages) {
      const go = (page) => { update({ page }, true); window.scrollTo({ top: 0 }); };
      return h('nav', { class: 'pager', 'aria-label': 'Pages' },
        h('button', { type: 'button', disabled: current <= 1, onClick: () => go(current - 1) }, '← Previous'),
        h('span', {}, `Page ${current} of ${pages}`),
        h('button', { type: 'button', disabled: current >= pages, onClick: () => go(current + 1) }, 'Next →'));
    }

    app.replaceChildren(
      h('h1', {}, cfg.title),
      h('form', { class: 'toolbar', role: 'search', onSubmit: (e) => e.preventDefault() },
        search, filter, sort, order),
      count,
      results);
    loadResults();
  }

  const artworksList = {
    path: 'artworks', title: 'Artworks', endpoint: '/artworks', one: 'artwork', many: 'artworks',
    searchParam: 'title', searchLabel: 'Search by title', searchPlaceholder: 'Search titles',
    filterParam: 'period', filterLabel: 'Period', filterAll: 'All periods',
    filterValues: () => loadPeriods(),
    sorts: [['', 'Catalog order'], ['title', 'Title'], ['year', 'Year'], ['period', 'Period']],
    card: (a, look) => h('a', { class: 'card', href: `#/artworks/${a.id}` },
      h('h2', {}, a.title),
      h('p', { class: 'by' }, artistName(look, a.artistId)),
      h('p', { class: 'meta' }, [a.creationYear, a.period].filter(Boolean).join(' · '))),
  };

  const artistsList = {
    path: 'artists', title: 'Artists', endpoint: '/artists', one: 'artist', many: 'artists',
    searchParam: 'name', searchLabel: 'Search by name', searchPlaceholder: 'Search names',
    filterParam: 'nationality', filterLabel: 'Nationality', filterAll: 'All nationalities',
    filterValues: async () => (await loadLookups()).nationalities,
    sorts: [['', 'Catalog order'], ['name', 'Name'], ['birthYear', 'Birth year'], ['nationality', 'Nationality']],
    card: (a) => h('a', { class: 'card', href: `#/artists/${a.id}` },
      h('h2', {}, a.name),
      h('p', { class: 'by' }, a.nationality || ''),
      h('p', { class: 'meta' }, years(a.birthYear, a.deathYear))),
  };

  // museum section

  function museumSection(loader, renderOk, signal) {
    const box = h('section', { class: 'museum', 'aria-labelledby': 'museum-h' });

    async function load() {
      box.replaceChildren(h('h2', { id: 'museum-h' }, 'From the Art Institute of Chicago'),
        h('p', { class: 'loading' }, 'Looking for a matching record…'));
      let res;
      try {
        res = await loader(signal);
      } catch (err) {
        if (err.name === 'AbortError') return;
        res = { externalStatus: 'unavailable' };
      }
      if (signal.aborted) return;

      const head = h('h2', { id: 'museum-h' }, 'From the Art Institute of Chicago');
      if (res.externalStatus === 'ok' && res.external) {
        box.replaceChildren(head, renderOk(res.external));
      } else if (res.externalStatus === 'not_found') {
        box.replaceChildren(head, h('p', { class: 'muted' }, 'The museum has no matching record.'));
      } else {
        box.replaceChildren(head, h('p', { class: 'muted' }, 'Museum details are unavailable right now.'),
          h('p', {}, h('button', { type: 'button', onClick: load }, 'Try again')));
      }
    }

    load();
    return box;
  }

  function credit(ext) {
    const url = museumUrl(ext.sourceUrl);
    return h('p', { class: 'small muted' },
      url ? h('a', { href: url, rel: 'noopener' }, 'View at artic.edu') : null,
      url && ext.attribution ? ' · ' : null,
      ext.attribution);
  }

  // detail pages

  async function renderArtwork(id, signal) {
    app.replaceChildren(h('p', { class: 'loading' }, 'Loading…'));
    let artwork;
    let look;
    try {
      [artwork, look] = await Promise.all([Api.get(`/artworks/${id}`, {}, signal), loadLookups()]);
    } catch (err) {
      if (err.name === 'AbortError') return;
      app.replaceChildren(err.status === 404 ? notFound('artwork') : errorBox(err));
      return;
    }
    if (signal.aborted) return;

    document.title = `${artwork.title} · ArtGateway`;
    const museum = artwork.museumId ? look.museums.get(artwork.museumId) : null;

    app.replaceChildren(
      h('p', {}, h('a', { class: 'back', href: '#/artworks' }, '← Artworks')),
      h('article', {},
        h('h1', {}, artwork.title),
        h('dl', { class: 'facts' },
          field('Artist', h('a', { href: `#/artists/${artwork.artistId}` }, artistName(look, artwork.artistId))),
          field('Year', artwork.creationYear),
          field('Medium', artwork.medium),
          field('Period', artwork.period),
          field('Dimensions', artwork.dimensions),
          field('Museum', museum ? [museum.name, museum.city, museum.country].filter(Boolean).join(', ') : null)),
        artwork.tags && artwork.tags.length
          ? h('ul', { class: 'tags', 'aria-label': 'Tags' }, artwork.tags.map((t) => h('li', {}, t))) : null),
      museumSection(
        (sig) => Api.get(`/artworks/${id}/external`, {}, sig),
        (ext) => h('div', { class: 'museum-body' },
          museumUrl(ext.imageUrl)
            ? h('figure', {}, h('img', {
              src: ext.imageUrl, alt: [ext.title, ext.artist].filter(Boolean).join(' by '),
              loading: 'lazy', referrerpolicy: 'no-referrer',
            }))
            : null,
          h('div', {},
            ext.description ? h('p', {}, ext.description) : null,
            h('dl', { class: 'facts' },
              field('Date', ext.dateDisplay), field('Medium', ext.medium),
              field('Origin', ext.placeOfOrigin), field('Department', ext.department)),
            ext.imageUrl ? null : (ext.isPublicDomain === false
              ? h('p', { class: 'small muted' }, 'No image: this work is not in the public domain.') : null),
            credit(ext))),
        signal));
  }

  async function renderArtist(id, signal) {
    app.replaceChildren(h('p', { class: 'loading' }, 'Loading…'));
    let artist;
    let works;
    let look;
    try {
      [artist, works, look] = await Promise.all([
        Api.get(`/artists/${id}`, {}, signal),
        Api.get(`/artists/${id}/artworks`, {}, signal),
        loadLookups(),
      ]);
    } catch (err) {
      if (err.name === 'AbortError') return;
      app.replaceChildren(err.status === 404 ? notFound('artist') : errorBox(err));
      return;
    }
    if (signal.aborted) return;

    document.title = `${artist.name} · ArtGateway`;
    app.replaceChildren(
      h('p', {}, h('a', { class: 'back', href: '#/artists' }, '← Artists')),
      h('article', {},
        h('h1', {}, artist.name),
        h('dl', { class: 'facts' },
          field('Nationality', artist.nationality),
          field('Born', artist.birthYear),
          field('Died', artist.deathYear))),
      museumSection(
        (sig) => Api.get(`/artists/${id}/external`, {}, sig),
        (ext) => h('div', {},
          ext.description ? h('p', {}, ext.description) : null,
          credit(ext)),
        signal),
      h('section', { 'aria-labelledby': 'works-h' },
        h('h2', { id: 'works-h' }, `Artworks (${works.length})`),
        works.length
          ? h('ul', { class: 'grid' }, works.map((a) => h('li', {}, artworksList.card(a, look))))
          : h('p', { class: 'muted' }, 'No artworks in the catalog yet.')));
  }

  // router

  let controller = null;
  let lastHash = null;

  function route() {
    lastHash = location.hash;
    if (controller) controller.abort();
    controller = new AbortController();
    const { signal } = controller;
    const { parts, query } = parseHash();
    const [section, id] = parts;

    document.querySelectorAll('[data-nav]').forEach((a) => {
      if (a.dataset.nav === section) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });

    if (section === 'artworks' && !id) renderList(artworksList, query, signal);
    else if (section === 'artists' && !id) renderList(artistsList, query, signal);
    else if (section === 'artworks' && /^\d+$/.test(id)) renderArtwork(id, signal);
    else if (section === 'artists' && /^\d+$/.test(id)) renderArtist(id, signal);
    else {
      document.title = 'Not found · ArtGateway';
      app.replaceChildren(h('h1', {}, 'Page not found'),
        h('p', {}, h('a', { href: '#/artworks' }, 'Go to the catalog')));
    }
  }

  function onNavigate(scrollTop) {
    if (location.hash === lastHash) return;
    route();
    if (scrollTop) window.scrollTo({ top: 0 });
  }
  window.addEventListener('hashchange', () => onNavigate(true));
  window.addEventListener('popstate', () => onNavigate(false));
  route();
})();
