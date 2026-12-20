import { SetMetadata } from '@nestjs/common';

export const TURNSTILE_ACTION_KEY = 'turnstile_action_meta';

export interface TurnstileActionMetadata {
  action: string;
  skipAuthenticated?: boolean;
}

export const TurnstileAction = (
  action: string,
  options: { skipAuthenticated?: boolean } = {},
) => SetMetadata(TURNSTILE_ACTION_KEY, { action, skipAuthenticated: options.skipAuthenticated } satisfies TurnstileActionMetadata);
