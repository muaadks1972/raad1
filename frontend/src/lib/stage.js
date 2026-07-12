/**
 * Consistent display name for a "stage" (formerly section+grade_level).
 * The system is being migrated from split (grade_level + name) to unified (name only).
 * This helper handles BOTH old and new records gracefully.
 */
export function stageDisplayName(section) {
  if (!section) return "—";
  const gl = (section.grade_level || "").trim();
  const nm = (section.name || "").trim();
  if (gl && nm && !nm.includes(gl)) return `${gl} - ${nm}`;
  return nm || gl || "—";
}

/**
 * Find a stage by id and return its display name, or "—" if not found.
 */
export function stageName(sections, id) {
  const s = (sections || []).find((x) => x.id === id);
  return stageDisplayName(s);
}
