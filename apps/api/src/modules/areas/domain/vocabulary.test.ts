import { AREA_PARENT_KIND, type AreaRuleCode } from '@uplink/contracts';
import { expect, expectTypeOf, it } from 'vitest';
import { PARENT_KIND } from './area.ts';
import type { AreaRule } from './area-errors.ts';

// The domain writes these out because it imports no package; these tests keep both in step.

it('names the same rules as the contracts, which the dashboard has words for', () => {
  expectTypeOf<AreaRule>().toEqualTypeOf<AreaRuleCode>();
});

it('puts each kind of area in the same parent kind as the contracts', () => {
  expect(PARENT_KIND).toEqual(AREA_PARENT_KIND);
});
