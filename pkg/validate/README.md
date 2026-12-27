# validate

Checks a request body with rules written on its fields, and reports every problem at once.

Add it to `deps` in your `package.blood`, with [`openapi`](../openapi/README.md) and `http`:

```blood
Dep { name: "validate", caps: [.Clock, .Fs, .Net, .Process, .Random, .Scheduler] }
```

```blood
@derive(std.Json, openapi.Schema, validate.Rules)
@validate.Rules(together: ends_after_start)
pub struct New {
    @validate.Rules(min_length: 1, max_length: 100) name: str,
    @validate.Rules(custom: slug) slug: str,
    @validate.Rules(min: 1, max: 13, message: "Pick 1 to 13 points") points: Option<u64>,
    starts: u64,
    ends: u64,
}

fn slug(text: str) -> str { if text.contains(" ") { "can't have spaces" } else { "" } }
fn ends_after_start(x: New, mut p: validate.Problems) { if x.ends < x.starts { p.add("ends", "must be after the start") } }

fn create(move input: validate.Input<New>) -> Team fails { http.Answered } {
    let new = input.valid()?
    if taken(new.slug) { fail validate.reject("slug", "is already taken") }
    ..
}
```

`valid()` is the only way into an `Input`, so a handler can't use a body it forgot to check. A bad one is answered with a 422:

```json
{ "title": "Some fields need fixing", "status": 422, "errors": [{ "field": "name", "message": "is required" }] }
```

| Rule | On |
|---|---|
| `min_length`, `max_length`, `email`, `custom` | Text |
| `min`, `max` | Whole numbers |
| `not_null` | A `std.FieldPatch` that can change but not be cleared |
| `message` | Any field with a rule; replaces what the rule says |
| `together` | The struct; runs once every field is right |

- A field that isn't an `Option` and has no default is required. Add `min_length: 1` to refuse `""` as well.
- An absent `Option`, or a `std.FieldPatch` that isn't `Set`, passes every rule.
- For an update that can clear a field, write `note: std.FieldPatch<str> = .Unchanged`. `null` clears it and leaving it out keeps it. Add `not_null: true` to refuse `null`. An `Option` can't tell those apart.
- A field whose type has rules is checked too, and so is a list of them: `items.2.quantity`.
- An answer lists the first 100 problems. A list of a hundred thousand bad items would otherwise get an answer many times its own size.
- If `@std.Json` renames fields, repeat it here with `name: ".."` or `rename_all: "camelCase"`. When the API is described with `openapi`, `openapi.check` reports a mismatch.
- `min_length`, `max_length`, `min`, `max`, `email` and `not_null` appear in the `openapi` document. `custom` and `together` don't.

## Not yet

- No rules for how many items a list has, or for decimals. Putting `min` or `max` on one stops the build.
- `custom` only takes text. Check anything else in `together`, or in the handler with `validate.reject`.
- `custom` and `together` can't reach a database. Do that in the handler too, as with `taken` above.
- `email` checks the shape, not that the address exists.
- A field has one `message`, whichever of its rules failed.
- `rename_all` only knows `"camelCase"`. Use `name` on each field for anything else.
- Only structs can have rules, not enums.
- `Input.of` sends an `Unchanged` field as `null`, which clears it, because `std.Json` can't leave it out. To call such a route from Blood, write the JSON yourself. Other clients aren't affected.
