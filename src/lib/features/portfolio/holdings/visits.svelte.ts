// The forms one dialog shows, one after the other. The answer to a change can come late:
// with its form closed, or another one open. Such an answer touches nothing on screen.
// Once no form is open, what failed is told and what was saved is loaded.

import { onDestroy } from 'svelte';
import { beforeNavigate } from '$app/navigation';
import { siteAnswers } from './site-answers.js';

export class Visits {
	/** The component is gone: nobody is there to be told anything. */
	gone = false;
	/** Why changes failed whose form was left, each to be told once. */
	#missed = $state.raw<string[]>([]);
	/** A change was saved, or may be: the page does not show it yet. */
	#outdated = $state<'' | 'saved' | 'maybe'>('');
	/** Counts the loads, of this page or the next: a later one makes an earlier one needless. */
	#loads = 0;
	// Opening the dialog is a new visit, and so is closing it: a form sent in another
	// visit was left.
	#visit = 0;

	constructor({
		open,
		busy,
		tell,
		reload
	}: {
		open: () => boolean;
		/** Another form of the page is open. */
		busy: () => boolean;
		/** Opens the dialog with why a change failed. */
		tell: (message: string) => void;
		/** Loads the page again. */
		reload: () => unknown;
	}) {
		onDestroy(() => (this.gone = true));
		beforeNavigate(() => void this.#loads++);
		$effect(() => {
			if (!open()) this.#visit++;
		});
		$effect(() => {
			if (open() || busy()) return;
			if (this.#missed.length > 0) {
				const [first, ...rest] = this.#missed;
				this.#missed = rest;
				tell(first);
			} else if (this.#outdated === 'saved') {
				this.loading();
				reload();
			} else if (this.#outdated) {
				this.loading();
				void this.#reloadIfAnswered(() => open() || busy(), reload);
			}
		});
	}

	/** After no answer the connection may still be gone: the page then stays as it is. */
	async #reloadIfAnswered(taken: () => boolean, reload: () => unknown) {
		const load = this.#loads;
		const answered = await siteAnswers();
		// Another load came first, or the way to another page, which this one would stop.
		if (!answered || this.gone || load !== this.#loads) return;
		if (taken()) this.outdated();
		else reload();
	}

	/** The dialog opens, with the next form or with something to tell. */
	begin() {
		this.#visit++;
	}

	/** To ask later: whether the form on screen now was left. */
	leaving(): () => boolean {
		const visit = this.#visit;
		return () => this.gone || visit !== this.#visit;
	}

	/** The answer to a form that was left: why it failed, '' when it was saved. */
	settle(reason: string) {
		if (reason) this.#missed = [...this.#missed, reason];
		else this.#outdated = 'saved';
	}

	/** To load the page, for a change that may be done, once no form is open. */
	outdated() {
		this.#outdated ||= 'maybe';
	}

	/** Whether something is still to be told. */
	get untold(): boolean {
		return this.#missed.length > 0;
	}

	/** The page is loaded by what comes next. */
	loading() {
		this.#loads++;
		this.#outdated = '';
	}
}
