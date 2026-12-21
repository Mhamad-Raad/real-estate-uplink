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

/** Everything that would leave a visitor stuck or lost. Empty when the tour can be walked. */
export const tourGraphProblems = ({ startSceneId, scenes }: Graph): string[] => {
  const byId = new Map(scenes.map((scene) => [scene.id, scene]));
  const repeated = duplicates(scenes.map(({ id }) => id)).map(
    (id) => `Scene "${id}" is listed twice.`,
  );
  if (!byId.has(startSceneId)) {
    return [...repeated, `The start scene "${startSceneId}" does not exist.`];
  }
  const reached = reachableFrom(startSceneId, byId);
  return [
    ...repeated,
    ...scenes.flatMap((scene) => linkProblems(scene, new Set(byId.keys()))),
    ...[...byId.keys()]
      .filter((id) => !reached.has(id))
      .map((id) => `Scene "${id}" cannot be reached from the start.`),
  ];
};
