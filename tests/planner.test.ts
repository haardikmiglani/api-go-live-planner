import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { addWorkdays, isDate, workdaysBetween } from '../src/dates.ts'
import { basisFor, checklistCsv, GROUPS, KINDS, partnerEmail, planMarkdown, review, scanDocs, TOPICS, topicsFor, type Kind } from '../src/index.ts'

const docs = readFileSync(new URL('../examples/partner-docs.md', import.meta.url), 'utf8')
const status = (input: object, id: string) => review(input).findings.find(finding => finding.topic.id === id)?.status
const allClear = (kind: Kind) => Object.fromEntries(topicsFor(kind).map(topic => [topic.id, { status: 'clear', note: 'Answered by email' }]))

test('topics are complete and unique', () => {
  assert.equal(new Set(TOPICS.map(topic => topic.id)).size, TOPICS.length)
  for (const topic of TOPICS) {
    assert.ok(GROUPS.includes(topic.group) && topic.why && topic.question.endsWith('.') || topic.question.endsWith('?'), topic.id)
    assert.ok(topic.tests.length && topic.tests.every(item => item.do && item.expect), topic.id)
    assert.ok(!topic.words.global, `${topic.id}: a global pattern would skip lines`)
  }
  assert.ok(!topicsFor('messaging').some(topic => topic.id === 'settlement'))
  assert.ok(topicsFor('payments').some(topic => topic.id === 'settlement'))
  for (const kind of Object.keys(KINDS) as Kind[]) assert.ok(topicsFor(kind).length >= 20, kind)
})

test('the example: what is mentioned, what is missing, and nothing is called clear', () => {
  const report = review({ docs, kind: 'payments' })
  assert.equal(report.readiness, 'not_ready')
  assert.equal(report.counts.clear, 0, 'a scan alone never confirms an answer')
  for (const id of ['sandbox', 'authentication', 'errors', 'webhooks', 'refunds', 'amounts', 'final_states', 'support']) assert.equal(status({ docs, kind: 'payments' }, id), 'mentioned', id)
  for (const id of ['idempotency', 'webhook_signature', 'webhook_retries', 'settlement', 'status_api', 'rate_limits', 'production_access']) assert.equal(status({ docs, kind: 'payments' }, id), 'missing', id)
  assert.match(report.findings.find(finding => finding.topic.id === 'webhooks')!.evidence[0], /^We send a webhook/)
})

test('each topic is found by the words that documentation really uses', () => {
  const lines: Record<string, string> = {
    sandbox: 'Use test mode while you build.', production_access: 'Live keys are issued after activation.', ip_allowlist: 'Share your server IPs for whitelisting.', test_data: 'Use these test cards to simulate a decline.',
    authentication: 'Pass the client secret in the request header.', key_rotation: 'You can regenerate the key on the dashboard.', personal_data: 'Account numbers are masked in responses.', errors: 'See the list of error codes below.',
    idempotency: 'Send an Idempotency-Key header with every request.', timeouts: 'We recommend a timeout of 30 seconds.', status_api: 'Call the Get Payment Status endpoint.', final_states: 'The transaction can stay pending for 48 hours.',
    rate_limits: 'The API returns 429 above 100 requests per minute.', pagination: 'Use next_page to read more results.', formats: 'All times are in IST.', webhooks: 'Configure your callback URL.', webhook_signature: 'Verify the x-webhook-signature header.',
    webhook_retries: 'If the webhook is not acknowledged, we retry it three times.', refunds: 'Partial refunds are supported.', settlement: 'Funds are settled on T+1 with a UTR.', amounts: 'Amount in the smallest currency unit.', cutoffs: 'Requests after the cut-off are processed on the next business day.',
    consent: 'The customer must opt in first.', support: 'Our SLA for critical tickets is one hour.', uptime: 'Planned maintenance is announced on the status page.', versions: 'Deprecated versions work for six months.',
  }
  for (const topic of TOPICS) assert.match(lines[topic.id] ?? '', topic.words, topic.id)
  const unrelated = 'The quick brown fox jumps over the lazy dog. Our office is in Delhi and we like tea.'
  for (const topic of TOPICS) assert.doesNotMatch(unrelated, topic.words, topic.id)
})

