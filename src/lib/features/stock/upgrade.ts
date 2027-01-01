/** Whether an error's code says that the account's plan does not have this. */
export const isUpgrade = (code: unknown) => code === 'upgrade_required';

/** For what a page let through because it did not know the plan, and the API refused. */
export const PLAN_UNCONFIRMED = 'Your plan could not be confirmed. Try again in a moment.';
