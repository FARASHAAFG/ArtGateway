# **ArtGateway User Guide**

**Recommended setup: Wampoon/MariaDB with the PHP development server, following the local configuration in the project README.** 

This is the setup the project author used. The repository also contains Docker files, but Docker setup and behavior have not been confirmed; this guide does not recommend or claim that path is verified. Use a disposable database for experiments.

## **1\. Who this service is for**

ArtGateway is a REST API for developers, researchers, and art enthusiasts who need to browse, filter, and integrate artist, artwork, and museum records. It can also combine a local artist or artwork record with matching data from the Art Institute of Chicago API. Administrators can create, update, and delete catalog records after signing in.

The repository does not include a finished web client. Use an HTTP client such as PowerShell, curl.exe, Postman, or another API tool.

## **2\. Prerequisites and versions**

### **Recommended: local PHP/Wampoon setup**

* PHP 8.2 or newer (the minimum declared in composer.json).  
* Wampoon with MariaDB and PHP; the project README does not pin a Wampoon bundle version.  
* The database schema export reports MariaDB 11.8.5 and PHP 8.5.1 at export time; these are file metadata, not minimum versions or a guarantee about your installed Wampoon.  
* Composer and the PHP extensions PDO, PDO MySQL, JSON, cURL, mbstring, and zip.

The Composer lock file fixes the PHP dependency versions. The package constraints include Slim 4.15+, and the test suite uses PHPUnit 11 (locked at 11.5.58). Prefer composer install over composer update to install the versions in the lock file.

## **3\. Install and configure**

### **Wampoon and PHP development server**

