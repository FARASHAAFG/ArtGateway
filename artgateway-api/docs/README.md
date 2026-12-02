# Authentication

Configure `JWT_SECRET` in the API server environment before using authentication. Use a
cryptographically random value of at least 32 characters (for example, generate one with
`bin2hex(random_bytes(32))`). Do not commit the value to source control.

## Accounts

- `POST /register` creates a regular user and returns a bearer token.
- `POST /login` (or its `POST /token` alias) authenticates either a user or an admin by
  email and password.
- `GET /me` returns the account associated with the bearer token.
- Public read endpoints remain open. Creating, updating, or deleting artworks, artists, and
  museums requires an admin token.

## Authorization policy

| Caller | Permissions |
| --- | --- |
| Anonymous | Public GET routes, registration, and login/token issuance |
| `user` | The anonymous permissions plus `GET /me`; cannot create, update, or delete catalog records |
| `admin` | Public reads plus create, update, and delete operations for artists, artworks, and museums |

Registration ignores any submitted role and always creates a regular user. The API does not
trust identity or role headers; protected requests use the
JWT subject and role, then reload the account and confirm its current database role.

Artists, artworks, and museums are shared public catalog resources. Although the schema
contains `artworks.created_by` and user-owned collection fields, current catalog routes do
not define per-record ownership rules, and collection endpoints are not implemented.
No object-level ownership restrictions are applied to catalog records.

### Provisioning an administrator

There is deliberately no public administrator-registration endpoint. Create the account
through `POST /register` (it receives only the `user` role), verify its identity, then have
a trusted database administrator promote that exact account. For example, using a
parameterized statement in an administrative SQL client:

```sql
UPDATE users SET role = 'admin' WHERE email = ?;
```

Bind the verified account email as the parameter, verify exactly one row was changed, and
then have the administrator sign in through `/login`. Do not grant the application’s
runtime database account privileges beyond those required by the API, and do not set roles
from request payloads.

Passwords are limited to 72 bytes because the current PHP `PASSWORD_DEFAULT` algorithm
uses bcrypt, which otherwise silently ignores bytes after that limit. Registration also
requires at least 8 bytes.

## Request examples

Register:

```http
POST /register
Content-Type: application/json

{"full_name":"Alex Rivera","email":"alex@example.com","password":"correct-horse-42"}
```

Use the returned `access_token` on protected requests:

```http
Authorization: Bearer <access_token>
```

Tokens expire after one hour. This API uses stateless bearer tokens and has no server-side
logout endpoint; discard the token on the client and sign in again after it expires.

## Step-by-step: get and use a token

1. Make sure the API server has a stable `JWT_SECRET` of at least 32 characters. Keep it
   on the server only; do not put it in Postman. Changing this secret invalidates tokens
   that were issued with the previous secret.
2. In Postman, create an environment and set `baseUrl` to the server root. For local
   Wampoon this is `http://localhost/ArtGateway/artgateway-api`; for Docker it is
   `http://localhost:8080`.
3. Send `POST {{baseUrl}}/register` with `Content-Type: application/json` and
   `Accept: application/json`:

   ```json
   {
     "full_name": "Postman Test User",
     "email": "choose-a-unique-address@example.test",
     "password": "a-test-password-123"
   }
   ```

   A successful response is `201 Created`. It contains `access_token`, `token_type`,
   `expires_in`, and `user`. Registration always assigns the `user` role. Save the
   returned token in Postman's environment, for example in the request's **Tests** tab:

   ```javascript
   pm.test("Registration succeeded", function () {
     pm.response.to.have.status(201);
   });
   pm.environment.set("userToken", pm.response.json().access_token);
   ```

4. Send `GET {{baseUrl}}/me`. In Postman's **Authorization** tab choose **Bearer Token**
   and set the token field to `{{userToken}}`. Postman sends
   `Authorization: Bearer <token>`. A successful response is `200` with the account in
   `user`.
5. To sign in again later, send `POST {{baseUrl}}/login` with the same email and password.
   The response is `200` and contains a fresh `access_token`. `POST /token` is an alias.
   Save the new token and use it in the same Bearer Token field.

Treat the token like a password: anyone holding it can act as that account until it expires.
It is a signed JWT, not encrypted data. It contains an account ID (`sub`), role, issuer,
issue time, and expiration time; do not share it or paste it into public logs or screenshots.

## How token authorization works

The API signs tokens with HS256 using the server's `JWT_SECRET`. Tokens expire after
`expires_in` seconds (currently 3600). On a protected request the API verifies the
signature, issuer, and expiry, reloads the account from MariaDB, and checks that the
token's role still matches the account's stored role. `GET /me` accepts either a `user`
or `admin` token. Catalog create/update/delete requests require an `admin` token.

To test admin access, use an already-provisioned admin account, or have a trusted database
administrator promote a verified test account as described above. Then sign in again and
save that login response as `adminToken`. Use `{{adminToken}}` as the Bearer Token for
catalog mutations. A regular `userToken` should get `403 Forbidden` on those requests.
There is no public endpoint that upgrades an account to admin.

## Running token tests

Run these commands from the `artgateway-api` directory:

```powershell
.\composer.bat test:unit
```

The unit tests do not need MariaDB. `AuthControllerTest` tests token issuance and
credential validation with a mocked user model; `AuthenticationTest` tests JWT signing,
decoding, expiry, and authorization middleware with mocked users. These use test-only
secrets and do not test a live database or production `JWT_SECRET`.

The endpoint integration tests run the actual Slim application and require the dedicated
MariaDB test service. They cover registration, stored password hashes, login, `/me`,
duplicate registration, and public-route access. Start only the isolated test database,
run the integration suite, then stop it:

```powershell
docker compose -f docker-compose.test.yml up -d --wait test-db
.\composer.bat test:integration
docker compose -f docker-compose.test.yml down
```

These tests use `config/settings.test.php`, a test-only signing secret, and a guarded
database marker at `127.0.0.1:3307`; they refuse to run against the normal development
database. If the test database is unavailable, the auth integration tests are reported as
**skipped**, not passed. In the current check, all 14 token unit tests passed (51
assertions), while all 6 auth endpoint integration tests skipped because the isolated
MariaDB service was unavailable.

## Common token test failures

- **500 when registering or logging in:** configure `JWT_SECRET` on the API server. It
  must be at least 32 characters; restart the server after changing its environment.
- **401 from `/me`:** check that Postman sends the returned `access_token` as a Bearer
  token, that it has not expired, and that the server is still using the same secret.
- **403 from a catalog mutation:** the token is valid but belongs to a regular user. Use
  an admin account and sign in again after its database role is promoted.
- **409 during registration:** that email already exists. Use a new email for the test.
- **Integration tests show `Skipped`:** start the dedicated test database with the command
  above. Do not change the test DB settings to point to a normal development database.
