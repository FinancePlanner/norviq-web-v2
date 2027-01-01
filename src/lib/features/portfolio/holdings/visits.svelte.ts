// The forms one dialog shows, one after the other. The answer to a change can come late:
// with its form closed, or another one open. Such an answer touches nothing on screen.
// Once no form is open, what failed is told and what was saved is loaded.

import { onDestroy } from 'svelte';

export class Visits {
	/** The component is gone: nobody is there to be told anything. */
	gone = false;
	/** Why changes failed whose form was left, each to be told once. */
	#missed = $state.raw<string[]>([]);
	/** A change was saved, or may be: the page does not show it yet. */
	#outdated = $state(false);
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
		$effect(() => {
			if (!open()) this.#visit++;
		});
		$effect(() => {
			if (open() || busy()) return;
			if (this.#missed.length > 0) {
				const [first, ...rest] = this.#missed;
				this.#missed = rest;
				tell(first);
			} else if (this.#outdated) {
				this.#outdated = false;
				reload();
			}
		});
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
		else this.outdated();
	}

	/** To load the page once no form is open and nothing is left to tell. */
	outdated() {
		this.#outdated = true;
	}

	/** Whether something is still to be told. */
	get untold(): boolean {
		return this.#missed.length > 0;
	}

	/** The page is loaded by what comes next. */
	loading() {
		this.#outdated = false;
	}
}
