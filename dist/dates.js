/** Working-day arithmetic on plain dates (YYYY-MM-DD), with no time zones to trip over. */
const DAY = 86_400_000;
export const isDate = (text) => typeof text === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(Date.parse(`${text}T00:00:00Z`)) && new Date(`${text}T00:00:00Z`).toISOString().startsWith(text);
const toTime = (date) => Date.parse(`${date}T00:00:00Z`);
const toDate = (time) => new Date(time).toISOString().slice(0, 10);
export const weekday = (date) => new Date(toTime(date)).getUTCDay();
export const isWorkday = (date, holidays) => weekday(date) !== 0 && weekday(date) !== 6 && !holidays.has(date);
/** Moves by working days. Zero gives the same day, or the nearest working day before it. */
export function addWorkdays(date, days, holidays) {
    let time = toTime(date);
    const step = days < 0 ? -DAY : DAY;
    if (days === 0) {
        while (!isWorkday(toDate(time), holidays))
            time -= DAY;
        return toDate(time);
    }
    for (let left = Math.abs(days); left > 0;) {
        time += step;
        if (isWorkday(toDate(time), holidays))
            left -= 1;
    }
    return toDate(time);
}
/** Working days after `from`, up to and including `to`. */
export function workdaysBetween(from, to, holidays) {
    let count = 0;
    for (let time = toTime(from) + DAY; time <= toTime(to); time += DAY)
        if (isWorkday(toDate(time), holidays))
            count += 1;
    return count;
}
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const longDate = (date) => { const [year, month, day] = date.split('-').map(Number); return `${DAYS[weekday(date)].slice(0, 3)}, ${day} ${MONTHS[month - 1]} ${year}`; };
export const dayName = (date) => DAYS[weekday(date)];
