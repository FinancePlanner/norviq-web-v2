import { tick } from 'svelte';
import { page } from '$app/state';
import { Feature, lockedFeatures } from '#lib/billing.js';
import type { ReceiptDraft, ReceiptDraftResponse, ReceiptSuggestion } from './expenses/types.js';
import { PhotoUnreadable, preparePhoto, qrDetector, readPhotoQR } from './receipt-photo.js';

// Reads a receipt for Record spend and Quick Add (ReceiptScanControls).
//
// A QR code is read in the browser, from the camera or from a photo, and only
// its text goes to the BFF parser (POST /expenses/receipt/parse-qr): free for
// everyone. A photo without a readable code is made smaller and uploaded to be
// read with AI (multipart field "image" to POST /expenses/receipt/ocr), which is
// Pro; a member known not to have it uploads nothing.

export interface ReceiptScanOptions {
	/**
	 * Receives what was read. The scan stays busy until it settles. After waiting for
	 * something, ask `isCurrent`: false when the scan was stopped or replaced meanwhile.
	 */
	onDraft: (
		draft: ReceiptDraft,
		suggestion: ReceiptSuggestion | undefined,
		isCurrent: () => boolean
	) => void | Promise<void>;
}

/** Entitlement known, and without photo reading. While it is unknown the server decides. */
const photoLocked = () => lockedFeatures(page.data)?.(Feature.ReceiptScan) === true;

/** How long the camera waits before it sends a code again whose reading failed. */
const RETRY_MS = 2000;

export class ReceiptScan {
	open = $state(false);
	/** A photo is being read, or the form is being filled in. */
	busy = $state(false);
	error = $state('');
	/** The photo needs Pro: the form says so and links to the plans. */
	needsPro = $state(false);
	video: HTMLVideoElement | null = $state(null);
	photoInput: HTMLInputElement | null = $state(null);
	#onDraft: ReceiptScanOptions['onDraft'];
	#scanning = false;
	#stream: MediaStream | null = null;
	#rafId: number | null = null;
	#detector: ReturnType<typeof qrDetector> = null;
	// A code stays in view after its answer: it is not sent again before `until`.
	#held = { code: '', until: 0 };
	// Moves on with every start and stop, so an answer that arrives late is dropped.
	#run = 0;

	constructor({ onDraft }: ReceiptScanOptions) {
		this.#onDraft = onDraft;
	}

