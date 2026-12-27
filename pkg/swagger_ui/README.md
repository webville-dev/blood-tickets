# swagger_ui

A [Swagger UI](https://swagger.io/tools/swagger-ui/) page for an API described with [`openapi`](../openapi/README.md). Every file it needs is inside the app, so it works offline and loads nothing from other sites.

Add it to `deps` in your `package.blood`, beside `http` and `openapi`:

```blood
Dep { name: "swagger_ui", caps: [.Clock, .Fs, .Net, .Process, .Random, .Scheduler] }
```

```blood
@derive(http.Api, openapi.Operations)
pub service Api {
    @http.mount(path: "/docs")
    @openapi.mount(from: swagger_ui.Api.operations)
    fn docs(mut r: http.At<swagger_ui.Api.Http.Routes>) -> http.Response
}

pub layer Live(document: str): Api {
    fn docs(mut r: http.At<swagger_ui.Api.Http.Routes>) -> http.Response {
        provide { swagger_ui.Page("Tickets API", document) } { swagger_ui.Api.Http.handle(mut r) }
    }
}
```

`document` is what [`openapi.document`](../openapi/README.md) returned when the server started.

| Path | |
|---|---|
| `/docs` | The page |
| `/docs/openapi.json` | The document, for client generators too |
| `/docs/assets/..` | The page's files |

None of them are in the document.

## Who can see it

Everyone, unless `docs` says otherwise. Whatever it checks covers all three paths:

```blood
fn docs(mut r: http.At<swagger_ui.Api.Http.Routes>) -> http.Response {
    if !allowed(r.req) { return http.Response.status_problem(404) }
    provide { swagger_ui.Page("Tickets API", document) } { swagger_ui.Api.Http.handle(mut r) }
}
```

## Limits

- "Try it out" only reaches the site the page is on, because the page's `Content-Security-Policy` forbids the rest. That also keeps a token typed into it from going anywhere else.
- The token is forgotten when the page is reloaded.
- `/docs/` with a slash at the end is a 404, as `http` treats it as another path.
- It adds about 0.8 MB to the app.

## Upgrading Swagger UI

Change the version and checksum in `scripts/update`, run it, and try the page in a browser. It writes `internal/files.blood` and `licenses/`. Run it after changing `start.js` too.
