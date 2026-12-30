import type { SettingsRuleCode } from '@uplink/contracts';
import { expectTypeOf, it } from 'vitest';
import type { SettingsRule } from './settings-errors.ts';

it('names the same rules as the contracts, which the dashboard has words for', () => {
  expectTypeOf<SettingsRule>().toEqualTypeOf<SettingsRuleCode>();
});
