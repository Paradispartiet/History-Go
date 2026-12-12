// Expand only explicit fauna packs, never ordinary species/group records.
export function expandFaunaPacks(rows) {
  return rows.flatMap(row => {
    if (row?.kind !== "emne_pack") return [row];
    if (!Array.isArray(row.items)) throw new TypeError("Fauna pack missing items: " + (row.id ?? "(unknown)"));
    return expandFaunaPacks(row.items);
  });
}