	#begin(): number {
		this.stop();
		this.error = '';
		this.needsPro = false;
		this.#held = { code: '', until: 0 };
		return this.#run;
	}

	async start() {
		const run = this.#begin();
		if (!('BarcodeDetector' in window && navigator.mediaDevices?.getUserMedia)) {
			this.error = 'This browser can’t scan QR codes. Enter the expense manually.';
			return;
		}
		this.open = true;
		try {
			this.#detector = qrDetector();
			const stream = await navigator.mediaDevices.getUserMedia({
				video: { facingMode: 'environment' }
			});
			if (run !== this.#run) {
				// Cancelled while the browser asked for permission.
				stream.getTracks().forEach((track) => track.stop());
				return;
			}
			this.#stream = stream;
			await tick();
			const video = this.video;
			if (!video) throw new Error('no video element');
			video.srcObject = stream;
			await video.play();
			if (run !== this.#run) return;
			this.#scanning = true;
			void this.#tick();
		} catch {
			if (run !== this.#run) return;
			this.stop();
			this.error = 'Couldn’t access the camera. Check permissions or enter manually.';
		}
	}

	async #tick() {
		if (!this.#scanning || !this.#detector || !this.video) return;
		const run = this.#run;
		try {
			const codes = await this.#detector.detect(this.video);
			if (run !== this.#run) return;
			const value = codes && codes.length ? codes[0].rawValue : '';
			if (value && (value !== this.#held.code || Date.now() >= this.#held.until)) {
				await this.#submitPayload(value);
				return;
			}
		} catch {
			// Transient detect errors are ignored; keep scanning.
		}
		this.#rafId = requestAnimationFrame(() => void this.#tick());
	}

	async #submitPayload(payload: string) {
		const run = this.#run;
		this.#scanning = false;
		try {
			const data = await this.#parseQR(payload);
			if (run !== this.#run) return;
			if (data.recognized && data.draft) {
				this.#closeCamera();
				this.error = '';
				this.busy = true;
				await this.#deliver(data, run);
				return;
			}
			this.#held = { code: payload, until: Infinity };
			this.error = 'That QR code isn’t a recognized receipt. Try another or enter manually.';
		} catch {
			if (run !== this.#run) return;
			this.error = 'Couldn’t read that receipt. Try again or enter manually.';
			this.#held = { code: payload, until: Date.now() + RETRY_MS };
		} finally {
			if (run === this.#run) this.busy = false;
		}
		// The camera closed when the code was read, also if filling in failed.
		if (!this.open) return;
		this.#scanning = true;
		void this.#tick();
	}

	async #deliver({ draft, suggestion }: ReceiptDraftResponse, run: number) {
		if (draft) await this.#onDraft(draft, suggestion, () => run === this.#run);
	}

	async #parseQR(payload: string): Promise<ReceiptDraftResponse> {
		const resp = await fetch('/expenses/receipt/parse-qr', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ payload })
		});
		if (!resp.ok) throw new Error(`status ${resp.status}`);
		return resp.json<ReceiptDraftResponse>();
	}

	/** Reads the picked photo: its QR code when it has one, else the photo itself with AI. */
	async submitPhoto(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		if (!file) return;
		// Picking the same photo again must fire another change.
		input.value = '';
		const run = this.#begin();
		this.busy = true;
		try {
			const data = await this.#readPhoto(file);
			if (run !== this.#run || !data) return;
			if (data.recognized && data.draft) await this.#deliver(data, run);
			else this.error = 'Couldn’t read that receipt photo. Try another or enter manually.';
		} catch (err) {
			if (run !== this.#run) return;
			this.error =
				err instanceof PhotoUnreadable
					? err.message
					: 'Couldn’t scan that photo. Try again or enter manually.';
		} finally {
			if (run === this.#run) this.busy = false;
		}
	}

	/** null when there is nothing to show: Pro is needed, or the page is leaving for AI consent. */
	async #readPhoto(file: File): Promise<ReceiptDraftResponse | null> {
		const run = this.#run;
		const payload = await readPhotoQR(file);
		if (run !== this.#run) return null;
		if (payload) {
			const data = await this.#parseQR(payload);
			// Another code can be on the receipt, such as a shop's own link: then read the photo.
			if (data.recognized || run !== this.#run) return data;
		}
		if (photoLocked()) {
			this.needsPro = true;
			return null;
		}
		const image = await preparePhoto(file);
		if (run !== this.#run) return null;
		const form = new FormData();
		form.append('image', image, image.name);
		const resp = await fetch('/expenses/receipt/ocr', { method: 'POST', body: form });
		if (run !== this.#run) return null;
		if (resp.status === 402) {
			this.needsPro = true;
			return null;
		}
		if (resp.status === 403) {
			// No AI consent yet: hand the user the consent page.
			const refusal = (await resp.json().catch(() => null)) as {
				reason?: string;
				consentUrl?: string;
			} | null;
			if (refusal?.reason === 'AI_CONSENT_REQUIRED' && refusal.consentUrl) {
				window.location.assign(refusal.consentUrl);
				return null;
			}
		}
		if (!resp.ok) throw new Error(`status ${resp.status}`);
		return resp.json<ReceiptDraftResponse>();
	}

	stop() {
		this.#run += 1;
		this.busy = false;
		this.#closeCamera();
	}

	#closeCamera() {
		this.#scanning = false;
		if (this.#rafId) {
			cancelAnimationFrame(this.#rafId);
			this.#rafId = null;
		}
		if (this.#stream) {
			this.#stream.getTracks().forEach((track) => track.stop());
			this.#stream = null;
		}
		this.open = false;
	}
}
