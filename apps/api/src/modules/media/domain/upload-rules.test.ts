import { describe, expect, it } from 'vitest';
import { MediaRuleError } from './media-errors.ts';
import {
  linkSecondsLeft,
  missingParts,
  partSizesOf,
  ensureUploadAllowed,
  ensureUploadComplete,
  MAX_FILES,
  planParts,
  rawKeyOf,
  UPLOAD_LIMITS,
} from './upload-rules.ts';

const MIB = 1024 * 1024;

const ruleOf = (call: () => void) => {
  try {
    call();
  } catch (error) {
    if (error instanceof MediaRuleError) return error.rule;
    throw error;
  }
  return null;
};

describe('upload rules', () => {
  it('take only the types of each kind', () => {
    const photo = { kind: 'photo', bytes: 10 } as const;
    expect(
      ruleOf(() => {
        ensureUploadAllowed({ ...photo, contentType: 'image/webp' }, 0);
      }),
    ).toBeNull();
    expect(
      ruleOf(() => {
        ensureUploadAllowed({ ...photo, contentType: 'application/pdf' }, 0);
      }),
    ).toBe('type_not_allowed');
    const document = { kind: 'document', bytes: 10 } as const;
    expect(
      ruleOf(() => {
        ensureUploadAllowed({ ...document, contentType: 'image/webp' }, 0);
      }),
    ).toBe('type_not_allowed');
    expect(
      ruleOf(() => {
        ensureUploadAllowed({ ...document, contentType: 'application/pdf' }, 0);
      }),
    ).toBeNull();
  });

  it('refuse an empty file and one over the kind’s size', () => {
    const at = (kind: 'photo' | 'panorama' | 'document', bytes: number) =>
      ruleOf(() => {
        ensureUploadAllowed({ kind, contentType: 'image/jpeg', bytes }, 0);
      });
    expect(at('photo', 0)).toBe('file_too_large');
    expect(at('photo', 1.5)).toBe('file_too_large');
    expect(at('photo', UPLOAD_LIMITS.photo.maxBytes)).toBeNull();
    expect(at('photo', UPLOAD_LIMITS.photo.maxBytes + 1)).toBe('file_too_large');
    expect(at('panorama', UPLOAD_LIMITS.panorama.maxBytes + 1)).toBe('file_too_large');
    expect(at('document', UPLOAD_LIMITS.document.maxBytes + 1)).toBe('file_too_large');
  });

  it('refuse one file too many', () => {
    const photo = { kind: 'photo', contentType: 'image/jpeg', bytes: 10 } as const;
    expect(
      ruleOf(() => {
        ensureUploadAllowed(photo, MAX_FILES.photo - 1);
      }),
    ).toBeNull();
    expect(
      ruleOf(() => {
        ensureUploadAllowed(photo, MAX_FILES.photo);
      }),
    ).toBe('too_many_files');
  });

  it('plan parts of at least 8 MiB, the last with the rest', () => {
    expect(planParts(1)).toEqual({ partSize: 8 * MIB, count: 1 });
    expect(planParts(8 * MIB)).toEqual({ partSize: 8 * MIB, count: 1 });
    expect(planParts(8 * MIB + 1)).toEqual({ partSize: 8 * MIB, count: 2 });
    expect(planParts(80 * MIB)).toEqual({ partSize: 8 * MIB, count: 10 });
    expect(partSizesOf(1)).toEqual([1]);
    expect(partSizesOf(16 * MIB)).toEqual([8 * MIB, 8 * MIB]);
    expect(partSizesOf(8 * MIB + 1)).toEqual([8 * MIB, 1]);
  });

  it('accept the parts only when they are exactly the plan', () => {
    const bytes = 8 * MIB + 5;
    const full = [
      { number: 2, size: 5 },
      { number: 1, size: 8 * MIB },
    ];
    expect(
      ruleOf(() => {
        ensureUploadComplete(bytes, full);
      }),
    ).toBeNull();
    expect(
      ruleOf(() => {
        ensureUploadComplete(bytes, full.slice(1));
      }),
    ).toBe('upload_incomplete');
    expect(
      ruleOf(() => {
        ensureUploadComplete(bytes, [
          { number: 1, size: 8 * MIB },
          { number: 2, size: 6 },
        ]);
      }),
    ).toBe('upload_incomplete');
    expect(
      ruleOf(() => {
        ensureUploadComplete(bytes, [...full, { number: 3, size: 1 }]);
      }),
    ).toBe('upload_incomplete');
    expect(
      ruleOf(() => {
        ensureUploadComplete(bytes, [
          { number: 1, size: 8 * MIB - 1 },
          { number: 2, size: 6 },
        ]);
      }),
    ).toBe('upload_incomplete');
    expect(
      ruleOf(() => {
        ensureUploadComplete(10, []);
      }),
    ).toBe('upload_incomplete');
  });

  it('name the parts not sent yet, each with its planned size', () => {
    const bytes = 16 * MIB + 5;
    const [one, two, three] = [
      { number: 1, size: 8 * MIB },
      { number: 2, size: 8 * MIB },
      { number: 3, size: 5 },
    ];
    expect(missingParts(bytes, [])).toEqual([one, two, three]);
    expect(missingParts(bytes, [two])).toEqual([one, three]);
    expect(missingParts(bytes, [one, { number: 2, size: 4 }, three])).toEqual([two]);
    expect(missingParts(bytes, [three, two, one])).toEqual([]);
  });

  it('never let a link outlive its upload', () => {
    const started = new Date('2026-12-24T10:00:00Z');
    const after = (minutes: number) => new Date(started.getTime() + minutes * 60_000);
    expect(linkSecondsLeft(started, after(0))).toBe(15 * 60);
    expect(linkSecondsLeft(started, after(45))).toBe(15 * 60);
    expect(linkSecondsLeft(started, after(58))).toBe(2 * 60);
    expect(
      ruleOf(() => {
        linkSecondsLeft(started, after(60));
      }),
    ).toBe('upload_expired');
  });

  it('choose the key itself', () => {
    expect(rawKeyOf('l', 'm')).toBe('raw/l/m');
  });
});
