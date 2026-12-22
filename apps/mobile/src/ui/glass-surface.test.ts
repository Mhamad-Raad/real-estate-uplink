import { chooseGlassSurface } from './glass-surface';
import { GLASS_MODES } from './glass-mode';

const phone = { hasLiquidGlass: true, isReduceTransparency: false, canBlur: true };

describe('chooseGlassSurface', () => {
  it('uses Liquid Glass where the phone has it', () => {
    expect(chooseGlassSurface({ ...phone, mode: 'auto' })).toBe('liquid');
  });

  it('falls back to blur, or to the tint where blur is not possible', () => {
    expect(chooseGlassSurface({ ...phone, mode: 'auto', hasLiquidGlass: false })).toBe('blur');
    expect(
      chooseGlassSurface({ ...phone, mode: 'auto', hasLiquidGlass: false, canBlur: false }),
    ).toBe('tint');
  });

  it('turns solid with Reduce Transparency', () => {
    expect(chooseGlassSurface({ ...phone, mode: 'auto', isReduceTransparency: true })).toBe(
      'solid',
    );
  });

  it('lets the team force each path', () => {
    expect(chooseGlassSurface({ ...phone, mode: 'blur' })).toBe('blur');
    expect(chooseGlassSurface({ ...phone, mode: 'blur', canBlur: false })).toBe('tint');
    expect(chooseGlassSurface({ ...phone, mode: 'tint' })).toBe('tint');
    expect(chooseGlassSurface({ ...phone, mode: 'solid' })).toBe('solid');
  });

  it('never shows Liquid Glass when a mode is forced', () => {
    const forced = GLASS_MODES.filter((mode) => mode !== 'auto');
    for (const mode of forced) expect(chooseGlassSurface({ ...phone, mode })).not.toBe('liquid');
  });
});
