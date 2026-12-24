import type { Home } from '@uplink/contracts';
import { sampleAreaId } from '@uplink/contracts/samples';
import { sampleApiForTests } from '../search/tests/render';
import { homeRows } from './home-rows';

describe('homeRows', () => {
  it('lays each section out as its layout says, and leaves empty ones out', async () => {
    const home = await sampleApiForTests().public.getHome(sampleAreaId('slemani'));
    const [first] = home.sections;
    if (!first) throw new Error('The samples have home sections.');
    const withEmpty: Home = {
      ...home,
      sections: [...home.sections, { ...first, id: 'empty', items: [] }],
    };
    const rows = homeRows(withEmpty);
    expect(rows.some(({ key }) => key.startsWith('empty'))).toBe(false);
    for (const section of home.sections) {
      const own = rows.filter(
        (row) => row.kind !== 'card' && row.section.id === section.id && row.kind !== 'title',
      );
      const cards = rows.filter(
        ({ key }) => key.startsWith(`${section.id}-`) && key !== `${section.id}-title`,
      );
      if (section.layout === 'list') expect(cards).toHaveLength(section.items.length);
      else expect(own).toHaveLength(1);
    }
    expect(new Set(rows.map(({ key }) => key)).size).toBe(rows.length);
  });
});
