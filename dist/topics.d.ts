/** What a partner's API documentation has to answer before you can go live, and how to test each point. */
export declare const KINDS: {
    readonly payments: "Payments";
    readonly payouts: "Payouts";
    readonly verification: "KYC and verification";
    readonly lending: "Lending";
    readonly messaging: "Messaging";
    readonly general: "Any other API";
};
export type Kind = keyof typeof KINDS;
export declare const GROUPS: readonly ["Access", "Security", "Requests", "Callbacks", "Money", "Support"];
export type Group = (typeof GROUPS)[number];
export interface TestCase {
    do: string;
    expect: string;
}
export interface Topic {
    id: string;
    group: Group;
    title: string;
    /** "must": do not go live without an answer. */
    level: 'must' | 'should';
    why: string;
    /** Ready to send to the partner. */
    question: string;
    tests: TestCase[];
    /** Words that show the documentation mentions the topic. A mention is not yet an answer. */
    words: RegExp;
    /** Left out: every kind of integration. */
    only?: Kind[];
}
export declare const TOPICS: Topic[];
export declare const topicsFor: (kind: Kind) => Topic[];