test('answers win over the scan', () => {
  const answers = { idempotency: { status: 'clear', note: 'Idempotency-Key header, 24 hours', source: 'https://docs.example.com/idempotency' }, sandbox: 'missing', cutoffs: 'not_needed' }
  assert.equal(status({ docs, kind: 'payments', answers }, 'idempotency'), 'clear')
  assert.equal(status({ docs, kind: 'payments', answers }, 'sandbox'), 'missing')
  assert.equal(review({ kind: 'payments', answers: allClear('payments') }).readiness, 'ready')
  assert.equal(review({ kind: 'payments', answers: { ...allClear('payments'), refunds: 'mentioned' } }).readiness, 'ask_first')
  assert.equal(review({ kind: 'payments', answers: { ...allClear('payments'), versions: 'missing' } }).readiness, 'ready', 'a nice-to-have does not block')
  assert.match(review({ answers: { sandbox: 'clear' } }).warnings.join(), /1 clear answer has no note or source: /)
})

test('OpenAPI files are read by structure', () => {
  const spec = { openapi: '3.1.0', info: { title: 'T', version: '2.3' }, paths: { '/pay': { post: { responses: { 200: {}, 400: {}, 429: {} } }, get: { responses: { 200: {} } } } }, webhooks: { 'payment.updated': {} }, components: { securitySchemes: { key: { type: 'http', scheme: 'bearer' } } } }
  const report = review({ docs: JSON.stringify(spec) })
  assert.deepEqual([report.format, report.endpoints], ['openapi', 2])
  const evidence = (id: string) => report.findings.find(finding => finding.topic.id === id)!.evidence[0]
  assert.match(evidence('authentication'), /http bearer/)
  assert.match(evidence('webhooks'), /payment\.updated/)
  assert.match(evidence('errors'), /1 of 2 endpoints/)
  assert.match(evidence('rate_limits'), /429/)
  assert.match(review({ docs: 'openapi: 3.0.0\npaths:\n  /a:\n    get:\n' }).warnings.join(), /YAML/)
  for (const odd of [{ openapi: '3', paths: null }, { swagger: '2.0', paths: { a: 1, b: { get: null } }, webhooks: 5 }]) assert.equal(review({ docs: JSON.stringify(odd) }).valid, true)
})

test('HTML pages are read as text, without their scripts', () => {
  const page = '<!doctype html><html><head><script>var idempotency = "webhook signature"</script></head><body><p>Use the <b>sandbox</b> &amp; test keys.</p></body></html>'
  assert.deepEqual(scanDocs(page).evidence.get('sandbox'), ['Use the sandbox & test keys.'])
  assert.deepEqual(scanDocs(page).evidence.get('idempotency'), [])
})

test('working days', () => {
  const none = new Set<string>()
  assert.equal(addWorkdays('2027-01-01', 1, none), '2027-01-04', 'Friday to Monday')
  assert.equal(addWorkdays('2027-01-04', -1, none), '2027-01-01')
  assert.equal(addWorkdays('2027-01-03', 0, none), '2027-01-01', 'a Sunday moves back to Friday')
  assert.equal(addWorkdays('2027-01-25', 1, new Set(['2027-01-26'])), '2027-01-27')
  assert.equal(workdaysBetween('2027-01-01', '2027-01-08', none), 5)
  for (const bad of ['2027-02-30', '27-01-01', '2027-1-1', '', null, 5]) assert.equal(isDate(bad), false)
  assert.equal(isDate('2028-02-29'), true)
})

