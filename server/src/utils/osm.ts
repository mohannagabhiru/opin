const osmTypes = new Map([
  ["n", "node"], ["node", "node"], ["w", "way"], ["way", "way"],
  ["r", "relation"], ["relation", "relation"],
]);

export function normalizeOsmType(value: string | null) {
  return osmTypes.get(value?.trim().toLowerCase() ?? "");
}
