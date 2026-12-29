import type { AreaRuleCode } from '@uplink/contracts';
import { expectTypeOf, it } from 'vitest';
import type { AreaRule } from './area-errors.ts';

it('names the same rules as the contracts, which the dashboard has words for', () => {
  expectTypeOf<AreaRule>().toEqualTypeOf<AreaRuleCode>();
});