test('schedules stay in order, on working days, for every length', () => {
  for (let days = 1; days <= 200; days += 1) {
    const goLive = new Date(Date.parse('2027-01-04T00:00:00Z') + days * 86_400_000).toISOString().slice(0, 10)
    const { milestones, valid } = review({ start: '2027-01-04', go_live: goLive, holidays: ['2027-01-26', '2027-03-22'] })
    assert.ok(valid)
    const dates = milestones.map(step => step.date)
    if (days >= 7) assert.deepEqual(dates, [...dates].sort(), `${days} days: ${dates.join(' ')}`)
    for (const step of milestones.filter(step => step.date !== goLive)) assert.ok(![0, 6].includes(new Date(`${step.date}T00:00:00Z`).getUTCDay()) && !['2027-01-26', '2027-03-22'].includes(step.date), `${step.title} on ${step.date}`)
  }
  assert.match(review({ start: '2027-01-04', go_live: '2027-01-08' }).warnings.join(), /too short[\s\S]*Friday|right before days off/)
  assert.match(review({ start: '2027-01-04', go_live: '2027-02-14' }).warnings.join(), /weekend/)
  assert.match(review({ start: '2027-01-04', go_live: '2027-01-25', holidays: ['2027-01-26'] }).warnings.join(), /right before days off/)
})

test('the email asks only what is open', () => {
  const email = partnerEmail(review({ docs, kind: 'payments', partner: 'Acme Pay', owner: 'Asha', start: '2027-01-04', go_live: '2027-02-16', answers: { idempotency: { status: 'clear', note: 'x' } } }))
  assert.match(email, /^Subject: Questions before we go live with Acme Pay/)
  assert.ok(!email.includes('Repeated requests'))
  assert.ok(email.indexOf('Callback signature') < email.indexOf('Your documentation mentions these'))
  assert.match(email, /by Fri, 8 January 2027/)
  assert.match(partnerEmail(review({ kind: 'general', answers: allClear('general') })), /We have the answers that we need/)
})

