import { create } from 'zustand';

type SavedHouses = {
  readonly ids: ReadonlySet<string>;
  readonly toggle: (id: string) => void;
};

/**
 * The hearts on result and Home cards. The Saved feature keeps the list on the phone; when it
 * lands, its hook takes the place of this one and these cards share its list.
 */
export const useSavedHouses = create<SavedHouses>()((set) => ({
  ids: new Set(),
  toggle: (id) => {
    set(({ ids }) => {
      const next = new Set(ids);
      if (!next.delete(id)) next.add(id);
      return { ids: next };
    });
  },
}));
