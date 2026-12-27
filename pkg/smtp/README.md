# smtp

Sends email through an SMTP server, over TLS and with a login.

Add it to `deps` in your `package.blood`:

```blood
Dep { name: "smtp", caps: [.Clock, .Fs, .Net, .Random] }
```

```blood
let server = smtp.Server { host: "smtp.resend.com", login: .Some(smtp.Login { user: "resend", password: key }) }

let receipt = smtp.send(server, smtp.Email {
    from: smtp.address("tickets@example.com", "Tickets")?,
    to: [smtp.address("kofi@example.org", "Kofi Mensah")?],
    subject: "Your ticket was closed",
    text: "Hi Kofi, ..",
    html: .Some("<p>Hi Kofi, .."),
})?
```

An `Email` also has `cc`, `bcc` and `reply_to`. Each `send` opens a connection, sends one email and waits for the server to take it, so don't call it while someone waits for an answer.

## Security

| `security` | Usual port | |
|---|---|---|
| `.StartTls` (default) | 587 | Starts as plain text and switches to TLS. If the server doesn't offer that, nothing is sent. |
| `.Tls` | 465 | TLS from the start. |
| `.Unencrypted` | 25 | For a server on this machine. It won't log in to any other. |

- **The server's certificate is always checked.** For a server that signs its own, put that certificate in `trusted` as PEM. It can't be marked as an authority, which `openssl req -x509` does unless you add `-addext "basicConstraints=critical,CA:FALSE"`.
- **An address is one plain address.** `smtp.address` refuses `Kofi <kofi@example.org>`, line breaks, quotes and anything else that could make the server see another one. Write a domain such as `straße.de` in its `xn--` form.
- **TLS comes from Blood**, which is new and hasn't been audited. It only has TLS 1.3. In December 2026, Postmark and port 465 of Mailgun didn't. Gmail, Outlook, Resend, SendGrid, Mailgun on 587, Amazon SES, Zoho, Mailtrap and Brevo did.

## When it fails

| Error | What happened | `can_retry()` |
|---|---|---|
| `Invalid` | The email or the settings are wrong | No |
| `NoAnswer` | The server couldn't be reached, hung up or took too long | Yes |
| `NotSecure` | No TLS, or not the right certificate. Also `.Tls` on a port that starts as plain text | No |
| `Refused` | The server said no, at the `step` and with the `reply` it has | If the code is 4xx |
| `NobodyAccepted` | It said no for everyone the email is to | If any code is 4xx |
| `Uncertain` | All of it was sent, but no answer came | No: it could arrive twice |

- **Someone can be refused while the others get it.** That isn't an error: look in `receipt.refused`.
- **A receipt means the server has the email**, not that it arrived. If it can't deliver it, it writes to `from`.
- **`server.check()` finds wrong settings** when your app starts, before there is an email to send. It doesn't connect.
- **`timeout` covers all of it**, 60 seconds unless you change it. Looking up the server's name is the exception: that takes as long as the system lets it.
- **Cancelling the task that sends** ends it at once with `NoAnswer`, or with `Uncertain` when the whole email had been sent.

## In your app and its tests

`smtp.Mail` is a service, so code that sends doesn't need to know the server:

```blood
fn welcome(to: smtp.Address) needs { smtp.Mail } fails { smtp.Error } { let _ = smtp.Mail.send(..)? }

provide { smtp.Live(server) } { welcome(kofi)? }

provide { smtp.InMemory, std.sys.Clock.Fixed, std.sys.Random.Fixed } {
    welcome(kofi)?
    assert smtp.Outbox.sent()[0].to == ["kofi@example.org"]
}
```

`InMemory` refuses what `Live` would refuse before connecting.

To see emails while you work, run [Mailpit](https://mailpit.axllent.org), which takes any email and delivers none, and open `http://localhost:8025`:

```sh
docker run --rm -p 8025:8025 -p 1025:1025 axllent/mailpit
```

```blood
smtp.Server { host: "localhost", port: .Some(1025), security: .Unencrypted }
```

## Not yet

- No attachments, pictures inside an email, or headers of your own.
- No connection is kept for the next email.
- Logins are a user name and password (`PLAIN` or `LOGIN`), so not the ones that need OAuth.
- No DKIM signature: the service you send through adds it.
- No addresses with letters outside English before the `@`.
