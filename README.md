# Blood tickets

A ticketing API in [Blood](https://github.com/anomalyco/blood) 0.0.25, to see how its HTTP routing works. What you send is saved in a SQLite file. Emails go through your mail server, or are shown in the terminal when there isn't one.

```sh
blood run blood_tickets.main -- seed     # once, to fill tickets.db with made-up data
blood run blood_tickets.main             # http://localhost:8080/api/docs
blood check && blood lint && blood test
```

Log in as `tariro@example.com`, who owns org 1 and is a member of org 2, `sam@example.com`, an admin of org 1 who owns org 2, or `lena@example.com`, a member of org 1. Everyone's password is `correct horse battery`, and `invitation-token` opens the invitation to `kofi@example.com`. Delete `tickets.db` to start over.

## Layout

| Folder | What's in it |
|---|---|
| `apps/blood-tickets` | The API |
| [`pkg/openapi`](pkg/openapi/README.md) | Describes an API as OpenAPI 3.1, from its types and routes |
| [`pkg/smtp`](pkg/smtp/README.md) | Sends email through an SMTP server |
| [`pkg/swagger_ui`](pkg/swagger_ui/README.md) | The page to read and try an API |
| [`pkg/validate`](pkg/validate/README.md) | Checks request bodies with rules written on their fields |

Each feature has its own folder in `apps/blood-tickets`:

| File | What's in it |
|---|---|
| `model.blood` | The types it takes and returns |
| `routes.blood` | Its paths, as a `service` |
| `handlers.blood` | What each route does, as a `layer` |
| `data.blood` | Its queries |
| `emails.blood` | What its emails say, for features that send any |
| `scope.blood` | Which org, project or ticket the URL names, for features mounted under it |

These aren't features: `database` has the tables and runs queries, `server` has the settings and what surrounds every request, `secrets` hashes passwords and tokens, `clock` writes times, `limits` counts tries, `mail` writes, saves and sends emails, and `monitoring` counts what the server does.

Each folder is also a namespace: files in `teams` start with `namespace blood_tickets.teams`, and other features write `blood_tickets.teams.find(org, team)`. Every feature uses the same names, `Api` for its routes, `Live` for its handlers, and `Current` for what the URL names. `rules.blood` holds the validation rules more than one feature uses, and `paging` splits lists into pages. Mark anything other features shouldn't call `priv`.

An email is a `blood_tickets.mail.Message`: a subject and a list of `.Text`, `.Code`, `.Button` and `.Small` parts. Its plain text and its HTML are both made from that, and the look of every email is in `mail/message.blood`.

## Running it

Settings come from the environment, then `.env`, then the defaults. `.env.example` explains each one. A wrong value stops it from starting.

**Logs** go to stderr: readable lines in a terminal, JSON anywhere else. Each request has a line when it starts and one when it is answered, with the same `trace_id`, which is also the answer's `X-Request-Id`. Queries, headers and bodies are never logged. Neither are health checks, or requests `http` refuses before a route sees them, such as a body over 1 MB (413).

**Stopping** it with Ctrl+C or `SIGTERM` lets the requests it is answering finish, for up to five seconds, and then the email it is sending, for up to three.

**Crashes** stop the whole server, since Blood can't recover from one: an overflow or a division by zero in any route ends every request. Whatever runs it must start it again when it exits. The last request in the log without an end is the one that did it.

`GET /api/health` answers `ok` while the server is up. `GET /api/ready` does too, but only when the database works. Neither is in the API's document.

**`GET /metrics`** has numbers for [Prometheus](https://prometheus.io) to collect. Set `METRICS_TOKEN` to turn it on. It shows how much the API is used, so it answers 401 to anyone without that token:

```yaml
scrape_configs:
  - job_name: tickets
    authorization: { credentials: <METRICS_TOKEN> }
    static_configs: [{ targets: ["localhost:8080"] }]
```

| Metric | What it says |
|---|---|
| `http_requests_total` | Requests answered, by `method`, `route` and `status` |
| `http_request_duration_seconds` | How long they took, by `method` and `route`. Time spent waiting for another request to finish isn't in it |
| `emails_sent_total` | Emails the mail server took |
| `emails_failed_total` | Tries that failed, of emails that will be tried again |
| `emails_given_up_total` | Emails that won't be tried again |
| `emails_waiting` | Emails still to be sent. It is `NaN` when the database can't say |
| `process_start_time_seconds` | When the server started, which shows restarts after a crash |

A `route` is a pattern such as `/api/orgs/{org}`, and `none` when nothing matched. The counts start again with the server, which Prometheus expects. Requests that `http` refuses before a route sees them aren't counted.

## The database

It is SQLite, through Blood's own `sql.sqlite`, which is written in Blood and keeps SQLite's file format. `sqlite3 tickets.db` opens it.

**Changing a table** takes a new migration at the end of `database/migrations.blood`. The server runs the ones a database doesn't have yet when it starts. There are no down migrations: undo one with another. The server won't start if a migration was edited after it ran.

**Each request that changes something is one transaction.** When the answer is an error, nothing it did is kept, so a handler can write first and refuse later. Only one runs at a time, which is why checking that a slug is free and then using it is safe.

**The tables hold the rules too:** one account per email, one org per slug, one project per key in an org, a project's team in the same org, and only org members on its teams. Deleting an org deletes everything in it.

**When a query fails**, the reason is logged with the query, but not its values, and the answer is 500. It is 503 when another program held the file for over two seconds.

**One request is answered at a time**, queries included. In a release build most take under a millisecond, checking a password takes 10 to 20 ms, and listing an org with 20,000 tickets takes 50 ms. Run one server for each database file.

## Sending emails

A request doesn't wait for the mail server. It saves its emails in the `emails` table, in the same transaction as everything else it does, so there is never an email about something that didn't happen. A second thread looks there every second and sends them one by one (`mail/worker.blood`).

- **When it doesn't work**, the email is tried again after 30 seconds, then after twice as long each time, up to an hour. This goes on until the token in it stops working. A server that is down or refuses the login is no reason to give up on an email, so fix the settings and start the API again.
- **It isn't tried again** when the server refuses the address or the email for good, or when the connection drops after all of it was sent. It may have arrived then. The log says so, as an error.
- **If the API is killed while sending one**, that email is sent again later, so it can arrive twice.
- **A sent email is deleted.** Until then its token is in the database as plain text, where every other token is only a hash.

Without `SMTP_HOST` the same thread shows emails in the terminal. When the log goes anywhere else, it only says that one wasn't sent, since anyone with its token could log in.

## Who may do what

`server/guard.blood` checks each request before its handler runs, from what the route says about itself:

- **A login**, unless the route says `public: true`. Send the token from `/api/auth/login` as `Authorization: Bearer <token>`. In the docs page, paste it under Authorize.
- **Being in the org**, for everything under `/orgs/{org}`. To anyone else it answers 404.
- **The permission** in the route's `@openapi.operation(permission: ..)`, which your role in that org must have. `GET /api/roles` lists what each role may do.

Handlers check what depends on the data, such as whether a comment is yours. They ask `blood_tickets.users.Me` who is asking.

A login lasts 30 days. Logging out ends it at once, changing your password ends your other ones, and choosing a new one by email ends them all.

Anyone can leave an org with `DELETE /orgs/{org}/members/me`, unless they are its last owner.

## Sending a request again

When the connection drops before an answer arrives, the client can't tell whether its ticket was created. Give each POST a random `Idempotency-Key`, and sending it again with the same key is safe:

```sh
curl -X POST localhost:8080/api/orgs/1/projects/1/tickets \
  -H "Authorization: Bearer $TOKEN" -H "Idempotency-Key: $(uuidgen)" -d '{"title":"Slow search"}'
```

- **The second time**, nothing is done and no email is sent. The answer is the first one again, with `Idempotent-Replayed: true`.
- **The same key with another path or body** is a mistake in the client, answered with 422.
- **An error isn't kept**, so a request that was refused can be put right and sent again with its key.
- **Keys last a day**, and are yours alone: someone else can use the same one.

The answer is saved in the same transaction as what the request did, in `server/retries.blood`, so there is never one without the other. Logins and permissions are checked first, so nobody can read an old answer from an org they have left.

The header does nothing on routes that don't need a login, such as signing up, since their answers could then be read by guessing a key. It does nothing on PUT, PATCH and DELETE either: repeating one changes nothing more, though its answer can differ, such as 404 for something already deleted.

## Limits

| What | Limit for each account | After that |
|---|---|---|
| Wrong passwords, at login or when changing it | Ten in a row, then one a minute | 429, even for the right password |
| Emails to choose a new password | Three, then one every 20 minutes | 204, but nothing is sent: the last link still works |
| Sending the verification email again | Three, then one every 20 minutes | 429 |

A 429 has a `Retry-After` header with the seconds to wait. The right password or choosing a new one starts the first count again. Logins that are already open keep working.

`blood_tickets.limits.Limits` keeps the counts in memory, so restarting the server clears them.

**Someone can lock an account out of logging in** by guessing its password over and over. Telling them from the owner takes their IP address, which `http` doesn't give to a route. For the same reason nothing here stops one machine from sending too much, such as thousands of sign-ups. Limit requests per IP address in the proxy in front of it, such as nginx or Caddy.

## The contract

`/api/docs` is a page to read and try every route, and `/api/docs/openapi.json` is the document behind it, with names such as `teams.list`: the feature, then the function. What holds everywhere:

- **Names:** JSON fields and query values are camelCase. Values such as `in_progress` are snake_case, and roles are capitals.
- **Lists:** `?page=2&perPage=20`, up to 100 at a time, answered as `{ items, page, perPage, total }`.
- **Updates:** leaving a field out keeps it, and `null` clears it. A field that can't be empty refuses `null`.
- **Two people editing a ticket:** send its `version` back with an update. If someone changed one of the same fields since then, the answer is 409 and nothing is saved: read the ticket again and let the person choose. Changes to other fields don't clash. Only a new description must have a `version`, because the history keeps the old value of everything else.
- **People:** a ticket's `assignee` and a comment's `author` come with their name and avatar, not only an ID.

| Status | When |
|---|---|
| 400 | A query value or the `Idempotency-Key` is wrong |
| 401 | No login, one that ended, or a wrong password |
| 403 | You're in the org, but your role or this row doesn't let you do this |
| 404 | It doesn't exist, or it's in an org you aren't in |
| 409 | It clashes with how things are now: the last owner, an archived project, a team that still has projects, a ticket field someone else just changed |
| 410 | An emailed link or invitation no longer works |
| 422 | Something in the body is wrong, field by field. This includes a slug, key or email that is taken, and an `Idempotency-Key` that was sent with another request |
| 429 | Too many tries: wait for as long as `Retry-After` says |
| 500, 503 | The database failed, or was busy |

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
| `/orgs/{org}/members/me` | DELETE: leave |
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

## Licence

[MIT](LICENSE). The Swagger UI files inside `pkg/swagger_ui` keep their own licence, Apache 2.0, which is in [`pkg/swagger_ui/licenses`](pkg/swagger_ui/licenses).
