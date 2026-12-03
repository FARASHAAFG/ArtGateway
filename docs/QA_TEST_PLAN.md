# ArtGateway Route-Based QA Test Plan

Use this checklist against a disposable test database. Do not run mutation tests against the
normal Wampoon database unless the test data is deliberately approved and can be cleaned up.

## 1. Test Setup

Set these variables in Postman or your HTTP client:

| Variable | Example |
|---|---|
| `baseUrl` | `http://localhost/ArtGateway/artgateway-api` or `http://localhost:8080` |
| `regularToken` | Token issued by a regular `user` account |
| `adminToken` | Token issued by an `admin` account |
| `artistId` | Existing artist ID |
| `artworkId` | Existing artwork ID |
| `museumId` | Existing museum ID |
| `missingId` | Valid numeric ID that does not exist |

Before testing:

- Verify `JWT_SECRET` is configured.
- Create and clean up uniquely named test records.
- Use `Accept: application/json` for the baseline run.
- Use `Content-Type: application/json` for JSON mutation bodies.
- Repeat malformed and invalid-request tests with XML and YAML where appropriate.
- Record the status, response body, `Content-Type`, `X-Request-Id`, and database row state.

## 2. General Routes

### 2.1 GET `/`

| ID | Test | Expected result |
|---|---|---|
| QA-GEN-001 | GET `/` with JSON Accept | `200`; API name, version, resources, and formats |
| QA-GEN-002 | GET `/` with XML Accept | `200 application/xml`; equivalent API information |
| QA-GEN-003 | GET `/` with YAML Accept | `200 application/yaml`; equivalent API information |
| QA-GEN-004 | GET `/` with unsupported Accept | `406` JSON error |
| QA-GEN-005 | Verify `/` version against OpenAPI | Implementation and OpenAPI versions should agree |

## 3. Authentication Routes

### 3.1 POST `/register`

Request body:

```json
{
  "full_name": "QA User",
  "email": "qa-unique@example.test",
  "password": "qa-password-123"
}
```

| ID | Test | Expected result |
|---|---|---|
| QA-AUTH-001 | Valid JSON registration | `201`; regular `user`; bearer token; no password or hash |
| QA-AUTH-002 | Valid XML registration | `201`; same account/token contract |
| QA-AUTH-003 | Valid YAML registration | `201`; same account/token contract |
| QA-AUTH-004 | Email in mixed case | Email is normalized consistently and no duplicate state is created |
| QA-AUTH-005 | Duplicate email | `409`; only one account remains |
| QA-AUTH-006 | Missing `full_name` | `422` with field details |
| QA-AUTH-007 | Missing `email` | `422` with field details |
| QA-AUTH-008 | Missing `password` | `422` with field details |
| QA-AUTH-009 | Invalid email format | `422` |
| QA-AUTH-010 | Password shorter than 8 bytes | `422` |
| QA-AUTH-011 | Password longer than 72 bytes | `422` |
| QA-AUTH-012 | Client submits `role: admin` | Registration remains `user`; account is not elevated |
| QA-AUTH-013 | Malformed JSON/XML/YAML | `400` with structured error |
| QA-AUTH-014 | Unsupported Content-Type | `415` |
| QA-AUTH-015 | Unsupported Accept | `406` |
| QA-AUTH-016 | Verify password storage | Database password is bcrypt hash, not plaintext |
| QA-AUTH-017 | Verify no secret in response/log | JWT secret and password never appear |

### 3.2 POST `/login`

Request body:

```json
{
  "email": "qa-unique@example.test",
  "password": "qa-password-123"
}
```

| ID | Test | Expected result |
|---|---|---|
| QA-AUTH-018 | Valid user login | `200`; bearer token; user role |
| QA-AUTH-019 | Valid admin login | `200`; bearer token; admin role |
| QA-AUTH-020 | Invalid email | `401` generic unauthorized error |
| QA-AUTH-021 | Invalid password | `401` generic unauthorized error |
| QA-AUTH-022 | Missing email/password | `422` field details |
| QA-AUTH-023 | Wrong email casing | Login works consistently if email normalization is intentional |
| QA-AUTH-024 | JSON/XML/YAML valid login | Each representation works |
| QA-AUTH-025 | Malformed request body | `400` |
| QA-AUTH-026 | Unsupported Content-Type | `415` |
| QA-AUTH-027 | Verify token claims | Issuer, subject, role, issue time, and expiry are present |
| QA-AUTH-028 | Verify password exposure | Password and hash are absent from the response |

