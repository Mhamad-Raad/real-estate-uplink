import type {
  PublicHouse,
  PublicHouseFilter,
  PublicHouseSearch,
  PublicHouseSummary,
  PublicSlice,
} from '../../src/modules/listings/application/public-read-ports.ts';
import type { PublicReadDependencies } from '../../src/modules/listings/application/read-public-listings.ts';

const summaryOf = ({ photos, facts, ...house }: PublicHouse): PublicHouseSummary[] => {
  const [cover] = photos;
  return cover === undefined ? [] : [{ ...house, facts, cover }];
};

/**
 * Public houses in memory, in the order they were added. It records what it was asked for; the
 * filters, the sorts and who is public are the Postgres adapter's, tested there.
 */
export class InMemoryPublicHouses {
  readonly houses: PublicHouse[] = [];
  readonly asked: { filter: PublicHouseFilter; slice?: PublicSlice; limit?: number }[] = [];
  rateReads = 0;

  readonly search: PublicHouseSearch = {
    list: (filter, _sort, slice) => {
      this.asked.push({ filter, slice });
      const start =
        slice.after === null
          ? 0
          : this.houses.findIndex(({ code }) => code === slice.after?.code) + 1;
      const page = this.houses.slice(start, start + slice.limit);
      const last = page.at(-1);
      const hasMore = start + slice.limit < this.houses.length;
      return Promise.resolve({
        items: page.flatMap(summaryOf),
        next:
          hasMore && last !== undefined
            ? {
                sortValue: null,
                publishedAt: last.publishedAt.getTime() * 1000,
                code: last.code,
              }
            : null,
      });
    },
    pins: (filter, _sort, limit) => {
      this.asked.push({ filter, limit });
      return Promise.resolve(
        this.houses.map(({ id, code, propertyType, place, price }) => ({
          id,
          code,
          propertyType,
          ...place,
          price: { amount: price.ours, currency: price.currency },
        })),
      );
    },
    findByCode: (code) => Promise.resolve(this.houses.find((h) => h.code === code) ?? null),
    findSubject: (code) => {
      const house = this.houses.find((h) => h.code === code);
      if (house === undefined) return Promise.resolve(null);
      const { id, city, propertyType, price } = house;
      return Promise.resolve({
        id,
        cityId: city.id,
        propertyType,
        price,
        priceUsdCents: price.ours,
      });
    },
    similar: (subject, { limit }) =>
      Promise.resolve(
        this.houses
          .filter(({ id }) => id !== subject.id)
          .flatMap(summaryOf)
          .slice(0, limit),
      ),
  };

  dependencies(now: () => Date): PublicReadDependencies {
    const usdToIqd = () => {
      this.rateReads += 1;
      return Promise.resolve(1500);
    };
    return { houses: this.search, exchangeRate: { usdToIqd }, clock: { now } };
  }
}
