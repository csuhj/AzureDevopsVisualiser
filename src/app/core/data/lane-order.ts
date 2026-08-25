/**
 * Preferred workflow ordering for known states, derived from observed
 * transition frequencies in the real data (New->Active most common, Blocked
 * branches off Active, Design review sits between Active and Code review,
 * Resolved/Fixed lead into Testing/Partner Preview before Closed/Obsolete).
 * Not a closed enum: any state value not listed here is still supported and
 * simply appended after these, alphabetically, by deriveLanes().
 */
export const LANE_ORDER: readonly string[] = [
  'New',
  'Active',
  'Blocked',
  'Design review',
  'Code review',
  'Resolved',
  'Fixed',
  'Testing in progress',
  'Partner Preview',
  'Closed',
  'Obsolete',
];
