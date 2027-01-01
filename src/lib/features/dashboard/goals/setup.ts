// What the steps of the set-up tell each other.

/** A goal that has a name and is not saved yet. */
export interface NewGoal {
	/** Its place in the address. */
	key: string;
	kind: 'goal' | 'emergency' | 'debt';
	name: string;
}
