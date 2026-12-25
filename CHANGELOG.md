# Changelog

This project follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and Semantic Versioning.

## [1.1.0] - 2026-12-26

### Added

- An answer can carry `confirmed_for`, made with `basisFor`. It is not used for another partner, another kind of API or changed lines in the documentation. The report lists it under `outdated`.
- An answers file can name its `partner`, and the command refuses it for any other.
- The plan and the checklist show the source of each answer, and say when there is none.

### Changed

- One warning names all clear answers without a source. There was one warning for each.
- Quoted lines are cut between words.

## [1.0.0] - 2026-12-25

The first release.

### Added

- 26 go-live topics in six areas, for payments, payouts, verification, lending, messaging and other APIs.
- Reads text, Markdown, HTML and OpenAPI JSON.
- Writes a partner email, a test checklist and a plan in working days.
