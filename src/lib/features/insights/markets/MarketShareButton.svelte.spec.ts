import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import MarketShareButton from './MarketShareButton.svelte';

const app = vi.hoisted(() => ({ page: { data: { locale: 'en' } } }));
vi.mock('$app/state', () => app);

const png = () =>
	new Response(new Uint8Array([0x89, 0x50, 0x4e, 0x47]), {
		headers: { 'Content-Type': 'image/png' }
	});
const fetched = vi.fn<(url: string) => Promise<Response>>();
const shared = vi.fn<(data: ShareData) => Promise<void>>();

beforeEach(() => {
	app.page.data.locale = 'en';
	fetched.mockReset().mockImplementation(() => Promise.resolve(png()));
	shared.mockReset().mockResolvedValue();
	vi.stubGlobal('fetch', fetched);
	Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true });
	Object.defineProperty(navigator, 'share', { configurable: true, value: shared });
});
afterEach(() => {
	vi.unstubAllGlobals();
	Reflect.deleteProperty(navigator, 'canShare');
	Reflect.deleteProperty(navigator, 'share');
});

it('shares the image the server draws', async () => {
	const screen = await render(MarketShareButton, { card: 'heatmap', title: 'Heat-map' });
	await screen.getByRole('button', { name: 'Share image: Heat-map' }).click();
	await vi.waitFor(() => expect(shared).toHaveBeenCalledOnce());
	expect(fetched).toHaveBeenCalledWith('/markets/share/heatmap.png?lang=en');
	const data = shared.mock.calls[0][0];
	expect(data.files?.map((f) => [f.name, f.type])).toEqual([['norviq-heatmap.png', 'image/png']]);
	expect(data.text).toBe('Heat-map · Norviq');
	await expect.element(screen.getByRole('status')).toBeEmptyDOMElement();
});

it('asks for the image in the language of the page', async () => {
	app.page.data.locale = 'pt-PT';
	const screen = await render(MarketShareButton, { card: 'mood', title: 'Sentimento do mercado' });
	await screen.getByRole('button', { name: 'Partilhar imagem: Sentimento do mercado' }).click();
	await vi.waitFor(() =>
		expect(fetched).toHaveBeenCalledWith('/markets/share/mood.png?lang=pt-PT')
	);
});

it('says so when there is no image, and lets the person try again', async () => {
	fetched.mockResolvedValueOnce(new Response('no', { status: 502 }));
	const screen = await render(MarketShareButton, { card: 'movers', title: 'Movers' });
	const button = screen.getByRole('button');
	await button.click();
	await expect.element(screen.getByRole('status')).toHaveTextContent("Couldn't get the image");
	expect(shared).not.toHaveBeenCalled();
	await button.click();
	await vi.waitFor(() => expect(shared).toHaveBeenCalledOnce());
	await expect.element(screen.getByRole('status')).toBeEmptyDOMElement();
});

it('keeps an image that came too late and shares it on the next tap', async () => {
	shared.mockRejectedValueOnce(new DOMException('no activation', 'NotAllowedError'));
	const screen = await render(MarketShareButton, { card: 'heatmap', title: 'Heat-map' });
	const button = screen.getByRole('button');
	await button.click();
	await expect.element(screen.getByRole('status')).toHaveTextContent('Tap Share again');
	await button.click();
	await vi.waitFor(() => expect(shared).toHaveBeenCalledTimes(2));
	expect(fetched).toHaveBeenCalledOnce();
	await expect.element(screen.getByRole('status')).toBeEmptyDOMElement();
});

it('keeps the focus on the button', async () => {
	const screen = await render(MarketShareButton, { card: 'heatmap', title: 'Heat-map' });
	const button = screen.getByRole('button');
	await button.click();
	await vi.waitFor(() => expect(shared).toHaveBeenCalledOnce());
	await expect.element(button).toHaveFocus();
});

it('downloads the image where files cannot be shared', async () => {
	Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => false });
	const saved: string[] = [];
	const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
		this: HTMLAnchorElement
	) {
		saved.push(this.download);
	});
	const screen = await render(MarketShareButton, { card: 'heatmap', title: 'Heat-map' });
	await screen.getByRole('button').click();
	await vi.waitFor(() => expect(saved).toEqual(['norviq-heatmap.png']));
	expect(shared).not.toHaveBeenCalled();
	click.mockRestore();
});
