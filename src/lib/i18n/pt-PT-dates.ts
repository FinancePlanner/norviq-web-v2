// Rewrites a finished English date ("Dec 21, 2026", "December 2026") in
// Portuguese. The formatters across the app write English in a few fixed
// shapes; doing it here covers them all. Only whole strings match, so prose that
// mentions a month is left alone, and so is a bare "May", which may be a name.
const MONTHS = [
	'janeiro',
	'fevereiro',
	'março',
	'abril',
	'maio',
	'junho',
	'julho',
	'agosto',
	'setembro',
	'outubro',
	'novembro',
	'dezembro'
];
const EN = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const DAYS: Record<string, string> = {
	Mon: 'segunda-feira',
	Tue: 'terça-feira',
	Wed: 'quarta-feira',
	Thu: 'quinta-feira',
	Fri: 'sexta-feira',
	Sat: 'sábado',
	Sun: 'domingo'
};
const MONTH =
	'(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)';
const DAY = '(\\d{1,2}(?: ?[–-] ?\\d{1,2})?)';
const WEEKDAY = '(?:((?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day|Mon|Tue|Wed|Thu|Fri|Sat|Sun),? )?';
const TIME = '(,? (?:· )?\\d{1,2}:\\d{2}(?: UTC)?)?';
const MONTH_FIRST = new RegExp(`^${WEEKDAY}${MONTH} ${DAY}(?:, (\\d{4}))?${TIME}$`);
const DAY_FIRST = new RegExp(`^${WEEKDAY}${DAY} ${MONTH}(?: (\\d{4}))?${TIME}$`);
const MONTH_YEAR = new RegExp(`^${MONTH} (\\d{4})$`);

function compose(
	weekday: string | undefined,
	day: string | undefined,
	month: string,
	year: string | undefined,
	time = ''
): string {
	const name = MONTHS[EN.indexOf(month.slice(0, 3).toLowerCase())];
	// "May" is both the short and the long form; it reads right as either.
	const long = month.length > 3;
	const parts = [day, long ? name : name.slice(0, 3), year].filter(Boolean);
	const date = parts.join(long ? ' de ' : ' ');
	return `${weekday ? `${DAYS[weekday.slice(0, 3)]}, ` : ''}${date}${time}`;
}

export function portugueseDate(text: string): string {
	let m = MONTH_YEAR.exec(text);
	if (m) return compose(undefined, undefined, m[1], m[2]);
	m = MONTH_FIRST.exec(text);
	if (m) return compose(m[1], m[3], m[2], m[4], m[5]);
	m = DAY_FIRST.exec(text);
	if (m) return compose(m[1], m[2], m[3], m[4], m[5]);
	return text;
}
