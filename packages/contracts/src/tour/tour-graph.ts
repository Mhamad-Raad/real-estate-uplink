type GraphScene = {
  readonly id: string;
  readonly links: readonly { readonly to: string }[];
  readonly hotspots: readonly { readonly id: string }[];
};
type Graph = { readonly startSceneId: string; readonly scenes: readonly GraphScene[] };

const duplicates = (values: readonly string[]) => [
  ...new Set(values.filter((value, i) => values.indexOf(value) !== i)),
];

const reachableFrom = (start: string, scenes: ReadonlyMap<string, GraphScene>) => {
  const seen = new Set<string>();
  const queue = [start];
  for (let id = queue.shift(); id !== undefined; id = queue.shift()) {
    if (seen.has(id)) continue;
    seen.add(id);
    queue.push(...(scenes.get(id)?.links.map(({ to }) => to) ?? []));
  }
  return seen;
};

const linkProblems = (scene: GraphScene, ids: ReadonlySet<string>) => [
  ...scene.links
    .filter(({ to }) => to === scene.id)
    .map(() => `Scene "${scene.id}" has a door to itself.`),
  ...scene.links
    .filter(({ to }) => to !== scene.id && !ids.has(to))
    .map(({ to }) => `Scene "${scene.id}" has a door to "${to}", which does not exist.`),
  ...duplicates(scene.hotspots.map(({ id }) => id)).map(
    (id) => `Scene "${scene.id}" has the info point "${id}" twice.`,
  ),
];

const byIdOf = (scenes: readonly GraphScene[]) => new Map(scenes.map((scene) => [scene.id, scene]));

/** The rooms no way of doors leads to from the start room, in the order of the tour. */
export const unreachableSceneIds = ({ startSceneId, scenes }: Graph): string[] => {
  const byId = byIdOf(scenes);
  const reached = reachableFrom(startSceneId, byId);
  return [...byId.keys()].filter((id) => !reached.has(id));
};

/**
 * What no saved draft may have: no start room, a room or info point twice, a door to nowhere. Rooms
 * no door leads to yet are fine, so staff can save while they still add doors.
 */
export const tourDraftProblems = ({ startSceneId, scenes }: Graph): string[] => {
  const byId = byIdOf(scenes);
  const repeated = duplicates(scenes.map(({ id }) => id)).map(
    (id) => `Scene "${id}" is listed twice.`,
  );
  if (!byId.has(startSceneId)) {
    return [...repeated, `The start scene "${startSceneId}" does not exist.`];
  }
  const ids = new Set(byId.keys());
  return [...repeated, ...scenes.flatMap((scene) => linkProblems(scene, ids))];
};

/** Everything that would leave a visitor stuck or lost. Empty when the tour can be walked. */
export const tourGraphProblems = (tour: Graph): string[] => [
  ...tourDraftProblems(tour),
  // Without a start room every room is out of reach, which says nothing more.
  ...(tour.scenes.some(({ id }) => id === tour.startSceneId) ? unreachableSceneIds(tour) : []).map(
    (id) => `Scene "${id}" cannot be reached from the start.`,
  ),
];
