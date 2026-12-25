import { type Kind, type Topic } from './topics.ts';
export { GROUPS, KINDS, TOPICS, topicsFor, type Group, type Kind, type TestCase, type Topic } from './topics.ts';
/** clear: answered. mentioned: the words are there, but nobody has confirmed the answer. missing: nothing found. not_needed: does not apply. */
export type Status = 'clear' | 'mentioned' | 'missing' | 'not_needed';
export declare const STATUSES: Status[];
export interface Answer {
    status: Status;
    note?: string;
    source?: string;
}
export interface Input {
    partner?: unknown;
    kind?: unknown;
    /** Documentation as text, Markdown, HTML or an OpenAPI file. */
    docs?: unknown;
    /** What a person or an assistant already knows, by topic. It wins over what the scan finds. */
    answers?: unknown;
    /** YYYY-MM-DD. */
    start?: unknown;
    go_live?: unknown;
    holidays?: unknown;
    owner?: unknown;
}
export interface Finding {
    topic: Topic;
    status: Status;
    note: string;
    source: string;
    evidence: string[];
}
export interface Milestone {
    date: string;
    title: string;
    detail: string;
}
export interface Report {
    valid: boolean;
    errors: string[];
    warnings: string[];
    partner: string;
    kind: Kind;
    owner: string;
    format: 'none' | 'text' | 'openapi';
    endpoints: number;
    findings: Finding[];
    counts: Record<Status, number>;
    /** "not_ready": a must-have is missing. "ask_first": something still needs confirming. */
    readiness: 'not_ready' | 'ask_first' | 'ready';
    milestones: Milestone[];
    go_live: string;
}
export declare const MAX_DOCS = 2000000;
/** Looks for every topic and keeps up to two lines as evidence. A mention is never reported as an answer. */
export declare function scanDocs(docs: string, kind?: Kind): {
    format: "text" | "openapi";
    endpoints: number;
    evidence: Map<string, string[]>;
};
export declare function review(input: unknown): Report;
export declare const READINESS: Record<Report['readiness'], string>;
/** An email to the partner with only the questions that are still open. */
export declare function partnerEmail(report: Report): string;
/** The whole plan as Markdown. */
export declare function planMarkdown(report: Report): string;
/** The test checklist for a spreadsheet. */
export declare function checklistCsv(report: Report): string;
