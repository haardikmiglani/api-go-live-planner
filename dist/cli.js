#!/usr/bin/env node
import { readFileSync, writeFileSync } from 'node:fs';
import { checklistCsv, KINDS, partnerEmail, planMarkdown, READINESS, review, TOPICS } from "./index.js";
const HELP = `api-go-live-planner: what is missing before you go live with a partner API

  api-go-live-planner DOCS... [options]

  DOCS                   documentation as text, Markdown, HTML or OpenAPI JSON
  --kind KIND            ${Object.keys(KINDS).join(', ')}
  --partner NAME         used in the plan and the email
  --owner NAME           your name
  --start DATE           the day the work begins (default: today)
  --go-live DATE         adds a dated plan, such as 2027-02-16
  --answers FILE         JSON with what you already know, by topic. With a "partner" in
                         the file, it is refused for any other partner
  --plan FILE.md         write the full plan
  --email FILE.txt       write the questions for the partner
  --checklist FILE.csv   write the test checklist
  --json                 print the report as JSON
  --topics               list every topic

Exit codes: 0 every must-have is answered, 1 something is open, 2 the input could not be read.
It works offline. Your documentation is not sent anywhere.
`;
/** The file holds the answers by topic, or { "partner": "...", "answers": { ... } }. With a partner, it only works for that partner. */
function readAnswers(file, partner) {
    let data;
    try {
        data = JSON.parse(readFileSync(file, 'utf8'));
    }
    catch (error) {
        throw new Error(`${file}: ${error.message}`);
    }
    const { answers, partner: owner } = (data ?? {});
    if (answers === undefined)
        return data;
    const same = (name) => String(name ?? '').trim().toLowerCase();
    if (owner !== undefined && same(owner) !== same(partner))
        throw new Error(`${file} has the answers of ${JSON.stringify(owner)}, but this review is for ${partner ? JSON.stringify(partner) : 'no named partner'}. Use --partner, or confirm the answers for this partner in a new file.`);
    return answers;
}
function main(args) {
    const options = {};
    const files = [];
    const values = ['kind', 'partner', 'owner', 'start', 'go-live', 'answers', 'plan', 'email', 'checklist'];
    let json = false;
    for (let i = 0; i < args.length; i++) {
        const name = args[i].replace(/^--/, '');
        if (args[i] === '--help' || args[i] === '-h') {
            console.log(HELP);
            return 0;
        }
        if (args[i] === '--topics') {
            for (const topic of TOPICS)
                console.log(`${topic.id.padEnd(18)} ${topic.level.padEnd(7)} ${topic.title}\n${' '.repeat(27)}${topic.question}`);
            return 0;
        }
        if (args[i] === '--json')
            json = true;
        else if (args[i].startsWith('--') && values.includes(name)) {
            if (args[i + 1] === undefined) {
                console.error(`${args[i]} needs a value.`);
                return 2;
            }
            options[name] = args[++i];
        }
        else if (args[i].startsWith('-')) {
            console.error(`Unknown option ${args[i]}. Try --help.`);
            return 2;
        }
        else
            files.push(args[i]);
    }
    if (!files.length && !options.answers) {
        console.error(HELP);
        return 2;
    }
    try {
        const now = new Date();
        const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
        const report = review({
            docs: files.map(file => readFileSync(file, 'utf8')).join('\n\n'), kind: options.kind, partner: options.partner, owner: options.owner,
            ...(options.answers ? { answers: readAnswers(options.answers, options.partner) } : {}),
            ...(options['go-live'] ? { go_live: options['go-live'], start: options.start ?? today } : {}),
        });
        for (const message of report.errors)
            console.error(`✗ ${message}`);
        if (!report.valid)
            return 2;
        for (const message of report.warnings)
            console.error(`! ${message}`);
        if (options.plan)
            writeFileSync(options.plan, planMarkdown(report));
        if (options.email)
            writeFileSync(options.email, partnerEmail(report));
        if (options.checklist)
            writeFileSync(options.checklist, checklistCsv(report));
        if (json)
            console.log(JSON.stringify({ ...report, findings: report.findings.map(({ topic, ...rest }) => ({ topic: topic.id, title: topic.title, level: topic.level, ...rest })) }, null, 2));
        else {
            console.log(`${READINESS[report.readiness]}\n`);
            for (const { topic, status, evidence } of report.findings)
                console.log(`${{ clear: '✓', mentioned: '?', missing: '✗', not_needed: '-' }[status]} ${topic.level === 'must' ? 'must  ' : 'should'} ${topic.title}${evidence[0] ? `\n           ${evidence[0]}` : ''}`);
            console.log(`\n${report.counts.missing} missing, ${report.counts.mentioned} to confirm, ${report.counts.clear} clear`);
        }
        return report.readiness === 'ready' ? 0 : 1;
    }
    catch (error) {
        console.error(error.message);
        return 2;
    }
}
process.exitCode = main(process.argv.slice(2));
