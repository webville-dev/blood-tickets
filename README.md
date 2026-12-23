# Blood tickets

A ticketing API in [Blood](https://github.com/anomalyco/blood) 0.0.19, to see how its HTTP routing works. Its contract is complete, but it answers with made-up data: nothing you send is saved, and no route checks your token or permissions yet.

```sh
blood run blood_tickets.main     # http://localhost:8080/api/docs
blood check && blood lint && blood test
```

You are always user 1 (`tariro@example.com`, password `correct horse battery`), who owns org 1 and is a member of org 2. `dummy.blood` has the tokens that work for emailed links and invitations.

## Layout

| Folder | What's in it |
|---|---|
| `apps/blood-tickets` | The API |
| [`pkg/openapi`](pkg/openapi/README.md) | Describes an API as OpenAPI 3.1 while it compiles |
| [`pkg/swagger_ui`](pkg/swagger_ui/README.md) | The page to read and try an API |
| [`pkg/validate`](pkg/validate/README.md) | Checks request bodies with rules written on their fields |

Each feature has its own folder in `apps/blood-tickets`:

| File | What's in it |
|---|---|
| `model.blood` | The types it takes and returns |
| `routes.blood` | Its paths, as a `service` |
| `handlers.blood` | What each route does, as a `layer` |
| `data.blood` | Its made-up rows and lookups, to be replaced by queries |
| `scope.blood` | Which org, project or ticket the URL names, for features mounted under it |

`server` isn't a feature. It holds the settings and the request log.

Each folder is also a namespace: files in `teams` start with `namespace blood_tickets.teams`, and other features write `blood_tickets.teams.find(org, team)`. Every feature uses the same names, `Api` for its routes, `Live` for its handlers, and `Current` for what the URL names. `rules.blood` holds the validation rules more than one feature uses, and `paging` splits lists into pages. Mark anything other features shouldn't call `priv`.

## Running it

`HOST` and `PORT` come from the environment, then `.env`, then the defaults in `.env.example`. A wrong value stops it from starting.

**Logs** go to stderr: readable lines in a terminal, JSON anywhere else. Each request has a line when it starts and one when it is answered, with the same `trace_id`, which is also the answer's `X-Request-Id`. Queries, headers and bodies are never logged. Neither are health checks, or requests `http` refuses before a route sees them, such as a body over 1 MB (413).

**Stopping** it with Ctrl+C or `SIGTERM` lets the requests it is answering finish, for up to five seconds.

**Crashes** stop the whole server, since Blood can't recover from one: an overflow or a division by zero in any route ends every request. Whatever runs it must start it again when it exits. The last request in the log without an end is the one that did it.

`GET /api/health` answers `ok`. It isn't in the API's document.

## The contract

`/api/docs` is a page to read and try every route, and `/api/docs/openapi.json` is the document behind it, with names such as `teams.list`: the feature, then the function. What holds everywhere:

- **Names:** JSON fields and query values are camelCase. Values such as `in_progress` are snake_case, and roles are capitals.
- **Lists:** `?page=2&perPage=20`, up to 100 at a time, answered as `{ items, page, perPage, total }`.
- **Updates:** leaving a field out keeps it, and `null` clears it. A field that can't be empty refuses `null`.
- **People:** a ticket's `assignee` and a comment's `author` come with their name and avatar, not only an ID.

| Status | When |
|---|---|
| 400 | A query value is wrong |
| 401 | No login, or a wrong password |
| 403 | You're in the org, but may not do this |
| 404 | It doesn't exist, or it's in an org you aren't in |
| 409 | It clashes with how things are now: the last owner, an archived project, a team that still has projects |
| 410 | An emailed link or invitation no longer works |
| 422 | Something in the body is wrong, field by field. This includes a slug, key or email that is taken |

All under `/api`:

| Path | Methods |
|---|---|
| `/auth/sign-up`, `/auth/login`, `/auth/logout` | POST |
| `/auth/password/forgot`, `/auth/password/reset` | POST |
| `/auth/email/verify`, `/auth/email/resend` | POST |
| `/me` | GET, PATCH |
| `/me/password` | PUT |
| `/invitations/preview`, `/invitations/accept` | POST |
| `/roles`, `/permissions` | GET |
| `/orgs` | GET, POST |
| `/orgs/{org}` | GET, PATCH, DELETE |
| `/orgs/{org}/tickets` | GET: search every project |
| `/orgs/{org}/members` | GET |
| `/orgs/{org}/members/{user}` | PATCH, DELETE |
| `/orgs/{org}/invitations` | GET, POST |
| `/orgs/{org}/invitations/{invitation}` | DELETE |
| `/orgs/{org}/invitations/{invitation}/resend` | POST |
| `/orgs/{org}/teams` | GET, POST |
| `/orgs/{org}/teams/{team}` | GET, PATCH, DELETE |
| `/orgs/{org}/teams/{team}/members` | GET |
| `/orgs/{org}/teams/{team}/members/{user}` | PUT, DELETE |
| `/orgs/{org}/projects` | GET, POST |
| `/orgs/{org}/projects/{project}` | GET, PATCH, DELETE |
| `/orgs/{org}/projects/{project}/archive`, `…/unarchive` | POST |
| `…/{project}/tickets` | GET, POST |
| `…/{project}/tickets/{number}` | GET, PATCH, DELETE |
| `…/tickets/{number}/history` | GET |
| `…/tickets/{number}/comments` | GET, POST |
| `…/tickets/{number}/comments/{comment}` | PATCH, DELETE |
