# The 26 go-live topics

What to ask an API partner before launch, why it matters and how to test the answer. This file is written by `npm run docs`. Back to the [README](../README.md).

## Access

### Sandbox

`sandbox`, must-have. Without a test system, the first real customer is your test.

**Ask:** Is there a sandbox? How do we get access, and what behaves differently from production?

**Test:** Call one read and one write endpoint in the sandbox. **Expect:** Both work with the test keys, and nothing appears in production.

### Production access

`production_access`, must-have. Approval, contracts and key creation often take longer than the build.

**Ask:** What do you need from us before you give us production access, who approves it, and how many days does it take?

**Test:** Make one harmless call with the production keys before launch day. **Expect:** The call succeeds from your production servers.

### IP allowlist

`ip_allowlist`, nice to have. A missing address shows up as a timeout on launch day, and only in production.

**Ask:** Do you allow calls only from listed IP addresses? Which addresses do your callbacks come from, and how will you tell us when they change?

**Test:** Call the API from every production server and from one address that is not listed. **Expect:** Listed servers get through. The other one is refused.

### Test data

`test_data`, nice to have. You need inputs that force each result, not only the happy path.

**Ask:** Which test values give a success, a failure, a pending result and a timeout?

**Test:** Use the test value for each result. **Expect:** Your system shows the right message and status for every one.

## Security

### Authentication

`authentication`, must-have. It is the first thing that fails when keys expire or a clock is wrong.

**Ask:** How do we authenticate, how long does a token or key last, and what happens to running requests when it expires?

**Test:** Call with a wrong key and with an expired token. **Expect:** You get a clear error, renew the token once and do not loop.

### Key rotation

`key_rotation`, nice to have. Keys leak. Changing one should not stop the service.

**Ask:** How do we change a key without downtime? Do the old and the new key work at the same time, and for how long?

**Test:** Change the sandbox key while requests are running. **Expect:** No request fails because of the change.

### Personal data

`personal_data`, must-have. You answer for customer data that you pass on.

**Ask:** Which personal data do you store, where, for how long, and who can see it? Which fields must be encrypted or masked?

**Test:** Search your logs after a full test run. **Expect:** No card number, ID number, password or token is readable.

### Customer consent

`consent`, must-have, only for KYC and verification and lending and messaging. You may have to prove later that the customer agreed.

**Ask:** What consent do we have to collect, in which words, and how long do we have to keep proof of it?

**Test:** Try to continue without consent, and look up a stored one. **Expect:** The flow stops without it, and the record shows who agreed, when and to what.

## Requests

### Error codes

`errors`, must-have. You have to know which errors to retry, which to show and which to escalate.

**Ask:** Please share the full list of error codes. For each one: is it final, may we retry, and what should the customer see?

**Test:** Trigger a validation error, a business error and a server error. **Expect:** Each one leads to the right message, and only the last one is retried.

### Repeated requests

`idempotency`, must-have. After a timeout you do not know whether the request worked. Sending it again must not do it twice.

**Ask:** If we send the same request twice, how do you recognise it? Which field or header, for how long, and what do you return the second time?

**Test:** Send the same write request twice, and once more after a forced timeout. **Expect:** There is one result, and the second answer says so.

### Timeouts and retries

`timeouts`, must-have. Both sides need the same idea of “too long”.

**Ask:** How long can a request take? After a timeout, how long should we wait before we ask for the status or retry, and how often?

**Test:** Delay the partner’s answer past your timeout. **Expect:** You mark the request as pending, ask for the status, and do not guess.

### Status lookup

`status_api`, must-have. Callbacks get lost. You need a way to ask.

**Ask:** Which endpoint gives the current status of a request? How soon after the request can we call it, and how often?

**Test:** Block a callback, then run your status job. **Expect:** The record gets its final status without help.

### Final and pending states

`final_states`, must-have. Treating “pending” as failed is how customers get paid or charged twice.

**Ask:** Please list every status. Which ones are final, which can still change, and how long can a request stay pending?

**Test:** Move one record through every status. **Expect:** Final states never change, and pending is never shown as failed.

