This is a Blood workspace: `workspace.blood` lists the packages in `apps/` and `pkg/`, each with its own `package.blood`.
Run `blood guide` for syntax/laws, `blood guide std` for typed stdlib signatures, and `blood guide list` for all topics.
Run `blood check` and `blood test` after edits (both auto-sync disk). `blood check` doesn't compute constants, so only a build or a test catches a mistake in the OpenAPI document.
Never edit a migration in `apps/blood-tickets/database/migrations.blood` that is committed: add one to the end. There are no down migrations.
A handler doesn't open its own transaction: `server/requests.blood` gives every request that isn't a GET one, and undoes it when the answer is an error.
Logins, org membership and permissions are checked in `server/guard.blood`, before any handler. A new route needs a login unless it says `public: true`: give it `@openapi.operation(permission: ..)` when it is in an org, and add it to the list in `guard_tests.blood` when it is public.
