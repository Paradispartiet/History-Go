type LabelsRuntime = Window & typeof globalThis & {
  HG_I18N?: { t?: (key: string, fallback: string) => string };
};

export function placeSheetLabel(key: string, fallback: string): string {
  try {
    return (window as LabelsRuntime).HG_I18N?.t?.(key, fallback) || fallback;
  } catch {
    return fallback;
  }
}
