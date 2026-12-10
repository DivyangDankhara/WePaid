/** Port: counting attempts, to slow down guessing. Implemented in src/infrastructure/repositories. */

export type AttemptWindow = { windowMs: number; max: number };

export interface AttemptLimiter {
  /** Whether `key` already used its `max` attempts in the current window. Records nothing. */
  blocked(key: string, window: AttemptWindow): Promise<boolean>;
  /** Records one attempt under `key`; false when this one goes over `max` in the window. */
  hit(key: string, window: AttemptWindow): Promise<boolean>;
  /** Seconds until `key`'s window ends (0 when it isn't limited). For `Retry-After`. */
  retryAfterSeconds(key: string, window: AttemptWindow): Promise<number>;
}
