import { describe, expect, it } from 'vitest';
import { isKnownField, valueText } from './change-words';

const words = {
  nothing: 'nothing',
  yes: 'yes',
  no: 'no',
  number: (value: number) => value.toLocaleString('en-u-nu-latn'),
  memberName: (id: string) => (id === 'staff-1' ? 'Aram Sample' : undefined),
};

describe('valueText', () => {
  it('reads empty, yes and no, and numbers', () => {
    expect(valueText('notes', null, words)).toBe('nothing');
    expect(valueText('notes', '', words)).toBe('nothing');
    expect(valueText('isActive', false, words)).toBe('no');
    expect(valueText('usdToIqd', 1480, words)).toBe('1,480');
  });

  it('names the person an assignment points to, or keeps the value', () => {
    expect(valueText('assignedTo', 'staff-1', words)).toBe('Aram Sample');
    expect(valueText('assignedTo', 'staff-9', words)).toBe('staff-9');
    expect(valueText('status', 'won', words)).toBe('won');
  });
});

describe('isKnownField', () => {
  it('knows the fields the log names', () => {
    expect(isKnownField('assignedTo')).toBe(true);
    expect(isKnownField('somethingNew')).toBe(false);
  });
});
