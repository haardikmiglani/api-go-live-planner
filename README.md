<p align="center">
<a href="https://www.haardik.in/tools/api-go-live-planner"><img src="docs/hero.webp" width="100%" alt="API Go-Live Planner: an airport departure board. Sandbox: confirm. Production keys, repeated requests and callback retries: missing. Refunds: clear. Go live: 10 Feb."></a>
</p>

# API Go-Live Planner

**Find out what a partner's API documentation leaves out, before it delays your launch.** Give it an OpenAPI file or plain documentation. It checks 26 topics, writes the email with the questions that are still open, and turns the rest into a test checklist and a plan in working days.

It works offline with fixed rules. No AI reads your documents, and the same text always gives the same result.

**[Try it in your browser](https://www.haardik.in/tools/api-go-live-planner)** · [Command line](#install) · [The 26 topics](docs/TOPICS.md) · [Guide](https://www.haardik.in/guides/api-go-live-planner)

[![CI](https://github.com/haardikmiglani/api-go-live-planner/actions/workflows/ci.yml/badge.svg)](https://github.com/haardikmiglani/api-go-live-planner/actions/workflows/ci.yml) [![Node 18 or newer](https://img.shields.io/badge/node-18%2B-1b2436?labelColor=05070d)](#install) [![MCP server](https://img.shields.io/badge/MCP-server-1b2436?labelColor=05070d)](https://mcp.haardik.in/servers/api-go-live-planner) [![MIT license](https://img.shields.io/badge/license-MIT-1b2436?labelColor=05070d)](LICENSE)

## See the gaps

```sh
npx github:haardikmiglani/api-go-live-planner docs.md --partner "Example Pay" --kind payments
```

```text
Not ready: must-have answers are missing

? must   Sandbox
           Use the sandbox at https://sandbox.example.com with your test keys.
✗ must   Production access
✗ must   Repeated requests
✗ must   Timeouts and retries
? must   Final and pending states
           The answer has a `status`: `created`, `pending`, `success` or `failed`.
? must   Callbacks
           We send a webhook to your URL when a payment changes.
✗ must   Callback signature
✗ must   Callback retries and order
✗ must   Settlement and reports
...
17 missing, 8 to confirm, 0 clear
```

`?` means that the documentation mentions the topic, with the line it found. Only you can say that the answer is clear.

## Get the email, the checklist and the dates

```sh
npx github:haardikmiglani/api-go-live-planner docs.md openapi.json \
  --partner "Example Pay" --kind payments --go-live 2027-02-10 \
  --plan plan.md --email questions.txt --checklist tests.csv
```

| File | What is in it |
| --- | --- |
| `questions.txt` | A polite email with only the open questions, must-haves first |
| `tests.csv` | One row for each test, with the expected result, for Excel or Google Sheets |
| `plan.md` | Every topic with its evidence, the tests, a launch-day list and dates |

The dates count back from go-live in working days and skip weekends and your holidays. If there is too little time, or launch falls on a Friday, the plan says so.

## What it asks about

| Area | Topics |
| --- | --- |
| **Access** | Sandbox, production access, IP allowlist, test data |
| **Security** | Authentication, key rotation, personal data, customer consent |
| **Requests** | Error codes, repeated requests, timeouts, status lookup, final and pending states, rate limits, pages, formats |
| **Callbacks** | Events, signature, retries and order |
| **Money** | Refunds and reversals, settlement and reports, amounts, cut-offs and holidays |
| **Support** | Escalation, uptime, version changes |

Choose `payments`, `payouts`, `verification`, `lending`, `messaging` or `general`, and topics that do not apply are left out. [docs/TOPICS.md](docs/TOPICS.md) has the question and the test for each.

## Install

You need Node.js 18 or newer.

```sh
npm install --save-dev github:haardikmiglani/api-go-live-planner
npx api-go-live-planner --help
```

It reads text, Markdown, HTML and OpenAPI JSON. Copy the text out of a PDF first.

Tell it what you already know with `--answers answers.json`:

```json
{
  "sandbox": { "status": "clear", "source": "Email from the partner, 12 January" },
  "ip_allowlist": { "status": "not_needed" },
  "refunds": { "status": "missing", "note": "Promised for next week" }
}
```

Answers belong to one partner. Put them in `{ "partner": "Example Pay", "answers": { ... } }`, and the file is refused for any other `--partner`. In the browser this happens by itself: when you change the partner, the kind of API or the lines about a topic, the earlier answers are kept but not used until you confirm them again.

The exit code is 0 when every must-have is answered, so a release job can wait for it.

## Use it from Claude, ChatGPT, Cursor or VS Code

The hosted MCP server is `https://mcp.haardik.in/api-go-live-planner`. It needs no account or key.

```sh
claude mcp add --transport http api-go-live-planner https://mcp.haardik.in/api-go-live-planner
```

Other apps ask for the same address in their connector or MCP settings. The [server page](https://mcp.haardik.in/servers/api-go-live-planner) has the steps for each. Then ask:

> Review this API documentation for a payments integration. Show me what is missing, then write the email to the partner. We want to go live on 10 February.

To run everything on your own computer, install the [skill](SKILL.md) instead:

```sh
git clone --depth 1 https://github.com/haardikmiglani/api-go-live-planner ~/.claude/skills/api-go-live-planner
```

An assistant can read a mention and judge it. Ask it to quote the line for every topic it marks as clear. The hosted server receives the documentation and does not store it. If your agreement does not allow that, use the skill, the command or the browser version, which send nothing.

## Questions

**How is this different from a go-live checklist by a gateway?** Those lists are good, and you should work through the one from your partner. They assume that the documentation is complete. This starts from the documentation you were given and finds what is not in it.

**Does “clear” mean that the answer is good?** No. It means that you read it and accepted it.

**It missed something that is in the documentation.** Partners use different words for the same thing. Set the topic to clear, and [open an issue](https://github.com/haardikmiglani/api-go-live-planner/issues) with the phrase, so that the next person does not have to.

## More tools

- [API Rehearsal](https://github.com/haardikmiglani/api-rehearsal): turn the same documentation into tests that you can run
- [Payment Callback Rehearsal](https://github.com/haardikmiglani/payment-callback-rehearsal): signed test callbacks for Indian payment gateways
- [WhatsApp Template Checker](https://github.com/haardikmiglani/whatsapp-template-checker): find template mistakes before Meta does

All of them are on [haardik.in/tools](https://www.haardik.in/tools), free and without an account.

## Contributing

Bug reports and pull requests are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) first, and use made-up data in every example. Report a security problem to contact@haardik.in and not in an issue.

[MIT license](LICENSE). Made by [Haardik Miglani](https://www.haardik.in).
