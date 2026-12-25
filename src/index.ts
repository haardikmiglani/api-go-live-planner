/**
 * Finds what a partner's API documentation leaves out, and turns it into questions, a test checklist and a dated plan.
 * Pure and offline: the documentation stays wherever this code runs.
 */
import { addWorkdays, dayName, isDate, isWorkday, longDate, workdaysBetween } from './dates.ts'
import { GROUPS, KINDS, TOPICS, topicsFor, type Kind, type Topic } from './topics.ts'

export { GROUPS, KINDS, TOPICS, topicsFor, type Group, type Kind, type TestCase, type Topic } from './topics.ts'

/** clear: answered. mentioned: the words are there, but nobody has confirmed the answer. missing: nothing found. not_needed: does not apply. */
export type Status = 'clear' | 'mentioned' | 'missing' | 'not_needed'
export const STATUSES: Status[] = ['clear', 'mentioned', 'missing', 'not_needed']
/** What an answer was confirmed against. When any part of it is different now, somebody has to confirm the answer again. */
export interface Basis { partner: string; kind: string; evidence: string }
export interface Answer { status: Status; note?: string; source?: string; confirmed_for?: Basis }
export interface Input {
  partner?: unknown
  kind?: unknown
  /** Documentation as text, Markdown, HTML or an OpenAPI file. */
  docs?: unknown
  /** What a person or an assistant already knows, by topic. It wins over what the scan finds. */
  answers?: unknown
  /** YYYY-MM-DD. */
  start?: unknown
  go_live?: unknown
  holidays?: unknown
  owner?: unknown
}
export interface Finding {
  topic: Topic; status: Status; note: string; source: string; evidence: string[]
  /** An earlier answer that is not used, because it was given for something else. */
  outdated?: { answer: Answer; because: 'partner' | 'kind' | 'evidence' }
}
export interface Milestone { date: string; title: string; detail: string }
export interface Report {
  valid: boolean
  errors: string[]
  warnings: string[]
  partner: string
  kind: Kind
  owner: string
  format: 'none' | 'text' | 'openapi'
  endpoints: number
  findings: Finding[]
  counts: Record<Status, number>
  /** Earlier answers that are not used, because the partner, the kind of API or the documentation changed. */
  outdated: number
  /** "not_ready": a must-have is missing. "ask_first": something still needs confirming. */
  readiness: 'not_ready' | 'ask_first' | 'ready'
  milestones: Milestone[]
  go_live: string
}

export const MAX_DOCS = 2_000_000
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)
const oneLine = (value: unknown, max: number) => String(value ?? '').replace(/[\p{Cc}\s]+/gu, ' ').trim().slice(0, max)

