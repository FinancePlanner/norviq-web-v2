import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import CompareCompanies from './CompareCompanies.svelte';

const app = vi.hoisted(() => ({ page: { data: { locale: 'en' } } }));
vi.mock('$app/state', () => app);

const png = () =>
	Promise.resolve(
		new Response(new Uint8Array([0x89, 0x50, 0x4e, 0x47]), {
			headers: { 'Content-Type': 'image/png' }
		})
	);
const image = vi.fn<(url: string) => Promise<Response>>();
const search = vi.fn<(url: string) => Promise<Response>>();
const shared = vi.fn<(data: ShareData) => Promise<void>>();
const onchange = vi.fn<(symbols: string[]) => void | Promise<void>>();

beforeEach(() => {
	app.page.data.locale = 'en';
	image.mockReset().mockImplementation(png);
	search.mockReset().mockImplementation(() =>
		Promise.resolve(
			Response.json([
				{ symbol: 'NVDA', name: 'NVIDIA Corp' },
				{ symbol: 'AMD', name: 'Advanced Micro Devices' },
				{ symbol: 'AMD', name: 'Twice' },
				{ symbol: '7203.T', name: 'Toyota' }
			])
		)
	);
	shared.mockReset().mockResolvedValue();
	onchange.mockReset();
	vi.stubGlobal('fetch', (url: string) => (url.startsWith('/api/') ? search(url) : image(url)));
	Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true });
	Object.defineProperty(navigator, 'share', { configurable: true, value: shared });
});
afterEach(() => {
	vi.unstubAllGlobals();
	Reflect.deleteProperty(navigator, 'canShare');
	Reflect.deleteProperty(navigator, 'share');
});

it('shares the file it shows', async () => {
	const screen = await render(CompareCompanies, { symbols: ['NVDA', 'AMD'], onchange });
	await expect.element(screen.getByRole('img', { name: 'Comparison of NVDA, AMD' })).toBeVisible();
	await screen.getByRole('button', { name: 'Share image' }).click();
	await vi.waitFor(() => expect(shared).toHaveBeenCalledOnce());
	const data = shared.mock.calls[0][0];
	expect(data.files?.map((f) => f.name)).toEqual(['norviq-nvda-amd.png']);
	expect(data.text).toBe('NVDA vs AMD · https://www.norviq.org/compare/nvda-vs-amd');
	expect(image).toHaveBeenCalledOnce();
});

it('copies the image, then opens the composer with the text', async () => {
	const order: string[] = [];
	const write = vi.spyOn(navigator.clipboard, 'write').mockImplementation(() => {
		order.push('copy');
		return Promise.resolve();
	});
	const open = vi.spyOn(window, 'open').mockImplementation((url) => {
		order.push(String(url));
		return null;
	});
	const screen = await render(CompareCompanies, { symbols: ['NVDA', 'BRK.B'], onchange });
	await screen.getByRole('button', { name: 'Share on X' }).click();
	await expect.element(screen.getByText('Image copied. Paste it into your post.')).toBeVisible();
	await vi.waitFor(() => expect(order).toHaveLength(2));
	expect(order[0]).toBe('copy');
	// For a browser that blocks the window.
	await expect
		.element(screen.getByRole('link', { name: 'Open X' }))
		.toHaveAttribute('href', order[1]);
	const composer = new URL(order[1]).searchParams;
	expect(composer.get('text')).toBe('$NVDA vs $BRK.B');
	expect(composer.get('url')).toContain('https://www.norviq.org/compare/nvda-vs-brk.b?');
	expect(write.mock.calls[0][0][0].types).toEqual(['image/png']);
	write.mockRestore();
	open.mockRestore();
});

it('downloads the image where it cannot be copied', async () => {
	const write = vi.spyOn(navigator.clipboard, 'write').mockRejectedValue(new Error('denied'));
	const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
	const screen = await render(CompareCompanies, { symbols: ['NVDA', 'AMD'], onchange });
	await screen.getByRole('button', { name: 'Copy image' }).click();
	await expect.element(screen.getByText('Image downloaded. Attach it to your post.')).toBeVisible();
	expect(click).toHaveBeenCalledOnce();
	write.mockRestore();
	click.mockRestore();
});

it('copies the address of the public page, in the language of the image', async () => {
	app.page.data.locale = 'pt-PT';
	const write = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
	const screen = await render(CompareCompanies, { symbols: ['NVDA', 'AMD'], onchange });
	await screen.getByRole('button', { name: 'Copiar link' }).click();
	await expect
		.element(screen.getByText('Link copiado. Qualquer pessoa o pode abrir.'))
		.toBeVisible();
	expect(write).toHaveBeenCalledWith('https://www.norviq.org/compare/nvda-vs-amd?lang=pt-PT');
	write.mockRestore();
});

it('shows the address where it cannot be copied', async () => {
	const write = vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('denied'));
	const screen = await render(CompareCompanies, { symbols: ['NVDA', 'AMD'], onchange });
	await screen.getByRole('button', { name: 'Copy link' }).click();
	const address = 'https://www.norviq.org/compare/nvda-vs-amd';
	await expect
		.element(screen.getByRole('link', { name: address }))
		.toHaveAttribute('href', address);
	write.mockRestore();
});

it('says that it downloads where files cannot be shared', async () => {
	Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => false });
	const screen = await render(CompareCompanies, { symbols: ['NVDA', 'AMD'], onchange });
	await expect.element(screen.getByRole('button', { name: 'Download image' })).toBeVisible();
	await expect.element(screen.getByRole('button', { name: 'Share image' })).not.toBeInTheDocument();
});