### 3.3 POST `/token`

| ID | Test | Expected result |
|---|---|---|
| QA-AUTH-029 | Valid credentials | `200`; same contract as `/login` |
| QA-AUTH-030 | Invalid credentials | `401` |
| QA-AUTH-031 | Missing credentials | `422` |
| QA-AUTH-032 | JSON/XML/YAML | JSON, XML, and YAML processing work consistently |

### 3.4 GET `/me`

| ID | Test | Expected result |
|---|---|---|
| QA-AUTH-033 | No Authorization header | `401` |
| QA-AUTH-034 | Malformed Authorization header | `401` |
| QA-AUTH-035 | Invalid token | `401` |
| QA-AUTH-036 | Expired token | `401` |
| QA-AUTH-037 | Token for deleted/unknown user | `401` |
| QA-AUTH-038 | Valid user token | `200`; current database account |
| QA-AUTH-039 | Valid admin token | `200`; current admin account |
| QA-AUTH-040 | Spoofed `X-User-*` headers | Database identity wins; headers do not alter identity |
| QA-AUTH-041 | Role changed after token issuance | Middleware reloads database role and rejects mismatched/stale role |
| QA-AUTH-042 | XML/YAML Accept | Account response uses requested representation |

## 4. Artwork Routes

### 4.1 GET `/artworks`

| ID | Test | Expected result |
|---|---|---|
| QA-AW-001 | Empty database/filter collection | `200`; empty `data`; correct totals/links |
| QA-AW-002 | Populated collection | `200`; records include IDs, fields, museum/artist references, and tags |
| QA-AW-003 | Default pagination | `200`; default page 1 and limit 20 |
| QA-AW-004 | `page=1&limit=5` | `200`; exactly 5 records where available |
| QA-AW-005 | Request beyond last page | `200`; empty `data`; page metadata remains consistent |
| QA-AW-006 | Filter `period` | Only matching period |
| QA-AW-007 | Filter `title` partial text | Case-insensitive partial title match |
| QA-AW-008 | Filter `year_min` | Only artwork years greater/equal |
| QA-AW-009 | Filter `year_max` | Only artwork years lower/equal |
| QA-AW-010 | Combine filters | Only rows satisfying every filter |
| QA-AW-011 | Sort `id/title/year/period` in ascending order | Rows sorted ascending with ID tie-breaker |
| QA-AW-012 | Sort each supported field descending | Rows sorted descending |
| QA-AW-013 | Unsupported sort | `400` structured validation |
| QA-AW-014 | Unsupported order | `400` structured validation |
| QA-AW-015 | `page=0` or negative page | `400` |
| QA-AW-016 | `limit=0`, over 100, or non-integer | `400` |
| QA-AW-017 | Year outside -3000/current year | `400` |
| QA-AW-018 | `year_min > year_max` | `400` range details |
| QA-AW-019 | Filter title over 255 characters | `400` |
| QA-AW-020 | Stable ordering repeated request | Same order for same parameters |
| QA-AW-021 | JSON/XML/YAML response | `200`; matching representation and pagination metadata |
| QA-AW-022 | Unsupported Accept | `406` |
| QA-AW-023 | Verify pagination links | First/prev/next/last match the same query and page |

### 4.2 POST `/artworks`

Valid body:

```json
{
  "title": "QA Painting",
  "creationYear": 1900,
  "medium": "Oil on canvas",
  "period": "QA Period",
  "dimensions": "50 x 60 cm",
  "artistId": 1,
  "museumId": 1
}
```

