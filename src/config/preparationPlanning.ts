/**
 * A preparation starting at most this many minutes before service stays on the
 * target meal. This first version is deliberately centralized so a future
 * tenant preference can replace it without changing the placement algorithm.
 */
export const SAME_MEAL_PREPARATION_THRESHOLD_MINUTES = 60