### Rate limits

`rate_limits`, nice to have. A launch or a retry storm can hit a limit that tests never reach.

**Ask:** What are the rate limits per second and per day, for each endpoint? What do you return when we go over, and can you raise them?

**Test:** Send a short burst above the limit in the sandbox. **Expect:** You slow down and finish without losing a request.

### Lists and pages

`pagination`, nice to have. Reports that quietly stop at the first page look complete.

**Ask:** How do list endpoints page their results, what is the largest page, and can records move between pages while we read?

**Test:** Read a list that is longer than one page. **Expect:** You get every record once.

### Formats and limits

`formats`, nice to have. Time zones, amounts and long names break quietly.

**Ask:** Which time zone and date format do you use? What are the length and character limits of each field?

**Test:** Send a long name, an accent, an emoji and a request at midnight. **Expect:** Values arrive unchanged, and the date is right on both sides.

## Callbacks

### Callbacks

`webhooks`, must-have. They tell you the final result when the customer has already left.

**Ask:** Which events do you send, to which address, and can we have separate addresses for test and live? Please share a sample of each.

**Test:** Receive every event in the sandbox. **Expect:** Each one updates the right record.

### Callback signature

`webhook_signature`, must-have. The address is public. Without a check, anyone can report a success.

**Ask:** How do we prove that a callback is from you? Please give the algorithm, the exact text that is signed, and one worked example.

**Test:** Send a callback with a wrong signature, without one, and with a changed amount. **Expect:** All three are refused.

### Callback retries and order

`webhook_retries`, must-have. Callbacks come twice, late and in the wrong order.

**Ask:** When do you send a callback again, how often and for how long? Can callbacks arrive out of order, and which field identifies a repeat?

**Test:** Send the same callback twice, and a late failure after a success. **Expect:** The record changes once and stays successful.

## Money

### Refunds and reversals

`refunds`, must-have, only for payments and payouts and lending. Support will need this on the first day.

**Ask:** How do refunds and reversals work? Can they be partial, how long do they take, and how do we learn the result?

**Test:** Refund a payment in full, in part, and once more than was paid. **Expect:** The first two work and the third is refused.

### Settlement and reports

`settlement`, must-have, only for payments and payouts and lending. Finance has to match every rupee from the first day.

**Ask:** When and how do you settle? Please share a sample settlement report with fees, tax and the reference that links each line to our order.

**Test:** Match one day of test records with the partner’s report. **Expect:** Every line matches, and fees and tax explain the difference.

### Amounts and currency

`amounts`, must-have, only for payments and payouts and lending. Rupees or paise is a mistake of a hundred times.

**Ask:** Are amounts in rupees or paise, as text or numbers? What are the smallest and largest amounts, per transaction and per day?

**Test:** Send the smallest amount, one with paise, and one above the limit. **Expect:** The first two show the same value on both sides. The third is refused.

### Cut-offs and holidays

`cutoffs`, nice to have, only for payments and payouts and lending. Money that moves on Monday looks lost on Saturday.

**Ask:** What are the cut-off times, and what happens on weekends, bank holidays and during bank downtime?

**Test:** Create a record just after the cut-off time. **Expect:** Your system shows the right expected date.

## Support

### Support and escalation

`support`, must-have. At 11 pm you need a name and a number, not a form.

**Ask:** Who do we contact for a live problem, at what hours, and how fast will you answer? Please share the escalation contacts.

**Test:** Raise one test ticket through the live channel before launch. **Expect:** Someone answers within the promised time.

### Uptime and maintenance

`uptime`, nice to have. Planned downtime should not look like your own outage.

**Ask:** What uptime do you promise? Where is your status page, and how early do you announce maintenance?

**Test:** Switch the partner off in your test system. **Expect:** Customers see a clear message, and you can turn the partner off without a release.

### Versions and changes

`versions`, nice to have. A field that changes without notice breaks you on a quiet Tuesday.

**Ask:** How are API versions handled? How long does an old version keep working, and how do you announce changes?

**Test:** Add an unknown field to a sample answer. **Expect:** Your code ignores it.