1. Start MariaDB from the Wampoon control panel.  
2. Copy artgateway-api\\config\\env.example.php to artgateway-api\\config\\env.php. Both the example and generated env.php are excluded from source control.  
3. Create and import the database as described in [Database initialization](https://jellykit.site/tools/markdown-to-pdf/#schema-and-migration-behavior).  
4. Open PowerShell in the artgateway-api directory. Set the database values and JWT\_SECRET in that same PowerShell session so the PHP server launched from it inherits them. This follows the local configuration example in the project README:

```
$env:DB_HOST = 'localhost'
$env:DB_PORT = '3306'
$env:DB_DATABASE = 'artgateway_db'
$env:DB_USERNAME = 'root'
$env:DB_PASSWORD = ''
$env:JWT_SECRET = & 'C:\Wampoon\apps\php\php.exe' -n -r 'echo bin2hex(random_bytes(32));'
$env:APP_ROOT_DIR = 'ArtGateway/artgateway-api'
.\composer.bat install
```

5.   
   Adjust the PHP executable path and database password if your Wampoon installation differs. The empty password is only the example for a local Wampoon root account; do not use it on a shared or production server.  
6. Start the API from the same PowerShell window:

```
.\composer.bat run start
```

7.   
   This starts PHP's built-in development server. Keep the window open while using the API; stop the server with Ctrl+C. The Wampoon MariaDB service is controlled separately from the Wampoon panel.

The README's local composer.bat run start flow is the recommended route. Apache-based access through a Wampoon URL path requires separate document-root/rewrite configuration and is not the workflow shown here.

## **4\. Database initialization, seed data, start/stop, and reset**

### **Schema and migration behavior**

The canonical empty schema is [artgateway\_db\_empty.sql](https://jellykit.site/tools/artgateway-api/data/sql/artgateway_db_empty.sql). There is no automatic migration runner.

For local MariaDB/Wampoon, create an empty artgateway\_db database with utf8mb4\_unicode\_ci collation, then use phpMyAdmin's **Import** tab to import artgateway-api\\data\\sql\\artgateway\_db\_empty.sql once. Do not import it into a populated database: it contains non-idempotent table creation statements.

For schema changes on an existing database, back it up and apply a reviewed migration manually. Do not re-import the initial schema over existing tables.

### **Optional synthetic seed**

The following records are fictional and intended only for a disposable development database. Connect to the artgateway\_db database with an administrative SQL client, run the inserts, and save the generated IDs for later cleanup. Do not run these statements against production or a shared database.

```sql
START TRANSACTION;

INSERT INTO artists (name, birthYear, deathYear, nationality)
VALUES ('Guide Sample Artist', 1980, NULL, 'Fictional');
SET @guide_artist_id = LAST_INSERT_ID();

INSERT INTO museums (name, city, country, website)
VALUES ('Guide Sample Museum', 'Sample City', 'Exampleland', 'https://example.test');
SET @guide_museum_id = LAST_INSERT_ID();

INSERT INTO artworks
  (title, creationYear, medium, period, artistId, museumId)
VALUES
  ('Guide Sample Artwork', 2020, 'Digital media', 'Guide examples',
   @guide_artist_id, @guide_museum_id);
SET @guide_artwork_id = LAST_INSERT_ID();

COMMIT;

SELECT @guide_artist_id, @guide_museum_id, @guide_artwork_id;
```

To clean up before closing the same SQL session, run:

```sql
DELETE FROM artworks WHERE id = @guide_artwork_id;
DELETE FROM museums WHERE id = @guide_museum_id;
DELETE FROM artists WHERE id = @guide_artist_id;
```

If you reconnect, set the three session variables to the numeric IDs saved from the earlier SELECT before running the deletes.

The checked-in test\_data.sql and artgateway\_db\_extra\_sample.sql contain example catalog data; neither is imported by the recommended Wampoon schema procedure. The extra sample dump also contains preloaded user records; do not use it to create accounts for a shared or production environment. The synthetic rows above are a separate, safe-to-identify fixture.

### **Start, stop, and reset Wampoon development**

```
# From artgateway-api, launch the API after setting its environment variables:
.\composer.bat run start
```

Stop the PHP development server with Ctrl+C. Start and stop MariaDB in the Wampoon control panel. Apache is not needed for this PHP development-server workflow.

To reset a disposable local database, back up anything you need, use phpMyAdmin to drop and recreate the empty artgateway\_db database with utf8mb4\_unicode\_ci collation, then import artgateway\_db\_empty.sql again. This permanently deletes the records in that database. Do not do this to a shared or production database. It is a reset, not a migration.

## **5\. Base URL, authentication, and permissions**

Use the base URL for your setup:

| Setup | Base URL |
| ----- | ----- |
| Wampoon MariaDB \+ PHP development server (recommended) | http\://localhost:8080 |
| Wampoon Apache path (not verified; requires separate configuration) | http\://localhost/ArtGateway/artgateway-api |

Authentication requires the server-side JWT\_SECRET configuration. Register with POST /register or sign in with POST /login (the POST /token route is an alias). Passwords must be 8–72 bytes. Tokens expire after one hour. Send a token as Authorization: Bearer \<access\_token\>. Never share or log the token; it is signed but not encrypted.

| Account | Permissions |
| ----- | ----- |
| Anonymous | Public GET routes, registration, and login/token issuance |
| user | Anonymous access plus GET /me; cannot mutate catalog data |
| admin | Public reads plus create, update, and delete for artworks, artists, and museums |

Registration always creates a regular user, even if the request contains a role field. There is no public admin registration route. For isolated development only, create a unique test account through /register, confirm that the address identifies the intended test account, then ask a trusted database administrator to promote that exact account. For example, in the local database:

```sql
UPDATE users SET role = 'admin' WHERE email = 'your-verified-test-address@example.test';
SELECT ROW_COUNT();
```

Confirm exactly one row changed, then sign in again to obtain a token with the current role. Do not promote accounts in a shared or production database as part of this guide. Do not use shared or repository-published credentials; use a new test account in an isolated database.

## **6\. First workflow: register, authenticate, and browse**

The following PowerShell example creates a uniquely named local test account, saves its token in the current terminal session, checks /me, then filters the artwork list. Replace the example password with a private test-only password. Registration creates a regular account and does not grant write access.

```
$baseUrl = 'http://localhost:8080' # Recommended README/Wampoon PHP development-server setup.
$uniqueId = ([guid]::NewGuid()).ToString('N')
$email = "guide-$uniqueId@example.test"
$password = 'replace-with-a-private-test-password'

$registrationBody = @{
    full_name = 'ArtGateway Guide User'
    email = $email
    password = $password
} | ConvertTo-Json

$registration = Invoke-RestMethod `
    -Method Post `
    -Uri "$baseUrl/register" `
    -Headers @{ Accept = 'application/json' } `
    -ContentType 'application/json' `
    -Body $registrationBody

$token = $registration.access_token
$registration | ConvertTo-Json -Depth 6
```

A successful registration returns 201 Created with a response shaped like:

```json
{
  "access_token": "<keep private>",
  "token_type": "Bearer",
  "expires_in": 3600,
  "user": {
    "id": 42,
    "full_name": "ArtGateway Guide User",
    "email": "guide-<unique-id>@example.test",
    "role": "user"
  }
}
```

Confirm the account associated with the token:

```
Invoke-RestMethod `
    -Method Get `
    -Uri "$baseUrl/me" `
    -Headers @{
        Accept = 'application/json'
        Authorization = "Bearer $token"
    } | ConvertTo-Json -Depth 6
```

The /me response is shaped like:

```json
{
  "user": {
    "id": 42,
    "full_name": "ArtGateway Guide User",
    "email": "guide-<unique-id>@example.test",
    "role": "user"
  }
}
```

Then browse artwork. This read endpoint is public; this example demonstrates partial, case-insensitive title matching plus pagination and sorting:

```
Invoke-RestMethod `
    -Method Get `
    -Uri "$baseUrl/artworks?title=poppies&limit=5&page=1&sort=title&order=asc" `
    -Headers @{ Accept = 'application/json' } | ConvertTo-Json -Depth 8
```

The successful list response contains data, pagination, and navigation links, for example:

```json
{
  "data": [
    {
      "id": 1,
      "title": "Poppies",
      "creationYear": 1873,
      "artistId": 1,
      "museumId": 1,
      "tags": ["landscape", "flowers"]
    }
  ],
  "pagination": {
    "current_page": 1,
    "per_page": 5,
    "total_items": 1,
    "total_pages": 1
  },
  "links": {
    "first": "<page-1-url>",
    "prev": null,
    "next": null,
    "last": "<page-1-url>"
  }
}
```

For subsequent authenticated requests, add the same Authorization header. Logging in again after token expiry returns a new token:

```
$loginBody = @{ email = $email; password = $password } | ConvertTo-Json
$login = Invoke-RestMethod `
    -Method Post `
    -Uri "$baseUrl/login" `
    -Headers @{ Accept = 'application/json' } `
    -ContentType 'application/json' `
    -Body $loginBody
$token = $login.access_token
```

## **7\. Endpoint and query reference**

The [OpenAPI specification](https://jellykit.site/tools/markdown-to-pdf/openapi.yaml) is the authoritative endpoint reference, including schemas, request/response examples, parameters, and status codes. The main routes are:

| Method and path | Purpose | Access |
| ----- | ----- | ----- |
| GET / | API name, version, resources, and formats | Public |
| POST /register | Create regular account and return token | Public |
| POST /login, POST /token | Sign in and return token | Public |
| GET /me | Get current account | Bearer token |
| GET /artworks | List/filter/sort/page artworks | Public |
| GET /artworks/{id} | Get artwork | Public |
| POST /artworks | Create artwork | Admin |
| PUT /artworks/{id} | Replace artwork | Admin |
| DELETE /artworks/{id} | Delete artwork | Admin |
| GET /artworks/{id}/external | Add Art Institute of Chicago match/status | Public |
| GET /artists and GET /artists/{id} | List or get artists | Public |
| GET /artists/{id}/artworks | List an artist's artworks | Public |
| GET /artists/{id}/external | Add external artist match/status | Public |
| POST /artists, PUT /artists/{id}, DELETE /artists/{id} | Mutate artists | Admin |
| GET /museums and GET /museums/{id} | List or get museums | Public |
| GET /museums/{id}/artworks | List a museum's artworks | Public |
| POST /museums, PUT /museums/{id}, DELETE /museums/{id} | Mutate museums | Admin |

Artwork list query parameters include:

* page (default 1\) and limit (default 20, maximum 100).  
* sort and order (asc or desc); artwork sort fields include id, title, year, and period.  
* period, partial case-insensitive title, year\_min, and year\_max; year bounds must be valid and year\_min must not exceed year\_max.

Artist lists also support filtering/sorting/pagination. Artist and museum artwork lists and museum lists support pagination. Consult OpenAPI for each route's exact filters, sortable fields, limits, and response fields. Paginated responses include metadata and first/previous/next/last links.

### **Formats**

* Responses default to JSON. Use Accept: application/json, Accept: application/xml, or Accept: application/yaml.  
* Registration, login, and create/update request bodies accept Content-Type: application/json, application/xml, or application/yaml.  
* Send request bodies in the resource's documented shape. XML uses a root element whose children form the object; YAML must be an object/mapping. XML DTDs are rejected and YAML object construction is disabled.  
* An unsupported response format returns 406. Errors use the negotiated format where possible; a 406 response is JSON.

## **8\. Errors, troubleshooting, limits, and known limitations**

Errors use a structured body with status, error, message, optional details, and requestId. The same request ID is returned in X-Request-Id and is used in server logs.

| Status | Meaning and first check |
| ----- | ----- |
| 400 | Malformed request, invalid ID, or invalid query parameter. Check path/query syntax. |
| 401 | Missing/invalid/expired token or invalid credentials. Send a current bearer token or sign in again. |
| 403 | Token is valid but the account is not an admin for this write. |
| 404 | Unknown path or record ID. |
| 405 | Method is not supported on that route; check the Allow header. |
| 406 | Unsupported Accept type; choose JSON, XML, or YAML. |
| 409 | Conflict such as a duplicate account email or a relationship that prevents deletion. |
| 415 | Unsupported request Content-Type; choose JSON, XML, or YAML for supported write endpoints. |
| 422 | Request fields failed validation; inspect details. |
| 500 | Server-side failure. The response intentionally omits internal details; use requestId to find the server log entry. |

Troubleshooting:

* **API does not start:** Confirm Composer dependencies are installed, the required config\\env.php file exists, and the PHP server is launched from the same PowerShell session in which the DB\_\*, JWT\_SECRET, and APP\_ROOT\_DIR variables were set. Confirm port 8080 is available.  
* **Database tables are missing:** Import artgateway-api\\data\\sql\\artgateway\_db\_empty.sql into the empty artgateway\_db database using phpMyAdmin. Re-importing the schema does not update an existing database.  
* **Database connection fails:** Confirm Wampoon MariaDB is running and that DB\_HOST, DB\_PORT, DB\_DATABASE, DB\_USERNAME, and DB\_PASSWORD match its local connection settings.  
* **Registration/login fails with a server error:** Check that JWT\_SECRET is present on the server and at least 32 characters long. Restart the API after changing it.  
* **Protected route returns 401:** Check the Authorization: Bearer ... header, token expiry, and whether the server's JWT\_SECRET changed.  
* **Write returns 403:** A regular user cannot mutate catalog data; use an authorized administrator account.  
* **Registration returns 409:** Choose a new unique email address.  
* **Composite external data is missing:** The API returns local data with external: null and an externalStatus when the external match is missing or unavailable. Check upstream availability and request logs; no API key is required.

The configured Art Institute of Chicago client identifies a limit of 60 requests per minute per IP, a 2-second connect timeout, and a 3-second total request timeout. Upstream timeouts, rate limiting, non-success responses, or malformed data may result in externalStatus: unavailable; the composite route does not provide a guarantee of upstream availability.

Known limitations: there are no collection or user-resource endpoints; artwork tags are read-only through the API; no public admin-registration or self-service role elevation exists; and the repository does not define PHP/JavaScript client consumers for composite routes. There is no automatic database migration system.

## **9\. Automated tests and project support**

Run commands from the artgateway-api directory. Install locked dependencies, then run the suite:

```
.\composer.bat install
.\composer.bat test
```

Run unit tests without MariaDB:

```
.\composer.bat test:unit
```

The full suite includes MariaDB-backed integration tests; without the isolated test database, those tests may be reported as skipped. Unit tests can be run without Docker or MariaDB using test:unit above.

The README also documents a Docker Compose integration-test database. That Docker-backed test path has not been confirmed by the project author. If independently validating it, do not point tests at the normal Wampoon database:

```
docker compose -f docker-compose.test.yml up -d --wait test-db
.\composer.bat test:integration
docker compose -f docker-compose.test.yml down
```

The test database uses a separate port (127.0.0.1:3307), a disposable tmpfs data directory, and a marker check that refuses unrecognized databases. If it is unavailable, integration tests may be skipped. Unit/composite tests use mocked upstream responses; they do not prove that the live Art Institute API is available.

Project documentation:

* [Project setup and test notes](https://jellykit.site/tools/artgateway-api/README.md)  
* [OpenAPI endpoint specification](https://jellykit.site/tools/markdown-to-pdf/openapi.yaml)  
* [Route-based QA test plan](https://jellykit.site/tools/markdown-to-pdf/QA_TEST_PLAN.md)  
* [Authentication details](https://jellykit.site/tools/artgateway-api/docs/README.md)  
* [Final project report](https://jellykit.site/tools/markdown-to-pdf/Final-Report.md)  
* [Docker database initialization notes (unverified)](https://jellykit.site/tools/artgateway-api/docker/init-db/README.md)