it('asks for no image before there are two companies', async () => {
	const screen = await render(CompareCompanies, { symbols: ['NVDA'], onchange });
	await expect.element(screen.getByText('Choose two or three companies.')).toBeVisible();
	expect(image).not.toHaveBeenCalled();
	await expect.element(screen.getByRole('button', { name: 'Share image' })).not.toBeInTheDocument();
});

it('adds a company from the search, without those already chosen or not covered', async () => {
	const screen = await render(CompareCompanies, { symbols: ['NVDA'], onchange });
	await screen.getByRole('searchbox').fill('micro');
	const add = screen.getByRole('button', { name: /^Add / });
	await expect.element(add).toHaveAccessibleName('Add AMD');
	await add.click();
	expect(onchange).toHaveBeenCalledWith(['NVDA', 'AMD']);
	expect(search).toHaveBeenCalledWith('/api/v1/assets/search?limit=8&q=micro');
	await expect.element(screen.getByRole('searchbox')).toHaveValue('');
});

it('removes a company, and stops at three', async () => {
	const screen = await render(CompareCompanies, { symbols: ['NVDA', 'AMD', 'AVGO'], onchange });
	await expect.element(screen.getByRole('searchbox')).not.toBeInTheDocument();
	await screen.getByRole('button', { name: 'Remove AMD' }).click();
	expect(onchange).toHaveBeenCalledWith(['NVDA', 'AVGO']);
});

it('keeps the keyboard at the companies', async () => {
	const screen = await render(CompareCompanies, { symbols: ['NVDA'], onchange });
	onchange.mockImplementation((symbols) => screen.rerender({ symbols }));
	await screen.getByRole('searchbox').fill('micro');
	await expect.element(screen.getByRole('button', { name: 'Add AMD' })).toBeVisible();
	await userEvent.keyboard('{Tab}{Enter}');
	await expect.element(screen.getByRole('button', { name: 'Remove AMD' })).toHaveFocus();
	await userEvent.keyboard('{Enter}');
	await expect.element(screen.getByRole('button', { name: 'Remove NVDA' })).toHaveFocus();
	await userEvent.keyboard('{Enter}');
	await expect.element(screen.getByRole('searchbox')).toHaveFocus();
});

it('names the company it has no figures for', async () => {
	image.mockResolvedValue(Response.json({ symbol: 'TSM' }, { status: 422 }));
	const screen = await render(CompareCompanies, { symbols: ['NVDA', 'TSM'], onchange });
	await expect
		.element(screen.getByRole('status'))
		.toHaveTextContent('We don’t have complete figures for TSM.');
	await expect.element(screen.getByRole('button', { name: 'Share image' })).not.toBeInTheDocument();
});

it('tries again after a failure', async () => {
	image.mockResolvedValueOnce(new Response('no', { status: 502 }));
	const screen = await render(CompareCompanies, { symbols: ['NVDA', 'AMD'], onchange });
	await screen.getByRole('button', { name: 'Try again' }).click();
	await expect.element(screen.getByRole('button', { name: 'Share image' })).toBeVisible();
	await expect.element(screen.getByRole('status')).toHaveTextContent('The image is ready.');
	await expect.element(screen.getByRole('heading', { name: 'NVDA vs AMD' })).toHaveFocus();
	expect(image).toHaveBeenCalledTimes(2);
});

it('says when the search is down', async () => {
	search.mockResolvedValue(new Response('no', { status: 503 }));
	const screen = await render(CompareCompanies, { symbols: [], onchange });
	await screen.getByRole('searchbox').fill('micro');
	await expect.element(screen.getByText('Search is unavailable.')).toBeVisible();
	search.mockResolvedValue(Response.json([{ symbol: 'AMD', name: 'AMD' }]));
	await screen.getByRole('button', { name: 'Try again' }).click();
	await expect.element(screen.getByRole('button', { name: 'Add AMD' })).toBeVisible();
});

// An answer for companies that are no longer chosen must not be shown.
it('drops an image that comes late', async () => {
	let answer = (_: Response) => {};
	image.mockImplementationOnce(
		() =>
			new Promise((resolve) => {
				answer = resolve;
			})
	);
	const screen = await render(CompareCompanies, { symbols: ['NVDA', 'TSM'], onchange });
	await vi.waitFor(() => expect(image).toHaveBeenCalledOnce());
	await screen.rerender({ symbols: ['NVDA', 'AMD'] });
	await expect.element(screen.getByRole('img', { name: 'Comparison of NVDA, AMD' })).toBeVisible();
	answer(Response.json({ symbol: 'TSM' }, { status: 422 }));
	await new Promise((resolve) => {
		setTimeout(resolve, 20);
	});
	await expect.element(screen.getByRole('button', { name: 'Share image' })).toBeVisible();
});

it('speaks Portuguese', async () => {
	app.page.data.locale = 'pt-PT';
	const screen = await render(CompareCompanies, { symbols: ['NVDA', 'AMD'], onchange });
	await expect.element(screen.getByRole('button', { name: 'Partilhar imagem' })).toBeVisible();
	expect(image.mock.calls[0][0]).toContain('lang=pt-PT');
	image.mockResolvedValue(Response.json({ symbol: 'TSM' }, { status: 422 }));
	await screen.rerender({ symbols: ['NVDA', 'TSM'] });
	await expect.element(screen.getByRole('status')).toHaveTextContent('TSM. Remova');
});