| ID | Test | Expected result |
|---|---|---|
| QA-AW-024 | Valid admin JSON request | `201`; created row; Location header |
| QA-AW-025 | Valid admin XML request | `201`; matching XML response |
| QA-AW-026 | Valid admin YAML request | `201`; matching YAML response |
| QA-AW-027 | Valid regular-user token | `403` |
| QA-AW-028 | Missing credentials | `401` |
| QA-AW-029 | Invalid/expired bearer token | `401` |
| QA-AW-030 | Missing title | `422` |
| QA-AW-031 | Missing creation year | `422` |
| QA-AW-032 | Missing artist ID | `422` |
| QA-AW-033 | Title over 255 characters | `422` |
| QA-AW-034 | Wrong title/medium/period field types | `422` |
| QA-AW-035 | Creation year outside allowed range | `422` |
| QA-AW-036 | Creation year in the future | `422` |
| QA-AW-037 | Invalid/missing artist foreign key | `422` before mutation |
| QA-AW-038 | Invalid/missing museum foreign key | `422` before mutation |
| QA-AW-039 | Museum ID omitted/null | Artwork is created with null museum |
| QA-AW-040 | Optional medium/period/dimensions omitted | Null values persisted |
| QA-AW-041 | Malformed JSON/XML/YAML | `400`; no row created |
| QA-AW-042 | Unsupported Content-Type | `415` |
| QA-AW-043 | Unsupported Accept | `406` |
| QA-AW-044 | Verify persisted database row | Exact fields and foreign keys match |
| QA-AW-045 | Verify creation response | ID, fields, tags, and Location point to the same record |

### 4.3 GET `/artworks/{id}`

| ID | Test | Expected result |
|---|---|---|
| QA-AW-046 | Existing ID | `200`; complete stored artwork |
| QA-AW-047 | Numeric missing ID | `404` structured error |
| QA-AW-048 | ID zero/negative/text/overflow | `400` invalid ID |
| QA-AW-049 | JSON/XML/YAML response | Requested representation |
| QA-AW-050 | Unsupported Accept | `406` |

### 4.4 PUT `/artworks/{id}`

Use the complete replacement body:

```json
{
  "title": "QA Painting Updated",
  "creationYear": 1901,
  "medium": null,
  "period": null,
  "dimensions": null,
  "artistId": 1,
  "museumId": null
}
```

| ID | Test | Expected result |
|---|---|---|
| QA-AW-051 | Valid admin update | `200`; every supplied field persists |
| QA-AW-052 | Omitted optional fields | Optional fields are nulled |
| QA-AW-053 | Regular user | `403` |
| QA-AW-054 | Missing credentials | `401` |
| QA-AW-055 | Missing artwork ID | `404` |
| QA-AW-056 | Invalid ID | `400` |
| QA-AW-057 | Missing/invalid required fields | `422` |
| QA-AW-058 | Invalid artist/museum foreign key | `422`; no partial update |
| QA-AW-059 | Malformed body | `400`; database unchanged |
| QA-AW-060 | Unsupported Content-Type/Accept | `415/406` |
| QA-AW-061 | Verify database state | Updated row reflects only the valid replacement |

### 4.5 DELETE `/artworks/{id}`

| ID | Test | Expected result |
|---|---|---|
| QA-AW-062 | Valid admin delete | `204`; no response body |
| QA-AW-063 | Regular user | `403` |
| QA-AW-064 | Missing credentials | `401` |
| QA-AW-065 | Missing artwork ID | `404` |
| QA-AW-066 | Invalid ID | `400` |
| QA-AW-067 | Verify database state | Artwork and cascaded join records are removed |
| QA-AW-068 | Related collection-artwork rows | Cascade behavior matches the schema |

### 4.6 GET `/artworks/{id}/external`

| ID | Test | Expected result |
|---|---|---|
| QA-AW-069 | Existing artwork, upstream match | `200`; local artwork and external status `ok` |
| QA-AW-070 | Existing artwork, upstream no match | `200`; `external: null`, `externalStatus: not_found` |
| QA-AW-071 | Existing artwork, upstream unavailable | `200`; `external: null`, `externalStatus: unavailable` |
| QA-AW-072 | Existing artwork, HTTP 429/quota | `200`; unavailable fallback; no retry leak |
| QA-AW-073 | Missing local artwork | `404`; upstream is not called |
| QA-AW-074 | Invalid artwork ID | `400` |
| QA-AW-075 | Malformed/unexpected upstream JSON | `unavailable`, no crash or implementation details |
| QA-AW-076 | JSON/XML/YAML Accept | Composite route negotiates correctly |

## 5. Artist Routes

### 5.1 GET `/artists`

