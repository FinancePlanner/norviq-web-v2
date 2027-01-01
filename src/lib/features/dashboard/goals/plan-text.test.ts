import { beforeEach, expect, test, vi } from 'vitest';
import { GOAL_TEXT } from './goal-form.js';

const app = vi.hoisted(() => ({ page: { data: { locale: 'en' } } }));
vi.mock('$app/state', () => app);
const { problemText } = await import('./plan-text.js');

beforeEach(() => {
	app.page.data.locale = 'en';
});

// What the server says, what stands there with the new plan, and without it.
const MONTHS = [
	[
		'2026-12 is closed already, with the amount you confirmed then. Load the plan again.',
		'December is closed already, with the amount you confirmed then.',
		'December is closed already, with the amount you confirmed then. Load the plan again.',
		'O mês de dezembro já está fechado, com o montante que confirmou na altura.',
		'O mês de dezembro já está fechado, com o montante que confirmou na altura. Carregue o plano novamente.'
	],
	[
		'The plan is on 2027-02 now. Load it again.',
		'The plan is on February now.',
		'The plan is on February now. Load it again.',
		'O plano já está em fevereiro.',
		'O plano já está em fevereiro. Carregue-o novamente.'
	],
	[
		'The plan is now in USD. Load it again before closing the month.',
		'The plan is now in USD.',
		'The plan is now in USD. Load it again before closing the month.',
		'O plano está agora em USD.',
		'O plano está agora em USD. Carregue-o novamente antes de fechar o mês.'
	],
	[
		'A goal was deleted in the meantime. Load the plan again.',
		'A goal was deleted in the meantime.',
		'A goal was deleted in the meantime. Load the plan again.',
		'Entretanto foi eliminado um objetivo.',
		'Entretanto foi eliminado um objetivo. Carregue o plano novamente.'
	],
	[
		'2027-01 has not started yet. Close it from its first day on.',
		'January has not started yet. Close it from its first day on.',
		'January has not started yet. Close it from its first day on.',
		'O mês de janeiro ainda não começou. Feche-o a partir do primeiro dia.',
		'O mês de janeiro ainda não começou. Feche-o a partir do primeiro dia.'
	]
];
test.each(MONTHS)('a month has its name: %s', (reason, loaded, not, carregado, sem) => {
	expect([problemText(reason, true), problemText(reason, false)]).toEqual([loaded, not]);
	app.page.data.locale = 'pt-PT';
	expect([problemText(reason, true), problemText(reason, false)]).toEqual([carregado, sem]);
});

test('there are new figures only when they are there', () => {
	expect(problemText(GOAL_TEXT.planChanged, true)).toBe(GOAL_TEXT.planChanged);
	expect(problemText(GOAL_TEXT.planChanged, false)).toBe(GOAL_TEXT.planChangedOnly);
	expect(problemText(GOAL_TEXT.name, false)).toBe(GOAL_TEXT.name);
	expect(problemText('', true)).toBe('');
});
