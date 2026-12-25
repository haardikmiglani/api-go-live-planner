# Acme Pay API (made-up example)

Use the sandbox at https://sandbox.example.com with your test keys.

## Authentication
Send your API key in the `Authorization` header as a bearer token.

## Create a payment
`POST /v1/payments` with `amount` in paise, `currency` and `reference`.
The answer has a `status`: `created`, `pending`, `success` or `failed`.

## Errors
Errors have a `code` and a `message`. Common error codes are `INVALID_AMOUNT` and `DUPLICATE_REFERENCE`.

## Webhooks
We send a webhook to your URL when a payment changes.

## Refunds
`POST /v1/refunds` with the payment ID.

Questions? Write to support@example.com.