| ID | Test | Expected result |
|---|---|---|
| QA-AR-001 | Populated/empty collection | `200`; correct data and pagination |
| QA-AR-002 | Filter `name` partial text | Case-insensitive name match |
| QA-AR-003 | Filter `nationality` | Exact/implemented partial matching |
| QA-AR-004 | Filter `birthYear_min/max` | Correct year range |
| QA-AR-005 | Reversed birth year range | `400` range details |
| QA-AR-006 | Sort `id/name/birthYear/deathYear/nationality` | Correct ascending/descending sort |
| QA-AR-007 | Invalid sort/order | `400` |
| QA-AR-008 | Invalid page/limit | `400` |
| QA-AR-009 | Combined filters/sorting/pagination | Correct intersection and metadata |
| QA-AR-010 | JSON/XML/YAML output | Matching representation |
| QA-AR-011 | Unsupported Accept | `406` |

### 5.2 POST `/artists`

```json
{
  "name": "QA Artist",
  "birthYear": 1880,
  "deathYear": 1950,
  "nationality": "Test"
}
```

| ID | Test | Expected result |
|---|---|---|
| QA-AR-012 | Valid admin create | `201`; Location header and database row |
| QA-AR-013 | Regular user | `403` |
| QA-AR-014 | Missing credentials | `401` |
| QA-AR-015 | Missing name | `422` |
| QA-AR-016 | Name over 150 characters | `422` |
| QA-AR-017 | Wrong field types | `422` |
| QA-AR-018 | Birth/death years outside range | `422` |
| QA-AR-019 | Death before birth | `422` |
| QA-AR-020 | Optional fields omitted/null | Correct null values |
| QA-AR-021 | Malformed JSON/XML/YAML | `400`; no row created |
| QA-AR-022 | Unsupported Content-Type/Accept | `415/406` |
| QA-AR-023 | Verify database row | Exact fields persist |

### 5.3 GET `/artists/{id}`

| ID | Test | Expected result |
|---|---|---|
| QA-AR-024 | Existing artist | `200` complete record |
| QA-AR-025 | Missing numeric ID | `404` |
| QA-AR-026 | Invalid ID | `400` |
| QA-AR-027 | JSON/XML/YAML Accept | Matching representation |

### 5.4 PUT `/artists/{id}`

| ID | Test | Expected result |
|---|---|---|
| QA-AR-028 | Valid admin full replacement | `200`; updated row |
| QA-AR-029 | Optional fields omitted | Fields become null |
| QA-AR-030 | Regular user | `403` |
| QA-AR-031 | Missing credentials | `401` |
| QA-AR-032 | Missing artist | `404` |
| QA-AR-033 | Invalid ID/body/years | `400/422` |
| QA-AR-034 | Malformed body | `400`; row unchanged |
| QA-AR-035 | Verify database state | Replacement matches submitted values |

### 5.5 DELETE `/artists/{id}`

| ID | Test | Expected result |
|---|---|---|
| QA-AR-036 | Admin delete artist with no artworks | `204` |
| QA-AR-037 | Admin delete artist with artworks | `409`; artist and artworks remain |
| QA-AR-038 | Regular user | `403` |
| QA-AR-039 | Missing credentials | `401` |
| QA-AR-040 | Missing artist | `404` |
| QA-AR-041 | Invalid ID | `400` |
| QA-AR-042 | Database state after rejection | No artist or artwork deletion |

### 5.6 GET `/artists/{id}/artworks`

| ID | Test | Expected result |
|---|---|---|
| QA-AR-043 | Existing artist, populated list | `200`; paginated artwork summaries |
| QA-AR-044 | Existing artist, empty list | `200`; empty data and correct metadata |
| QA-AR-045 | Missing artist | `404` |
| QA-AR-046 | Invalid artist ID | `400` |
| QA-AR-047 | `id` query parameter attempts to override path | Path ID remains authoritative |
| QA-AR-048 | Invalid `page/limit` | `400` |
| QA-AR-049 | Beyond last page | `200`; correct empty page and links |

### 5.7 GET `/artists/{id}/external`

| ID | Test | Expected result |
|---|---|---|
| QA-AR-050 | Existing artist, upstream match | `200`; artist/artworks and external match |
| QA-AR-051 | Existing artist, upstream no match | `200`; external null/not_found |
| QA-AR-052 | Existing artist, upstream unavailable | `200`; external null/unavailable |
| QA-AR-053 | Missing artist | `404` |
| QA-AR-054 | Invalid artist ID | `400` |
| QA-AR-055 | JSON/XML/YAML Accept | Matching representation |

## 6. Museum Routes

### 6.1 GET `/museums`

