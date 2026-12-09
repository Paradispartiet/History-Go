// Shared validation for documented Story dating. Legacy integer years remain valid.
export function validateStoryDating(year: unknown, dating: any, episodeDate: unknown): string | null {
  const integer = value => typeof value === "number" && Number.isSafeInteger(value);
  const nonblank = (value: unknown): value is string => typeof value === "string" && value.trim().length > 0;
  if (dating === undefined) return integer(year) ? null : "krever heltallsår eller dokumentert dating";
  if (!dating || typeof dating !== "object" || Array.isArray(dating)) return "dating må være et objekt";
  if (year !== null) return "year må være null ved utvidet dating";
  if (!nonblank(dating.label) || !nonblank(episodeDate) || dating.label.trim() !== episodeDate.trim()) return "dating.label må samsvare med episode.date";
  const allowed = {
    approximate: ["kind", "label", "year"],
    range: ["kind", "label", "start_year", "end_year"],
    period: ["kind", "label"],
    age: ["kind", "label", "years_ago"],
    unknown: ["kind", "label", "reason"]
  };
  if (!Object.hasOwn(allowed, dating.kind)) return "ukjent dating.kind";
  if (Object.keys(dating).some(key => !allowed[dating.kind].includes(key))) return "uventet felt i dating";
  switch (dating.kind) {
    case "approximate": return integer(dating.year) ? null : "omtrentlig år må være heltall";
    case "range": return integer(dating.start_year) && integer(dating.end_year) && dating.start_year <= dating.end_year ? null : "dateringsintervall må ha ordnede heltallsgrenser";
    case "period": return null;
    case "unknown": return nonblank(dating.reason) ? null : "ukjent datering krever begrunnelse";
    case "age": return integer(dating.years_ago) && dating.years_ago > 0 ? null : "geologisk alder må være et positivt heltall";
  }
  return "ukjent dating.kind";
}
