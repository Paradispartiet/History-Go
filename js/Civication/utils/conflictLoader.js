(function () {

  // This is authored, static data. Keep one request per category at a time
  // and remember missing optional packs until reload. A temporary network
  // failure or broken response must remain retryable.
  const settled = new Map();
  const pending = new Map();

  async function requestConflicts(category) {
    try {
      const res = await fetch(`data/Civication/conflicts/${category}_conflicts.json`);
      if (res.status === 404) {
        settled.set(category, null);
        return null;
      }
      if (!res.ok) return null;
      const data = await res.json();
      if (!data || !Array.isArray(data.levels)) return null;
      settled.set(category, data);
      return data;
    } catch {
      return null;
    }
  }

  async function loadConflicts(category) {
    if (!category) return null;
    if (settled.has(category)) return settled.get(category);
    if (pending.has(category)) return pending.get(category);
    const request = requestConflicts(category);
    pending.set(category, request);
    try {
      return await request;
    } finally {
      pending.delete(category);
    }
  }

  function getConflictForTier(conflictData, tierLabel) {
    if (!conflictData || !Array.isArray(conflictData.levels)) return null;

    return conflictData.levels.find(l => l.tier_label === tierLabel) || null;
  }

  window.CivicationConflicts = {
    load: loadConflicts,
    getForTier: getConflictForTier
  };

})();