| ID | Test | Expected result |
|---|---|---|
| QA-MU-001 | Populated/empty collection | `200`; correct data and pagination |
| QA-MU-002 | Default and custom pagination | Correct page/limit metadata |
| QA-MU-003 | Invalid page/limit | `400` |
| QA-MU-004 | Beyond last page | `200`; correct empty page metadata |
| QA-MU-005 | JSON/XML/YAML output | Matching representation |
| QA-MU-006 | Unsupported Accept | `406` |

### 6.2 POST `/museums`

```json
{
  "name": "QA Museum",
  "city": "QA City",
  "country": "QA Country",
  "website": "https://example.test/qa-museum"
}
```

| ID | Test | Expected result |
|---|---|---|
| QA-MU-007 | Valid admin create | `201`; Location header; database row |
| QA-MU-008 | Regular user | `403` |
| QA-MU-009 | Missing credentials | `401` |
| QA-MU-010 | Missing name/city/country | `422` |
| QA-MU-011 | Field type or length invalid | `422` |
| QA-MU-012 | Website omitted/null | Valid and stored as null |
| QA-MU-013 | Malformed JSON/XML/YAML | `400`; no row created |
| QA-MU-014 | Unsupported Content-Type/Accept | `415/406` |
| QA-MU-015 | Verify database row | Exact values persist |

### 6.3 GET `/museums/{id}`

| ID | Test | Expected result |
|---|---|---|
| QA-MU-016 | Existing museum | `200` |
| QA-MU-017 | Missing numeric ID | `404` |
| QA-MU-018 | Invalid ID | `400` |
| QA-MU-019 | JSON/XML/YAML Accept | Matching representation |

### 6.4 PUT `/museums/{id}`

| ID | Test | Expected result |
|---|---|---|
| QA-MU-020 | Valid admin full replacement | `200`; updated row |
| QA-MU-021 | Website omitted/null | Website becomes null |
| QA-MU-022 | Regular user | `403` |
| QA-MU-023 | Missing credentials | `401` |
| QA-MU-024 | Missing museum | `404` |
| QA-MU-025 | Invalid ID/body | `400/422` |
| QA-MU-026 | Malformed body | `400`; row unchanged |
| QA-MU-027 | Verify database state | Replacement matches submitted values |

### 6.5 DELETE `/museums/{id}`

| ID | Test | Expected result |
|---|---|---|
| QA-MU-028 | Valid admin delete | `204` |
| QA-MU-029 | Regular user | `403` |
| QA-MU-030 | Missing credentials | `401` |
| QA-MU-031 | Missing museum | `404` |
| QA-MU-032 | Invalid ID | `400` |
| QA-MU-033 | Verify related artworks | Referenced artworks have `museumId = null` |

### 6.6 GET `/museums/{id}/artworks`

| ID | Test | Expected result |
|---|---|---|
| QA-MU-034 | Existing museum, populated list | `200`; paginated artwork summaries |
| QA-MU-035 | Existing museum, empty list | `200`; empty data and correct metadata |
| QA-MU-036 | Missing museum | `404` |
| QA-MU-037 | Invalid museum ID | `400` |
| QA-MU-038 | `id` query parameter attempts override | Path ID remains authoritative |
| QA-MU-039 | Invalid page/limit | `400` |
| QA-MU-040 | Beyond last page | `200`; correct empty page |

## 7. Method, Route, and Error Tests

| ID | Test | Expected result |
|---|---|---|
| QA-GLOB-001 | Unknown URL | `404` structured error |
| QA-GLOB-002 | Unsupported method on an existing route | `405` and `Allow` header |
| QA-GLOB-003 | Invalid path ID on all resource routes | `400` details |
| QA-GLOB-004 | Unknown query parameters | Do not alter resource selection unless explicitly allowed |
| QA-GLOB-005 | Custom `X-Request-Id` valid format | Request ID is reused |
| QA-GLOB-006 | Invalid `X-Request-Id` format | Safe generated request ID replaces it |
| QA-GLOB-007 | Request ID in success/error body and header | Header and body match |
| QA-GLOB-008 | `Vary: Accept` on negotiated responses | Header includes or is set with Accept |
| QA-GLOB-009 | 500 or serialization failure | Generic safe 500; no SQL/stack/secret details |
| QA-GLOB-010 | XML DTD/entity request | Rejected safely |
| QA-GLOB-011 | YAML object-tag request | Rejected safely |
| QA-GLOB-012 | XML or YAML repeated fields | Existing representation contract remains consistent |