// ---------------------------------------------------------------- reading the documentation

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: '\'', nbsp: ' ' }
function plain(text: string): string {
  if (!/<(?:!doctype|html|body|div|p|h[1-6]|table)\b/i.test(text.slice(0, 5000))) return text
  return text.replace(/<(script|style|noscript)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ').replace(/<\/(?:p|div|li|tr|h[1-6]|pre)>|<br\s*\/?>/gi, '\n').replace(/<[^<>]{0,2000}>/g, ' ')
    .replace(/&(#?\w{1,8});/g, (whole, name: string) => ENTITIES[name.toLowerCase()] ?? whole)
}

/** An OpenAPI file proves a few things by its structure, whatever words it uses. */
function readOpenApi(text: string): { endpoints: number; facts: Map<string, string> } | null {
  let spec: unknown
  try { spec = JSON.parse(text) } catch {
    // YAML: only what can be read safely without a parser.
    if (!/^(?:openapi|swagger)\s*:/m.test(text)) return null
    return { endpoints: (text.match(/^\s{2,8}(?:get|post|put|patch|delete):\s*$/gm) ?? []).length, facts: new Map() }
  }
  if (!isRecord(spec) || (!spec.openapi && !spec.swagger)) return null
  const facts = new Map<string, string>()
  let endpoints = 0
  let failures = 0
  for (const [path, item] of Object.entries(isRecord(spec.paths) ? spec.paths : {})) {
    if (!isRecord(item)) continue
    for (const [method, operation] of Object.entries(item)) {
      if (!['get', 'post', 'put', 'patch', 'delete'].includes(method) || !isRecord(operation)) continue
      endpoints += 1
      const codes = Object.keys(isRecord(operation.responses) ? operation.responses : {})
      if (codes.some(code => /^[45]/.test(code))) failures += 1
      if (codes.includes('429')) facts.set('rate_limits', `${method.toUpperCase()} ${path} can answer 429`)
      if (isRecord(operation.callbacks)) facts.set('webhooks', `${method.toUpperCase()} ${path} describes a callback`)
    }
  }
  const schemes = Object.values((isRecord(spec.components) && isRecord(spec.components.securitySchemes) ? spec.components.securitySchemes : isRecord(spec.securityDefinitions) ? spec.securityDefinitions : {}))
  if (schemes.length) facts.set('authentication', `Security scheme: ${schemes.filter(isRecord).map(scheme => [scheme.type, scheme.scheme].filter(Boolean).join(' ')).join(', ')}`)
  if (isRecord(spec.webhooks) && Object.keys(spec.webhooks).length) facts.set('webhooks', `Webhooks: ${Object.keys(spec.webhooks).slice(0, 6).join(', ')}`)
  if (failures) facts.set('errors', `${failures} of ${endpoints} endpoints describe an error answer`)
  if (isRecord(spec.info) && spec.info.version) facts.set('versions', `Version ${String(spec.info.version)}`)
  return { endpoints, facts }
}

/** Looks for every topic and keeps up to two lines as evidence. A mention is never reported as an answer. */
export function scanDocs(docs: string, kind: Kind = 'general') {
  const text = docs.slice(0, MAX_DOCS)
  const api = readOpenApi(text)
  // Very long lines are cut into pieces, so that no pattern ever runs over a whole minified file.
  const lines = plain(text).split(/\r?\n/).flatMap(line => line.length > 600 ? line.match(/[\s\S]{1,600}/g)! : [line]).map(line => line.trim()).filter(line => line.length > 2)
  const evidence = new Map<string, string[]>()
  for (const topic of topicsFor(kind)) {
    const found = api?.facts.has(topic.id) ? [api.facts.get(topic.id)!] : []
    // A heading says little by itself, so other lines come first, and a heading brings its next line along.
    const hits = lines.flatMap((line, i) => (topic.words.test(line) ? [/^(?:#{1,6}\s|=+\s)/.test(line) ? { heading: true, line: [line.replace(/^[#=]+\s*/, ''), lines[i + 1] ?? ''].filter(Boolean).join(': ') } : { heading: false, line }] : []))
    for (const { line } of [...hits.filter(hit => !hit.heading), ...hits.filter(hit => hit.heading)]) {
      if (found.length >= 2) break
      const match = topic.words.exec(line)
      if (!match) continue
      const from = Math.max(0, match.index - 70)
      const to = match.index + match[0].length + 90
      const start = from ? line.slice(from, match.index).search(/\s/) + 1 : 0
      found.push(oneLine(`${from ? '…' : ''}${to < line.length ? `${line.slice(from + start, to).replace(/\s+\S{0,30}$/, '')}…` : line.slice(from + start)}`, 220))
    }
    evidence.set(topic.id, found.map(item => oneLine(item, 220)))
  }
  return { format: api ? 'openapi' as const : 'text' as const, endpoints: api?.endpoints ?? 0, evidence }
}

// ---------------------------------------------------------------- dates

/** A proposal, not a promise: the last steps have fixed distances, and the build gets the rest. */
function schedule(start: string, goLive: string, holidays: ReadonlySet<string>, warnings: string[]): Milestone[] {
  const days = workdaysBetween(start, goLive, holidays)
  if (days < 10) warnings.push(`There ${days === 1 ? 'is 1 working day' : `are ${days} working days`} until go-live. That is too short to ask questions, build, test and get production access one after another.`)
  const at = (days: number) => addWorkdays(goLive, days, holidays)
  const [uat, signOff, access, decision] = days >= 15 ? [-10, -5, -4, -2] : days >= 8 ? [-5, -3, -2, -1] : [-2, -1, -1, -1]
  const build = Math.max(0, days + uat)
  const from = (share: number) => addWorkdays(start, Math.round(build * share), holidays)
  const list: Milestone[] = [
    { date: start, title: 'Send the open questions', detail: 'Ask for production access on the same day. It often takes the longest.' },
    { date: from(0.2), title: 'Answers and sandbox access', detail: 'Every must-have question is answered in writing, and one test call works.' },
    { date: from(0.85), title: 'Build finished', detail: 'All flows, the status job, logs and alerts are in the test system.' },
    { date: at(uat), title: 'Joint testing starts', detail: 'Run the whole test checklist with the partner.' },
    { date: at(signOff), title: 'Test sign-off', detail: 'Both sides confirm the results in writing. Known gaps have an owner and a date.' },
    { date: at(access), title: 'Production is prepared', detail: 'Live keys, IP allowlist and callback address are set and checked with one harmless call.' },
    { date: at(decision), title: 'Go or no-go', detail: 'Every must-have is clear and everyone knows the rollback. If not, move the date.' },
    { date: goLive, title: 'Go live for a small group', detail: 'Start with a few customers or your own team, and watch every request.' },
    { date: addWorkdays(goLive, 3, holidays), title: 'Open to everyone', detail: 'Only if the first records match on both sides.' },
    { date: addWorkdays(goLive, 10, holidays), title: 'Review', detail: 'Compare success rate, support tickets and reports with what you expected.' },
  ]
  return list
}

// ---------------------------------------------------------------- the report

/** A short fingerprint. It only has to notice a change, not to resist an attack. */
function fingerprint(text: string): string {
  let [a, b] = [0xdeadbeef, 0x41c6ce57]
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i)
    a = Math.imul(a ^ code, 2654435761)
    b = Math.imul(b ^ code, 1597334677)
  }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36) + text.length.toString(36)
}
/** The whole documentation is compared for every topic, so its fingerprint is kept until the text changes. */
let last = { docs: '', print: '' }
function docsPrint(docs: string): string {
  if (!last.print || last.docs !== docs) last = { docs, print: fingerprint(words(docs)) }
  return last.print
}
const words = (text: string) => text.toLowerCase().replace(/\s+/g, ' ').trim()
const nameKey = (partner: unknown) => oneLine(partner, 80).toLowerCase()
/**
 * Store this with an answer, so that it is never used for another partner, another kind of API or other documentation.
 * An answer survives a change elsewhere in the documentation. It does not survive a change in the lines about its topic.
 * Without a partner name, any change of the documentation counts, because it could be another partner's.
 */
export function basisFor(input: Pick<Input, 'partner' | 'kind' | 'docs'>, evidence: string[]): Basis {
  const partner = nameKey(input.partner)
  return { partner, kind: String(input.kind ?? 'general'), evidence: partner ? fingerprint(evidence.map(words).join('\n')) : docsPrint(String(input.docs ?? '')) }
}
function changed(then: Basis, input: { partner?: unknown; kind: string; docs: string }, evidence: string[]) {
  const now = basisFor(input, evidence)
  // Adding the name later, to the same documentation, changes nothing.
  if (!then.partner) return then.kind !== now.kind ? 'kind' as const : then.evidence !== basisFor({ ...input, partner: '' }, evidence).evidence ? 'evidence' as const : undefined
  return then.partner !== now.partner ? 'partner' as const : then.kind !== now.kind ? 'kind' as const : then.evidence !== now.evidence ? 'evidence' as const : undefined
}

export function review(input: unknown): Report {
  const errors: string[] = []
  const warnings: string[] = []
  const raw = (isRecord(input) ? input : {}) as Input & Record<string, unknown>
  if (!isRecord(input)) errors.push('Send an object with partner, kind, docs or answers.')
  const known = ['partner', 'kind', 'docs', 'answers', 'start', 'go_live', 'holidays', 'owner']
  const extra = Object.keys(raw).filter(name => !known.includes(name))
  if (extra.length) errors.push(`Unknown fields: ${extra.slice(0, 5).map(name => oneLine(name, 40)).join(', ')}. Use ${known.join(', ')}.`)

  const kind = (raw.kind === undefined ? 'general' : String(raw.kind)) as Kind
  if (!Object.hasOwn(KINDS, kind)) errors.push(`"kind" must be one of ${Object.keys(KINDS).join(', ')}.`)
  const topics = Object.hasOwn(KINDS, kind) ? topicsFor(kind) : TOPICS
  const docs = raw.docs === undefined || raw.docs === null ? '' : typeof raw.docs === 'string' ? raw.docs : JSON.stringify(raw.docs)
  if (docs.length > MAX_DOCS) errors.push(`The documentation is longer than ${MAX_DOCS / 1e6} million characters. Leave out the parts you do not use.`)

  const answers = new Map<string, Answer>()
  if (raw.answers !== undefined && !isRecord(raw.answers)) errors.push('"answers" must be an object with one entry per topic.')
  else for (const [id, answer] of Object.entries(raw.answers ?? {})) {
    if (!TOPICS.some(topic => topic.id === id)) { errors.push(`Unknown topic "${oneLine(id, 40)}". Use ${topics.map(topic => topic.id).join(', ')}.`); continue }
    const value = typeof answer === 'string' ? { status: answer } : answer
    if (!isRecord(value) || !STATUSES.includes(value.status as Status)) { errors.push(`"answers.${id}.status" must be ${STATUSES.join(', ')}.`); continue }
    const source = oneLine(value.source, 500)
    const basis = value.confirmed_for
    if (basis !== undefined && !(isRecord(basis) && ['partner', 'kind', 'evidence'].every(name => typeof basis[name] === 'string'))) { errors.push(`"answers.${id}.confirmed_for" must hold partner, kind and evidence.`); continue }
    answers.set(id, { status: value.status as Status, note: oneLine(value.note, 1000), source, ...(basis ? { confirmed_for: basis as unknown as Basis } : {}) })
  }

  const holidays = new Set<string>()
  if (raw.holidays !== undefined) {
    if (!Array.isArray(raw.holidays) || raw.holidays.length > 100 || !raw.holidays.every(isDate)) errors.push('"holidays" must be a list of up to 100 dates such as 2027-01-26.')
    else for (const date of raw.holidays) holidays.add(date)
  }
  let milestones: Milestone[] = []
  let goLive = ''
  if (raw.go_live !== undefined && raw.go_live !== '') {
    if (!isDate(raw.go_live)) errors.push('"go_live" must be a date such as 2027-02-16.')
    else if (!isDate(raw.start)) errors.push('Add "start", the day the work begins, such as 2027-01-04.')
    else if (raw.start >= raw.go_live) errors.push('"start" must be before "go_live".')
    else if (Date.parse(raw.go_live) - Date.parse(raw.start) > 730 * 86_400_000) errors.push('Plan up to two years ahead.')
    else {
      goLive = raw.go_live
      if (!isWorkday(goLive, holidays)) warnings.push(`${longDate(goLive)} is ${holidays.has(goLive) ? 'a holiday' : 'a weekend'}. The partner may have nobody to help.`)
      else if (dayName(goLive) === 'Friday' || holidays.has(addWorkdaysPlain(goLive))) warnings.push(`${longDate(goLive)} is right before days off. Pick an earlier day in the week, so that problems show up while people are at work.`)
      milestones = schedule(raw.start, goLive, holidays, warnings)
    }
  }

  const scan = docs && !errors.length ? scanDocs(docs, kind) : null
  if (scan?.format === 'openapi' && docs.trimStart().charAt(0) !== '{') warnings.push('This OpenAPI file is YAML. It was read as text. Convert it to JSON for a more exact result.')
  if (!docs && !answers.size) warnings.push('There is no documentation and there are no answers, so every topic counts as missing.')
  const findings: Finding[] = topics.map(topic => {
    const given = answers.get(topic.id)
    const evidence = scan?.evidence.get(topic.id) ?? []
    const because = given?.confirmed_for && changed(given.confirmed_for, { partner: raw.partner, kind, docs }, evidence)
    const answer = because ? undefined : given
    return { ...(given && because ? { outdated: { answer: given, because } } : {}), topic, status: answer?.status ?? (evidence.length ? 'mentioned' : 'missing'), note: answer?.note ?? '', source: answer?.source ?? '', evidence }
  })
  const outdated = findings.filter(finding => finding.outdated)
  if (outdated.length) warnings.push(`${outdated.length} earlier ${outdated.length === 1 ? 'answer is' : 'answers are'} not used, because the partner, the kind of API or the documentation changed. Confirm ${outdated.length === 1 ? 'it' : 'them'} again: ${titles(outdated)}.`)
  const unsourced = findings.filter(finding => finding.status === 'clear' && !finding.note && !finding.source)
  if (unsourced.length) warnings.push(`${unsourced.length} clear ${unsourced.length === 1 ? 'answer has' : 'answers have'} no note or source: ${titles(unsourced)}. Write down where each answer comes from.`)
  const counts = Object.fromEntries(STATUSES.map(status => [status, findings.filter(finding => finding.status === status).length])) as Record<Status, number>
  const open = findings.filter(finding => finding.topic.level === 'must' && (finding.status === 'missing' || finding.status === 'mentioned'))
  return {
    valid: !errors.length, errors, warnings,
    partner: oneLine(raw.partner, 80) || 'the partner', kind: Object.hasOwn(KINDS, kind) ? kind : 'general', owner: oneLine(raw.owner, 80),
    format: scan?.format ?? 'none', endpoints: scan?.endpoints ?? 0, findings, counts, outdated: outdated.length,
    readiness: open.some(finding => finding.status === 'missing') ? 'not_ready' : open.length ? 'ask_first' : 'ready',
    milestones, go_live: goLive,
  }
}
const titles = (findings: Finding[]) => findings.slice(0, 5).map(finding => finding.topic.title).join(', ') + (findings.length > 5 ? ` and ${findings.length - 5} more` : '')
/** The calendar day after a date, for spotting a launch on the evening before a holiday. */
function addWorkdaysPlain(date: string) { return new Date(Date.parse(`${date}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10) }

// ---------------------------------------------------------------- things to send and to keep

const openFindings = (report: Report) => report.findings.filter(finding => finding.status === 'missing' || finding.status === 'mentioned')
  .sort((a, b) => Number(a.topic.level === 'should') - Number(b.topic.level === 'should'))
export const READINESS: Record<Report['readiness'], string> = { not_ready: 'Not ready: must-have answers are missing', ask_first: 'Ask first: some answers still need confirming', ready: 'Every must-have is answered' }

/** An email to the partner with only the questions that are still open. */
export function partnerEmail(report: Report): string {
  const open = openFindings(report)
  const pick = (level: Topic['level'], status?: Status) => open.filter(finding => finding.topic.level === level && (!status || finding.status === status))
  const [missing, mentioned, should] = [pick('must', 'missing'), pick('must', 'mentioned'), pick('should')]
  if (!open.length) return `Subject: Integration with ${report.partner}: ready for joint testing\n\nHello,\n\nWe have the answers that we need, thank you. When can we start joint testing?\n\nRegards,\n${report.owner || '[Your name]'}\n`
  let number = 0
  const list = (findings: Finding[]) => findings.map(finding => `${number += 1}. ${finding.topic.title}: ${finding.topic.question}`).join('\n')
  const until = report.milestones[1]?.date
  return `Subject: Questions before we go live with ${report.partner}

Hello,

We are planning our integration${report.go_live ? ` and would like to go live on ${longDate(report.go_live)}` : ''}. We read your documentation and still have some questions.${until ? ` Could you answer them by ${longDate(until)}?` : ''} A link to the right page is enough.
${missing.length ? `\nWe need these before we can go live, and could not find them:\n${list(missing)}\n` : ''}${mentioned.length ? `\nYour documentation mentions these. Please confirm the details before we go live:\n${list(mentioned)}\n` : ''}${should.length ? `\nThese would help us to avoid problems later:\n${list(should)}\n` : ''}
Regards,
${report.owner || '[Your name]'}
`
}

const cell = (text: string) => text.replace(/\|/g, '\\|').replace(/[\r\n]+/g, ' ').replace(/</g, '&lt;')
const LABEL: Record<Status, string> = { clear: 'Clear', mentioned: 'Mentioned, not confirmed', missing: 'Missing', not_needed: 'Not needed' }

/** The whole plan as Markdown. */
export function planMarkdown(report: Report): string {
  const needed = report.findings.filter(finding => finding.status !== 'not_needed')
  const row = (...cells: string[]) => `| ${cells.map(cell).join(' | ')} |`
  return [
    `# Go-live plan: ${cell(report.partner)}`,
    `${KINDS[report.kind]}${report.go_live ? `. Go-live on ${longDate(report.go_live)}` : ''}${report.owner ? `. Owner: ${cell(report.owner)}` : ''}.`,
    `**${READINESS[report.readiness]}.** ${report.counts.clear} clear, ${report.counts.mentioned} to confirm, ${report.counts.missing} missing.`,
    ...(report.warnings.length ? [report.warnings.map(warning => `> ${cell(warning)}`).join('\n>\n')] : []),
    ...(report.milestones.length ? ['## Dates', 'A proposal in working days. Agree every date with the partner.', [row('Date', 'Step', 'Done when'), '| --- | --- | --- |', ...report.milestones.map(step => row(longDate(step.date), step.title, step.detail))].join('\n')] : []),
    '## What we know',
    [row('Topic', 'Needed', 'Status', 'Note or evidence'), '| --- | --- | --- | --- |', ...GROUPS.flatMap(group => report.findings.filter(finding => finding.topic.group === group).map(finding => row(`${group}: ${finding.topic.title}`, finding.topic.level === 'must' ? 'Must' : 'Should', LABEL[finding.status], [finding.note || finding.evidence[0] || finding.topic.why, finding.source ? `Source: ${finding.source}` : finding.status === 'clear' && !finding.note ? 'No source noted.' : ''].filter(Boolean).join(' '))))].join('\n'),
    '## Test checklist',
    needed.flatMap(finding => finding.topic.tests.map(item => `- [ ] **${finding.topic.title}.** ${item.do} *Expected:* ${item.expect}`)).join('\n'),
    '## Launch day',
    ['Before', ...['Live keys are in the secret store and not in code or chat.', 'The callback address and the IP allowlist are set for production.', 'Alerts exist for errors, slow answers and records that stay pending.', 'Support knows what changes, and has the partner’s escalation contact.', 'One person decides about going back, and everyone knows who.'].map(item => `- [ ] ${item}`)].join('\n'),
    ['During', ...['Start with a small group and follow the first records from start to finish on both sides.', 'Compare your totals with the partner’s after the first hour and at the end of the day.', 'Write down every problem with its time and reference.'].map(item => `- [ ] ${item}`)].join('\n'),
    ['Going back', ...['Switch the new flow off with a setting, not with a release.', 'Decide what happens to records that are still pending.', 'Tell support and the partner, and agree on the next date.'].map(item => `- [ ] ${item}`)].join('\n'),
    '## Sign-off', [row('Role', 'Name', 'Date'), '| --- | --- | --- |', row('Product or program', report.owner, ''), row('Engineering', '', ''), ...(topicsFor(report.kind).some(topic => topic.id === 'settlement') ? [row('Finance', '', '')] : []), row('Support', '', ''), row(`Partner (${report.partner})`, '', '')].join('\n'),
  ].join('\n\n') + '\n'
}

/** The test checklist for a spreadsheet. */
export function checklistCsv(report: Report): string {
  // A cell that starts with one of these runs as a formula in Excel and Google Sheets.
  const safe = (text: string) => `"${(/^[=+\-@\t\r]/.test(text) ? `'${text}` : text).replaceAll('"', '""')}"`
  const rows = report.findings.filter(finding => finding.status !== 'not_needed').flatMap(finding => finding.topic.tests.map(item => [finding.topic.group, finding.topic.title, finding.topic.level === 'must' ? 'Must' : 'Should', item.do, item.expect, LABEL[finding.status], [finding.note, finding.source].filter(Boolean).join(' '), '', '', '']))
  return '\ufeff' + [['Area', 'Topic', 'Needed', 'Test', 'Expected result', 'Documentation', 'Note', 'Result', 'Tested by', 'Date'], ...rows].map(row => row.map(safe).join(',')).join('\r\n') + '\r\n'
}
