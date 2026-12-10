// Front end for the API: a public catalog, plus login and admin editing.
// Routes:
//   #/artworks            list  (search, period, sort, pages)
//   #/artworks/5          one artwork + museum details
//   #/artists             list  (search, nationality, sort, pages)
//   #/artists/3           one artist, their artworks + museum details
//   #/login  #/register   sign in / create an account (role "user")
//   #/museums  #/museums/2   museums and the artworks they hold
//   #/artworks/new  #/artworks/5/edit  (same for /artists and /museums)   (admin only)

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
          page = 1;
          totalPages = 1;
          while (page <= totalPages && page <= 10) {
            const res = await Api.get('/museums', { limit: 100, page });
            totalPages = res.pagination.total_pages;
            res.data.forEach((m) => museums.set(m.id, m));
            page += 1;
          }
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

  // After a create / update / delete the cached artist, museum and period lists are out of date.
  function resetCaches() { lookups = null; periods = null; }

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
      h('div', { class: 'page-head' },
        h('h1', {}, cfg.title),
        Api.isAdmin() ? h('a', { class: 'button', href: `#/${cfg.path}/new` }, `+ Add ${cfg.one}`) : null),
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
      adminBar('artwork', id, artwork.title),
      h('article', {},
        h('h1', {}, artwork.title),
        h('dl', { class: 'facts' },
          field('Artist', h('a', { href: `#/artists/${artwork.artistId}` }, artistName(look, artwork.artistId))),
          field('Year', artwork.creationYear),
          field('Medium', artwork.medium),
          field('Period', artwork.period),
          field('Dimensions', artwork.dimensions),
          field('Museum', museum
            ? h('a', { href: `#/museums/${museum.id}` }, [museum.name, museum.city, museum.country].filter(Boolean).join(', '))
            : null)),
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
        Api.get(`/artists/${id}/artworks`, { limit: 100 }, signal),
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
      adminBar('artist', id, artist.name),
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
        h('h2', { id: 'works-h' }, `Artworks (${works.pagination.total_items})`),
        works.data.length
          ? h('ul', { class: 'grid' }, works.data.map((a) => h('li', {}, artworksList.card(a, look))))
          : h('p', { class: 'muted' }, 'No artworks in the catalog yet.')));
  }

  // account, login, register

  const accountBox = document.getElementById('account');

  function renderAccount() {
    const user = Api.currentUser();
    accountBox.replaceChildren(...(user
      ? [h('span', { class: 'who' }, `${user.email} (${user.role})`),
        h('button', { type: 'button', class: 'link', onClick: () => Api.logout() }, 'Log out')]
      : [h('a', { href: '#/login' }, 'Log in'), h('a', { href: '#/register' }, 'Register')]));
  }

  // Only paths inside the catalog are accepted as "where to go after login".
  const safeNext = (next) => (/^\/(artworks|artists)(\/|$)/.test(next || '') ? next : '/artworks');

  function renderAuth(mode, query) {
    const isLogin = mode === 'login';
    document.title = `${isLogin ? 'Log in' : 'Register'} · ArtGateway`;
    const next = safeNext(query.next);
    const user = Api.currentUser();
    if (user) {
      app.replaceChildren(h('h1', {}, 'You are signed in'),
        h('p', {}, `Signed in as ${user.email} (${user.role}).`),
        h('p', {}, h('a', { href: '#' + next }, 'Continue to the catalog')));
      return;
    }

    const message = h('div');
    const submit = h('button', { type: 'submit', class: 'primary' }, isLogin ? 'Log in' : 'Create account');
    const inputs = {
      full_name: h('input', { id: 'full_name', type: 'text', autocomplete: 'name', required: true, maxlength: 100 }),
      email: h('input', { id: 'email', type: 'email', autocomplete: 'email', required: true }),
      password: h('input', {
        id: 'password', type: 'password', required: true,
        autocomplete: isLogin ? 'current-password' : 'new-password',
        minlength: isLogin ? null : 8, maxlength: 72,
      }),
    };
    const row = (label, key, hint) => h('div', { class: 'row' },
      h('label', { for: key }, label), inputs[key], hint ? h('p', { class: 'small muted' }, hint) : null);

    const form = h('form', {
      class: 'form',
      onSubmit: async (e) => {
        e.preventDefault();
        submit.disabled = true;
        message.replaceChildren();
        try {
          if (isLogin) await Api.login(inputs.email.value.trim(), inputs.password.value);
          else await Api.register(inputs.full_name.value.trim(), inputs.email.value.trim(), inputs.password.value);
          location.hash = '#' + next;
        } catch (err) {
          message.replaceChildren(errorBox(err));
          submit.disabled = false;
        }
      },
    },
    isLogin ? null : row('Full name', 'full_name'),
    row('Email', 'email'),
    row('Password', 'password', isLogin ? null : '8 to 72 characters.'),
    message, submit);

    app.replaceChildren(
      h('h1', {}, isLogin ? 'Log in' : 'Create an account'),
      form,
      h('p', { class: 'small muted' }, isLogin
        ? ['No account? ', h('a', { href: hashFor('/register', { next }) }, 'Register'), '.']
        : ['New accounts are regular users. Already registered? ', h('a', { href: hashFor('/login', { next }) }, 'Log in'), '.']));
  }

  // admin: buttons, forms

  function adminOnly(then) {
    if (Api.isAdmin()) return false;
    const user = Api.currentUser();
    app.replaceChildren(h('h1', {}, user ? 'Admins only' : 'Please log in'),
      h('p', {}, user ? 'Your account is a regular user, so it cannot change the catalog.'
        : 'Only administrators can add, edit or delete items.'),
      user ? null : h('p', {}, h('a', { href: hashFor('/login', { next: then }) }, 'Log in')));
    return true;
  }

  /** Edit / Delete buttons on a detail page (admins only). */
  function adminBar(kind, id, name) {
    if (!Api.isAdmin()) return null;
    const slot = h('div');
    const remove = h('button', {
      type: 'button', class: 'danger',
      onClick: async () => {
        const extra = kind === 'museum' ? ' Its artworks stay in the catalog but will no longer have a museum.' : '';
        if (!window.confirm(`Delete ${kind} "${name}"? This cannot be undone.${extra}`)) return;
        remove.disabled = true;
        slot.replaceChildren();
        try {
          await Api.del(`/${kind}s/${id}`);
          resetCaches();
          location.hash = `#/${kind}s`;
        } catch (err) {
          slot.replaceChildren(errorBox(err));
          remove.disabled = false;
        }
      },
    }, 'Delete');
    return h('div', {},
      h('div', { class: 'admin-bar' },
        h('a', { class: 'button', href: `#/${kind}s/${id}/edit` }, 'Edit'), remove),
      slot);
  }

  const textOrNull = (v) => (v.trim() === '' ? null : v.trim());
  const numberOrNull = (v) => (v.trim() === '' ? null : Number(v));

  /** Builds a form from field definitions. Calls save(values) on submit. */
  function formPage({ title, fields, initial, save, cancelHref }) {
    const message = h('div');
    const submit = h('button', { type: 'submit', class: 'primary' }, 'Save');
    const controls = {};
    const rows = fields.map((f) => {
      let control;
      if (f.options) {
        control = h('select', { id: f.name, name: f.name },
          f.options.map(([value, label]) => h('option', { value, selected: String(value) === String(initial[f.name] ?? '') }, label)));
      } else {
        control = h('input', {
          id: f.name, name: f.name, type: f.type || 'text', value: initial[f.name] ?? '',
          required: f.required, maxlength: f.maxlength, step: f.type === 'number' ? '1' : null,
        });
      }
      controls[f.name] = control;
      return h('div', { class: 'row' }, h('label', { for: f.name }, f.label + (f.required ? ' *' : '')), control);
    });

    const form = h('form', {
      class: 'form', noValidate: true,
      onSubmit: async (e) => {
        e.preventDefault();
        submit.disabled = true;
        message.replaceChildren();
        const values = Object.fromEntries(fields.map((f) => [f.name, controls[f.name].value]));
        try {
          await save(values);
        } catch (err) {
          message.replaceChildren(errorBox(err));
          submit.disabled = false;
        }
      },
    }, rows, message, h('div', { class: 'actions' }, submit, h('a', { href: cancelHref }, 'Cancel')));

    app.replaceChildren(h('h1', {}, title), h('p', { class: 'small muted' }, '* required'), form);
  }

  async function renderArtworkForm(id, signal) {
    const here = id ? `/artworks/${id}/edit` : '/artworks/new';
    if (adminOnly(here)) return;
    app.replaceChildren(h('p', { class: 'loading' }, 'Loading…'));
    let look;
    let artwork = {};
    try {
      [look, artwork] = await Promise.all([loadLookups(), id ? Api.get(`/artworks/${id}`, {}, signal) : {}]);
    } catch (err) {
      if (err.name === 'AbortError') return;
      app.replaceChildren(err.status === 404 ? notFound('artwork') : errorBox(err));
      return;
    }
    if (signal.aborted) return;
    document.title = `${id ? 'Edit' : 'Add'} artwork · ArtGateway`;

    const artists = [...look.artists.values()].sort((a, b) => a.name.localeCompare(b.name));
    formPage({
      title: id ? `Edit “${artwork.title}”` : 'Add an artwork',
      cancelHref: id ? `#/artworks/${id}` : '#/artworks',
      initial: artwork,
      fields: [
        { name: 'title', label: 'Title', required: true, maxlength: 255 },
        { name: 'creationYear', label: 'Year', type: 'number', required: true },
        { name: 'medium', label: 'Medium', maxlength: 255 },
        { name: 'period', label: 'Period', maxlength: 255 },
        { name: 'dimensions', label: 'Dimensions', maxlength: 255 },
        { name: 'artistId', label: 'Artist', required: true,
          options: [['', 'Choose an artist…'], ...artists.map((a) => [a.id, a.name])] },
        { name: 'museumId', label: 'Museum',
          options: [['', 'None'], ...[...look.museums.values()].map((m) => [m.id, m.name])] },
      ],
      save: async (v) => {
        const body = {
          title: v.title.trim(),
          creationYear: numberOrNull(v.creationYear),
          medium: textOrNull(v.medium),
          period: textOrNull(v.period),
          dimensions: textOrNull(v.dimensions),
          artistId: numberOrNull(v.artistId),
          museumId: numberOrNull(v.museumId),
        };
        const saved = id ? await Api.put(`/artworks/${id}`, body) : await Api.post('/artworks', body);
        resetCaches();
        location.hash = `#/artworks/${id || saved.id}`;
      },
    });
  }

  async function renderArtistForm(id, signal) {
    const here = id ? `/artists/${id}/edit` : '/artists/new';
    if (adminOnly(here)) return;
    app.replaceChildren(h('p', { class: 'loading' }, 'Loading…'));
    let artist = {};
    try {
      if (id) artist = await Api.get(`/artists/${id}`, {}, signal);
    } catch (err) {
      if (err.name === 'AbortError') return;
      app.replaceChildren(err.status === 404 ? notFound('artist') : errorBox(err));
      return;
    }
    if (signal.aborted) return;
    document.title = `${id ? 'Edit' : 'Add'} artist · ArtGateway`;

    formPage({
      title: id ? `Edit ${artist.name}` : 'Add an artist',
      cancelHref: id ? `#/artists/${id}` : '#/artists',
      initial: artist,
      fields: [
        { name: 'name', label: 'Name', required: true, maxlength: 150 },
        { name: 'nationality', label: 'Nationality', maxlength: 100 },
        { name: 'birthYear', label: 'Birth year', type: 'number' },
        { name: 'deathYear', label: 'Death year', type: 'number' },
      ],
      save: async (v) => {
        const body = {
          name: v.name.trim(),
          nationality: textOrNull(v.nationality),
          birthYear: numberOrNull(v.birthYear),
          deathYear: numberOrNull(v.deathYear),
        };
        const saved = id ? await Api.put(`/artists/${id}`, body) : await Api.post('/artists', body);
        resetCaches();
        location.hash = `#/artists/${id || saved.id}`;
      },
    });
  }

  // museums

  async function renderMuseums(query, signal) {
    document.title = 'Museums · ArtGateway';
    const page = Math.max(1, parseInt(query.page, 10) || 1);
    app.replaceChildren(h('p', { class: 'loading' }, 'Loading…'));
    let res;
    try {
      res = await Api.get('/museums', { limit: PAGE_SIZE, page }, signal);
    } catch (err) {
      if (err.name === 'AbortError') return;
      app.replaceChildren(h('h1', {}, 'Museums'), errorBox(err));
      return;
    }
    if (signal.aborted) return;

    const { total_items: total, total_pages: pages, current_page: current } = res.pagination;
    const go = (n) => { location.hash = hashFor('/museums', { page: n > 1 ? n : '' }); };
    app.replaceChildren(
      h('div', { class: 'page-head' },
        h('h1', {}, 'Museums'),
        Api.isAdmin() ? h('a', { class: 'button', href: '#/museums/new' }, '+ Add museum') : null),
      h('p', { class: 'count' }, `${total} ${total === 1 ? 'museum' : 'museums'}`),
      res.data.length
        ? h('ul', { class: 'grid' }, res.data.map((m) => h('li', {},
          h('a', { class: 'card', href: `#/museums/${m.id}` },
            h('h2', {}, m.name),
            h('p', { class: 'meta' }, [m.city, m.country].filter(Boolean).join(', '))))))
        : statusBox('empty', 'No museums yet.'),
      pages > 1
        ? h('nav', { class: 'pager', 'aria-label': 'Pages' },
          h('button', { type: 'button', disabled: current <= 1, onClick: () => go(current - 1) }, '← Previous'),
          h('span', {}, `Page ${current} of ${pages}`),
          h('button', { type: 'button', disabled: current >= pages, onClick: () => go(current + 1) }, 'Next →'))
        : null);
  }

  async function renderMuseum(id, signal) {
    app.replaceChildren(h('p', { class: 'loading' }, 'Loading…'));
    let museum;
    let works;
    let look;
    try {
      [museum, works, look] = await Promise.all([
        Api.get(`/museums/${id}`, {}, signal),
        Api.get(`/museums/${id}/artworks`, { limit: 100 }, signal),
        loadLookups(),
      ]);
    } catch (err) {
      if (err.name === 'AbortError') return;
      app.replaceChildren(err.status === 404 ? notFound('museum') : errorBox(err));
      return;
    }
    if (signal.aborted) return;

    document.title = `${museum.name} · ArtGateway`;
    const site = typeof museum.website === 'string' && /^https?:\/\//.test(museum.website) ? museum.website : null;
    app.replaceChildren(
      h('p', {}, h('a', { class: 'back', href: '#/museums' }, '← Museums')),
      adminBar('museum', id, museum.name),
      h('article', {},
        h('h1', {}, museum.name),
        h('dl', { class: 'facts' },
          field('City', museum.city),
          field('Country', museum.country),
          field('Website', site ? h('a', { href: site, rel: 'noopener' }, site) : museum.website))),
      h('section', { 'aria-labelledby': 'works-h' },
        h('h2', { id: 'works-h' }, `Artworks (${works.pagination.total_items})`),
        works.data.length
          ? h('ul', { class: 'grid' }, works.data.map((a) => h('li', {}, artworksList.card(a, look))))
          : h('p', { class: 'muted' }, 'No artworks are linked to this museum.')));
  }

  async function renderMuseumForm(id, signal) {
    const here = id ? `/museums/${id}/edit` : '/museums/new';
    if (adminOnly(here)) return;
    app.replaceChildren(h('p', { class: 'loading' }, 'Loading…'));
    let museum = {};
    try {
      if (id) museum = await Api.get(`/museums/${id}`, {}, signal);
    } catch (err) {
      if (err.name === 'AbortError') return;
      app.replaceChildren(err.status === 404 ? notFound('museum') : errorBox(err));
      return;
    }
    if (signal.aborted) return;
    document.title = `${id ? 'Edit' : 'Add'} museum · ArtGateway`;

    formPage({
      title: id ? `Edit ${museum.name}` : 'Add a museum',
      cancelHref: id ? `#/museums/${id}` : '#/museums',
      initial: museum,
      fields: [
        { name: 'name', label: 'Name', required: true, maxlength: 255 },
        { name: 'city', label: 'City', required: true, maxlength: 100 },
        { name: 'country', label: 'Country', required: true, maxlength: 100 },
        { name: 'website', label: 'Website', maxlength: 255 },
      ],
      save: async (v) => {
        const body = {
          name: v.name.trim(), city: v.city.trim(), country: v.country.trim(),
          website: textOrNull(v.website),
        };
        const saved = id ? await Api.put(`/museums/${id}`, body) : await Api.post('/museums', body);
        resetCaches();
        location.hash = `#/museums/${id || saved.id}`;
      },
    });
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

    const action = parts[2];
    if (section === 'login' || section === 'register') renderAuth(section, query);
    else if (section === 'artworks' && id === 'new') renderArtworkForm(null, signal);
    else if (section === 'artists' && id === 'new') renderArtistForm(null, signal);
    else if (section === 'museums' && id === 'new') renderMuseumForm(null, signal);
    else if (section === 'museums' && /^\d+$/.test(id) && action === 'edit') renderMuseumForm(id, signal);
    else if (section === 'museums' && !id) renderMuseums(query, signal);
    else if (section === 'museums' && /^\d+$/.test(id) && !action) renderMuseum(id, signal);
    else if (section === 'artworks' && /^\d+$/.test(id) && action === 'edit') renderArtworkForm(id, signal);
    else if (section === 'artists' && /^\d+$/.test(id) && action === 'edit') renderArtistForm(id, signal);
    else if (section === 'artworks' && !id) renderList(artworksList, query, signal);
    else if (section === 'artists' && !id) renderList(artistsList, query, signal);
    else if (section === 'artworks' && /^\d+$/.test(id) && !action) renderArtwork(id, signal);
    else if (section === 'artists' && /^\d+$/.test(id) && !action) renderArtist(id, signal);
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
  // Logging in or out changes which buttons are shown, so draw the current page again.
  window.addEventListener('sessionchange', () => {
    renderAccount();
    const section = parseHash().parts[0];
    if (section !== 'login' && section !== 'register') route();
  });
  window.addEventListener('hashchange', () => onNavigate(true));
  window.addEventListener('popstate', () => onNavigate(false));
  renderAccount();
  route();
})();
