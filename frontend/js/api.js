// Tiny wrapper around fetch() for the ArtGateway API.
// Every failure becomes an ApiError that carries what the API's standard error body said.
(() => {
  'use strict';

  const base = String(window.ARTGATEWAY_API || '../artgateway-api').replace(/\/+$/, '');

  class ApiError extends Error {
    constructor(message, { status = 0, requestId = null, details = null } = {}) {
      super(message);
      this.name = 'ApiError';
      this.status = status;
      this.requestId = requestId; // same id as the X-Request-Id header and the server log
      this.details = details;
    }
  }

  /**
   * GET {base}{path}?{params}. Empty / null params are left out.
   * Resolves with the parsed JSON body.
   */
  async function get(path, params = {}, signal) {
    const url = new URL(base + path, document.baseURI);
    for (const [key, value] of Object.entries(params)) {
      if (value !== '' && value !== null && value !== undefined) {
        url.searchParams.set(key, value);
      }
    }

    let res;
    try {
      res = await fetch(url, { headers: { Accept: 'application/json' }, signal });
    } catch (err) {
      if (err.name === 'AbortError') throw err; // the page moved on, not a real error
      throw new ApiError('Could not reach the API. Is the server running?');
    }

    let body = null;
    try { body = await res.json(); } catch { /* empty or not JSON */ }

    if (!res.ok) {
      throw new ApiError(
        (body && body.message) || `The API answered ${res.status}.`,
        { status: res.status, requestId: body && body.requestId, details: body && body.details }
      );
    }
    if (body === null) throw new ApiError('The API sent an unreadable response.', { status: res.status });
    return body;
  }

  window.Api = { get, ApiError };
})();