test('exports cannot be broken by what is typed in', () => {
  const report = review({ partner: 'A|B\n# <img src=x onerror=alert(1)>', owner: '=1+1', kind: 'payments', answers: { sandbox: { status: 'clear', note: '=HYPERLINK("http://x") | x\ny' } } })
  const plan = planMarkdown(report)
  assert.ok(!/^# <img/m.test(plan) && !plan.includes('<img'))
  assert.match(checklistCsv(report), /"'=HYPERLINK\(""http:\/\/x""\)/)
  for (const line of plan.split('\n').filter(line => line.startsWith('| Access'))) assert.equal(line.replaceAll('\\|', '').split('|').length, 6, line)
  assert.ok(checklistCsv(report).startsWith('\ufeff"Area"'))
})

test('mistakes are explained', () => {
  const errors = (input: unknown) => review(input).errors.join('\n')
  assert.match(errors({ kind: 'shipping' }), /"kind" must be one of/)
  assert.match(errors({ answers: { nothing: 'clear' } }), /Unknown topic/)
  assert.match(errors({ answers: { sandbox: 'yes' } }), /status" must be/)
  assert.match(errors({ go_live: '2027-02-16' }), /Add "start"/)
  assert.match(errors({ start: '2027-02-16', go_live: '2027-02-01' }), /must be before/)
  assert.match(errors({ start: '2027-01-01', go_live: '2030-01-01' }), /two years/)
  assert.match(errors({ api_key: 'x' }), /Unknown fields/)
  for (const bad of [null, 5, 'x', []]) assert.equal(review(bad).valid, false)
})

test('large and hostile documentation is read quickly', () => {
  const start = performance.now()
  for (const text of ['webhook '.repeat(100_000), 'a'.repeat(1_500_000), '<'.repeat(200_000), '<p>'.repeat(100_000), 'event order '.repeat(80_000), '&'.repeat(300_000)]) review({ docs: `<html>${text}`, kind: 'payments' })
  assert.ok(performance.now() - start < 8000, `${Math.round(performance.now() - start)} ms`)
})

test('command line', () => {
  const run = (...args: string[]) => spawnSync(process.execPath, [new URL('../src/cli.ts', import.meta.url).pathname, ...args], { encoding: 'utf8', cwd: new URL('..', import.meta.url).pathname })
  assert.equal(run('examples/partner-docs.md', '--kind', 'payments').status, 1)
  assert.equal(run().status, 2)
  assert.equal(run('missing.md').status, 2)
  assert.equal(run('examples/partner-docs.md', '--kind', 'x').status, 2)
  assert.equal(JSON.parse(run('examples/partner-docs.md', '--json').stdout).counts.clear, 0)
})

test('an answer is never used for another partner, kind or documentation', () => {
  const first = { partner: 'Example Pay', kind: 'payments', docs }
  const confirm = (input: typeof first) => Object.fromEntries(review(input).findings.map(finding => [finding.topic.id, { status: 'clear', source: 'Email, 12 January', confirmed_for: basisFor(input, finding.evidence) }]))
  const answers = confirm(first)
  const same = review({ ...first, answers })
  assert.deepEqual([same.readiness, same.outdated], ['ready', 0])
  assert.equal(review({ ...first, partner: ' example  PAY ', answers }).readiness, 'ready', 'the spelling of the name does not matter')

  for (const [because, input] of [['partner', { ...first, partner: 'Other Bank' }], ['partner', { ...first, partner: 'Other Bank', docs: 'Nothing here.' }], ['partner', { ...first, partner: '' }], ['kind', { ...first, kind: 'payouts' }]] as const) {
    const report = review({ ...input, answers })
    assert.equal(report.readiness, 'not_ready')
    assert.equal(report.counts.clear, 0)
    assert.ok(report.findings.filter(finding => finding.outdated).every(finding => finding.outdated!.because === because))
    // Every output has to agree, not only the page.
    assert.match(partnerEmail(report), /still have some questions/)
    assert.doesNotMatch(partnerEmail(report), /ready for joint testing/)
    assert.match(planMarkdown(report), /Not ready: must-have answers are missing/)
    assert.match(planMarkdown(report), /earlier answers are not used/)
    assert.doesNotMatch(checklistCsv(report), /"Clear"/)
  }

  // New documentation from the same partner: only the topics whose lines changed need a second look.
  const longer = review({ ...first, docs: `${docs}\n\nAbout our company\nWe are based in Pune.`, answers })
  assert.deepEqual([longer.readiness, longer.outdated], ['ready', 0])
  const refunds = review({ ...first, docs: `${docs}\nRefunds: a refund now takes 15 days.`, answers })
  assert.deepEqual(refunds.findings.filter(finding => finding.outdated).map(finding => [finding.topic.id, finding.outdated!.because]), [['refunds', 'evidence']])
  assert.equal(refunds.readiness, 'ask_first')

  // Without a name, other documentation could be another partner's.
  const unnamed = { ...first, partner: '' }
  assert.equal(review({ ...unnamed, answers: confirm(unnamed) }).readiness, 'ready')
  assert.equal(review({ ...first, answers: confirm(unnamed) }).readiness, 'ready', 'adding the name later is fine')
  assert.equal(review({ ...unnamed, docs: `${docs}\nMore.`, answers: confirm(unnamed) }).counts.clear, 0)
  assert.match(review({ answers: { sandbox: { status: 'clear', confirmed_for: { partner: 'x' } } } }).errors.join(), /must hold partner, kind and evidence/)
})

test('the command refuses the answers of another partner', () => {
  const file = join(mkdtempSync(join(tmpdir(), 'planner-')), 'answers.json')
  writeFileSync(file, JSON.stringify({ partner: 'Example Pay', answers: { sandbox: { status: 'clear', source: 'Email' } } }))
  const run = (...args: string[]) => spawnSync(process.execPath, [new URL('../src/cli.ts', import.meta.url).pathname, '--answers', file, ...args], { encoding: 'utf8' })
  assert.match(run('--partner', 'example pay').stdout, /✓ must {3}Sandbox/)
  const other = run('--partner', 'Other Bank')
  assert.equal(other.status, 2)
  assert.match(other.stderr, /has the answers of "Example Pay", but this review is for "Other Bank"/)
  assert.equal(run().status, 2)
})