## 8. Database Integrity Tests

| ID | Test | Expected result |
|---|---|---|
| QA-DB-001 | Duplicate user email | Database/endpoint returns conflict; one row remains |
| QA-DB-002 | Duplicate tag name | Unique constraint rejects duplicate |
| QA-DB-003 | Duplicate artwork-tag pair | Composite key rejects duplicate |
| QA-DB-004 | Duplicate collection-artwork pair | Composite key rejects duplicate |
| QA-DB-005 | Artwork referencing missing artist | Reject and no row |
| QA-DB-006 | Artwork referencing missing museum | Reject or null only according to contract |
| QA-DB-007 | Delete artist referenced by artworks | Reject 409 or documented relationship behavior |
| QA-DB-008 | Delete museum referenced by artworks | Museum deleted and artwork museum IDs become null |
| QA-DB-009 | Delete user with collection rows | Cascade behavior matches schema |
| QA-DB-010 | Delete user created artwork creator link | `created_by` becomes null |
| QA-DB-011 | Verify no write for invalid/validation requests | Database state unchanged |
| QA-DB-012 | Verify transaction commit on successful multi-step workflow | All expected rows remain |
| QA-DB-013 | Force failure after first mutation | Rollback leaves no partial change |
| QA-DB-014 | Concurrent duplicate registration | Exactly one account and one conflict |
| QA-DB-015 | Concurrent duplicate composite-link insert | Exactly one link |
| QA-DB-016 | Concurrent artist/artwork delete-update | No orphan or inconsistent relationship |

## 9. Composite Service Tests

Mocked and real integration tests must be recorded separately.

| ID | Test | Expected result |
|---|---|---|
| QA-CMP-001 | Real upstream match for known artist/artwork | Correct external status/data or documented no-match |
| QA-CMP-002 | Real upstream not-found | `200`, external null, `externalStatus: not_found` |
| QA-CMP-003 | Mocked HTTP 200 success | Correct transformation and image URL rules |
| QA-CMP-004 | Mocked HTTP 404 | `unavailable` or documented upstream status |
| QA-CMP-005 | Mocked timeout/connect failure | `unavailable`; no crash |
| QA-CMP-006 | Mocked malformed JSON | `unavailable`; no secret/internal detail |
| QA-CMP-007 | Mocked unexpected JSON shape | `unavailable`; no crash |
| QA-CMP-008 | Mocked invalid result fields | Invalid values cleaned or result unavailable |
| QA-CMP-009 | Mocked HTTP 429/quota | `unavailable`; no retry loop |
| QA-CMP-010 | Mocked HTTP 500 | `unavailable`; no leak |
| QA-CMP-011 | Verify upstream query parameters | GET, path, `q`, `limit`, `fields`, timeout, and redirect policy |
| QA-CMP-012 | Verify upstream response size limit | Oversized response becomes unavailable |
| QA-CMP-013 | Verify local resource missing | 404 and no upstream call |
| QA-CMP-014 | Verify JSON/XML/YAML composite output | Matching negotiated representation |

## 10. Practical Page/Consumer Tests

If a page or JavaScript/PHP consumer is added, test it separately.

| ID | Test | Expected result |
|---|---|---|
| QA-PC-001 | Page loads against actual API | 200; no console/network fatal errors |
| QA-PC-002 | Collection list workflow | API data renders correctly |
| QA-PC-003 | Detail page workflow | Existing record renders; missing record shows safe error |
| QA-PC-004 | Auth login workflow | Token is saved and used on protected calls |
| QA-PC-005 | Expired token workflow | User is prompted or signed out safely |
| QA-PC-006 | Admin mutation workflow | Only admins can complete mutations |
| QA-PC-007 | Composite enrichment workflow | External unavailable state does not break the page |
| QA-PC-008 | Token/session storage | Secret token is not written to DOM, URL, or logs |

## 11. Evidence to Record

For each executed test, save:

- Test ID and route
- HTTP method and request URL
- Request headers
- Request body
- Expected status and body
- Actual status and body
- `Content-Type`
- `X-Request-Id`
- Database verification/query
- PASS, FAIL, BLOCKED, or NOT TESTED
- Defect ID for failures
- Screenshot or response export where useful
- Reproduction instructions
