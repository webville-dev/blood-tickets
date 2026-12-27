# openapi

An OpenAPI 3.1 document for a `@derive(http.Api)` service, written from the same types and routes that answer requests.

Add it to `deps` in your `package.blood`, beside `http`:

```blood
Dep { name: "openapi", caps: [.Clock, .Fs, .Net, .Process, .Random, .Scheduler] }
```

```blood
namespace app.teams

@derive(std.Json, openapi.Schema)
pub struct Team {
    id: u64,
    /// What people see in the sidebar.
    name: str,
}

@derive(http.Api, openapi.Operations)
pub service Api {
    @http.get(path: "/", description: "List teams")
    fn list() -> Vec<Team>          // teams.list
}
```

```blood
namespace app

@derive(http.Api, openapi.Operations)
pub service Api {
    @http.mount(path: "/teams")
    @openapi.mount(from: app.teams.Api.operations)
    fn teams(mut r: http.At<app.teams.Api.Http.Routes>) -> http.Response
}

pub fn document() -> str fails { openapi.Mistake } {
    openapi.document(
        openapi.Info { title: "App", version: "1.0.0", bearer: true }, Api.Http.contract(), Api.description(),
    )?
}

test "every route is described once, under its own name" {
    assert openapi.check(Api.Http.contract(), Api.description()) == ""
}
```

Keep the test. A mistake, such as two routes with one name, also makes `document()` fail with an `openapi.Mistake` that says what it is, but only once the server starts.

Call `document()` once, when the server starts, and hand what it returns to the layer that serves it. Don't put it in a `const`. Blood would then write it while compiling: every edit to a type rebuilds slowly, and an API with several hundred types doesn't build at all.

## Serving it

[`swagger_ui`](../swagger_ui/README.md) serves the document with a page to read and try it. To serve only the document, from a `layer Live(document: str): Api`:

```blood
@http.get(path: "/openapi.json", public: true)
@http.headers(if_none_match: "If-None-Match")
@openapi.hidden
fn spec(if_none_match: Option<str>) -> http.Response

fn spec(if_none_match: Option<str>) -> http.Response { openapi.answer(document, if_none_match) }
```

`openapi.answer` lets browsers keep it until it changes. `@openapi.hidden`, on a route or a whole service, leaves it and the types only it uses out of the document.

## Names

| | Usual | Change it with |
|---|---|---|
| Operation | `teams.list`, its feature and function | `@openapi.operation(id: "people.find")` |
| First part, for a whole service | `teams`, its namespace | `@openapi.group(name: "people")` |
| Generic type | `TicketPage` for `Page<Ticket>` | `@openapi.Schema(name: "List")`, which makes it `TicketList` |
| Type | `TeamsNew` for `app.teams.New`; `Team` for `app.teams.Team`, which already says it | `@openapi.Schema(name: "NewTeam")` |

Two routes or types with one name are a mistake, never `list_1`.

## Where the rest comes from

| In the document | Written as |
|---|---|
| Summary, description | `description:` on the route, `///` on it, on types and on fields |
| Path, query, header and cookie values | The function's parameters. An enum needs `@derive(openapi.Param)`, which also makes `http` spell it as JSON does |
| A group of query values | One parameter, a struct with `@derive(http.Query, openapi.Params)`, and `@http.query_struct(filter)` on the route. Its defaults and comments are included |
| Limits on those values | `@derive(openapi.Param)` on a struct with one refined field (`type Limit = u64 where self >= 1 && self <= 100`) |
| Limits on body fields | Refined types, or [`validate`](../validate/README.md) |
| Kind of text | `@openapi.Schema(format: "date-time")` on the field |
| One of several objects | An enum that carries data, with `@std.Json(tag: "type")` |
| Errors | The function's `fails`. Each error has `@derive(openapi.Error)`, `@openapi.Error(status: 409)`, and a comment saying what it means |
| Login | `bearer: true`, and `public: true` on routes that don't need it |
| Permission | `@openapi.operation(permission: "teams.create")`, which also adds a 403. `Api.description().permissions()` lists them all, so a test can check that they exist |
| `Idempotency-Key` | `idempotency_key: true`, for every POST that needs a login. Answering a repeated request is up to the app |

Checking logins and permissions is up to the app. `openapi.access(Api.Http.contract(), Api.description())` lists what each route says about both, so one check in front of the API can go by it.

## Not yet

`openapi.check` reports an enum that carries data without a `tag`, and `@std.Json` with `transparent`, `flatten` or `raw`. A variant whose data has no names stops the build.

`http` can't read a refined default written in place, so name it: `per_page: Size = USUAL`, with `const USUAL: Size = Size { value: 50 }`.

An error is answered with its status and `http`'s usual title (`Conflict`). What its comment says is only in the document.

One thing is described wrongly, because nothing here can see it: a `flatten` whose inner struct has a single field that is itself an object.
