export declare const isDate: (text: unknown) => text is string;
export declare const weekday: (date: string) => number;
export declare const isWorkday: (date: string, holidays: ReadonlySet<string>) => boolean;
/** Moves by working days. Zero gives the same day, or the nearest working day before it. */
export declare function addWorkdays(date: string, days: number, holidays: ReadonlySet<string>): string;
/** Working days after `from`, up to and including `to`. */
export declare function workdaysBetween(from: string, to: string, holidays: ReadonlySet<string>): number;
export declare const longDate: (date: string) => string;
export declare const dayName: (date: string) => string;
