# Contributing

You need Node.js 24 or newer for development. The published code runs on Node.js 18. Keep runtime dependencies at zero.

```sh
npm ci
npm run typecheck
npm run build
npm test
```

`dist` is committed, so that people can install from GitHub without a build. Include it in your change.

Never put a real phone number, name, key, order or customer document in a test, an example or an issue.

## Change a topic

1. Each topic in `src/topics.ts` needs a reason, a question ready to send, a test with an expected result and the words that show it is mentioned.
2. Add a sentence that must match and a close one that must not to the tests.
3. Run `npm run docs` to update `docs/TOPICS.md`.

A match only ever means “mentioned”. Never let the scan mark a topic as clear.
