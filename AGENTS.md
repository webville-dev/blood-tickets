This is a Blood workspace: `workspace.blood` lists the packages in `apps/` and `pkg/`, each with its own `package.blood`.
Run `blood guide` for syntax/laws, `blood guide std` for typed stdlib signatures, and `blood guide list` for all topics.
Run `blood check` and `blood test` after edits (both auto-sync disk). The OpenAPI document is written when the server starts, so only a test catches a mistake in it before that. Never put it, or anything else that reads the whole API, in a `const`: every edit to a type then rebuilds slowly, and a big API doesn't build at all.
Never edit a migration in `apps/blood-tickets/database/migrations.blood` that is committed: add one to the end. There are no down migrations.
A handler doesn't open its own transaction: `server/requests.blood` gives every request that isn't a GET one, and undoes it when the answer is an error.
`blood_tickets.mail.Mail.send` only saves an email, in the request's transaction. `mail/worker.blood` sends it later on its own thread, because the server answers one request at a time and a mail server can take a minute. Never talk to another server from a handler, or inside a transaction.
Labels in `monitoring/metrics.blood` must have few possible values, because each one is kept for as long as the server runs. Never put a path, an ID or an email address in one.
Logins, org membership and permissions are checked in `server/guard.blood`, before any handler. A new route needs a login unless it says `public: true`: give it `@openapi.operation(permission: ..)` when it is in an org, and add it to the list in `guard_tests.blood` when it is public.
Every POST that needs a login can be repeated with an `Idempotency-Key` (`server/retries.blood`): a new one gets this without doing anything.
