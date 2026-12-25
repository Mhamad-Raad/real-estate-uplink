import type {
  AreaRepository,
  StoredAreaFields,
} from '../../src/modules/areas/application/ports.ts';
import type { Area } from '../../src/modules/areas/domain/area.ts';

const fieldsOf = ({ searchText, ...fields }: StoredAreaFields) => ({ fields, searchText });

/** Same rules as the Postgres repository, kept in maps. */
export class InMemoryAreaRepository implements AreaRepository {
  readonly rows = new Map<string, Area>();
  readonly searchTexts = new Map<string, string>();
  readonly #now: () => Date;
  #ids = 0;

  constructor(now: () => Date) {
    this.#now = now;
  }

  /** Adds an area as if it were already saved. */
  seed(area: Area) {
    this.rows.set(area.id, area);
    return area;
  }

  readonly list: AreaRepository['list'] = ({ cityId, activeOnly }) =>
    Promise.resolve(
      [...this.rows.values()].filter(
        (area) =>
          (!activeOnly || area.archivedAt === null) &&
          (cityId === undefined ||
            (area.id === cityId && area.kind === 'city') ||
            (area.parentId === cityId && area.kind === 'neighborhood')),
      ),
    );

  readonly findById: AreaRepository['findById'] = (id) =>
    Promise.resolve(this.rows.get(id) ?? null);

  readonly hasChildren: AreaRepository['hasChildren'] = (id, { activeOnly }) =>
    Promise.resolve(
      [...this.rows.values()].some(
        (area) => area.parentId === id && (!activeOnly || area.archivedAt === null),
      ),
    );

  readonly insert: AreaRepository['insert'] = (stored) => {
    this.#ids += 1;
    const id = `00000000-0000-7000-8000-${String(this.#ids).padStart(12, '0')}`;
    const { fields, searchText } = fieldsOf(stored);
    const area = { ...fields, id, archivedAt: null, version: 1, updatedAt: this.#now() };
    this.rows.set(id, area);
    this.searchTexts.set(id, searchText);
    return Promise.resolve(area);
  };

  #versioned(id: string, version: number, change: Partial<Area>) {
    const row = this.rows.get(id);
    if (row?.version !== version) return Promise.resolve(null);
    const next = { ...row, ...change, version: version + 1, updatedAt: this.#now() };
    this.rows.set(id, next);
    return Promise.resolve(next);
  }

  readonly update: AreaRepository['update'] = (id, version, stored) => {
    const { fields, searchText } = fieldsOf(stored);
    this.searchTexts.set(id, searchText);
    return this.#versioned(id, version, fields);
  };

  readonly setArchivedAt: AreaRepository['setArchivedAt'] = (id, version, archivedAt) =>
    this.#versioned(id, version, { archivedAt });
}
