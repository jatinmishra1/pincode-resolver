/** Office levels, highest first. The order decides which level represents a pincode. */
const LEVELS = ['HO', 'PO', 'BO'];

export function findTopOffices(offices) {
  const located = offices.filter((office) => office.latitude !== null && office.longitude !== null);
  for (const level of LEVELS) {
    const atLevel = located.filter((office) => office.type === level);
    if (atLevel.length > 0) return { level, offices: atLevel };
  }
  return null;
}
