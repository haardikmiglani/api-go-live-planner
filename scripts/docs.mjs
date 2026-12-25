// Writes docs/TOPICS.md from the topics, so that the list is never out of date. Run "npm run build" first.
import { writeFileSync } from 'node:fs'
import { GROUPS, KINDS, TOPICS } from '../dist/index.js'
const topic = ({ id, title, level, only, why, question, tests }) => `### ${title}

\`${id}\`, ${level === 'must' ? 'must-have' : 'nice to have'}${only ? `, only for ${only.map(kind => KINDS[kind].toLowerCase().replace('kyc', 'KYC')).join(' and ')}` : ''}. ${why}

**Ask:** ${question}

${tests.map(test => `**Test:** ${test.do} **Expect:** ${test.expect}`).join('\n\n')}
`
writeFileSync(new URL('../docs/TOPICS.md', import.meta.url), `# The ${TOPICS.length} go-live topics

What to ask an API partner before launch, why it matters and how to test the answer. This file is written by \`npm run docs\`. Back to the [README](../README.md).

${GROUPS.map(group => `## ${group}\n\n${TOPICS.filter(item => item.group === group).map(topic).join('\n')}`).join('\n')}`)
