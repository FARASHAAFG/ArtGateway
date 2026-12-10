// Tiny wrapper around fetch() for the ArtGateway API.
// Every failure becomes an ApiError that carries what the API's standard error body said.
(() => {
  'use strict';

  const base = String(window.ARTGATEWAY_API || '../artgateway-api').replace(/\/+$/, '');
  const KEY = 'artgateway-session';

  class ApiError extends Error {
    constructor(message, { status = 0, requestId = null, details = null } = {}) {
      super(message);
      this.name = 'ApiError';
      this.status = status;
      this.requestId = requestId; // same id as the X-Request-Id header and the server log
      this.details = details;
    }
  }

  // session (stored in this browser tab only)

  let session = null; // { token, user: { id, email, full_name, role } }
  try { session = JSON.parse(sessionStorage.getItem(KEY)); } catch { session = null; }

  function setSession(next) {
    session = next;
    try {
      if (next) sessionStorage.setItem(KEY, JSON.stringify(next));
      else sessionStorage.removeItem(KEY);
    } catch { /* storage not available: the login lasts until reload */ }
    window.dispatchEvent(new Event('sessionchange'));
  }

  const currentUser = () => (session ? session.user : null);
  const isAdmin = () => !!(session && session.user && session.user.role === 'admin');

  // requests

  async function request(method, path, { params = {}, body, signal } = {}) {
    const url = new URL(base + path, document.baseURI);
    for (const [key, value] of Object.entries(params)) {
      if (value !== '' && value !== null && value !== undefined) {
        url.searchParams.set(key, value);
      }
    }

    const headers = { Accept: 'application/json' };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (session && session.token) headers.Authorization = `Bearer ${session.token}`;

    let res;
    try {
      res = await fetch(url, {
        method, headers, signal,
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
    } catch (err) {
      if (err.name === 'AbortError') throw err; // the page moved on, not a real error
      throw new ApiError('Could not reach the API. Is the server running?');
    }

    let data = null;
    try { data = await res.json(); } catch { /* empty (204) or not JSON */ }

    if (!res.ok) {
      // A token that the server no longer accepts: forget it so the UI shows "Log in" again.
      if (res.status === 401 && session && session.token) setSession(null);
      throw new ApiError(
        (data && data.message) || `The API answered ${res.status}.`,
        { status: res.status, requestId: data && data.requestId, details: data && data.details }
      );
    }
    if (data === null && res.status !== 204) {
      throw new ApiError('The API sent an unreadable response.', { status: res.status });
    }
    return data;
  }

  const get = (path, params = {}, signal) => request('GET', path, { params, signal });
  const post = (path, body) => request('POST', path, { body });
  const put = (path, body) => request('PUT', path, { body });
  const del = (path) => request('DELETE', path);

  // login / register / logout

  async function login(email, password) {
    const res = await request('POST', '/login', { body: { email, password } });
    setSession({ token: res.access_token, user: res.user });
    return res.user;
  }

  async function register(fullName, email, password) {
    const res = await request('POST', '/register', { body: { full_name: fullName, email, password } });
    setSession({ token: res.access_token, user: res.user });
    return res.user;
  }

  const logout = () => setSession(null);

  window.Api = { get, post, put, del, login, register, logout, currentUser, isAdmin, ApiError };
})();
