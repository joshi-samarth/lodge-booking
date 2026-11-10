/**
 * Status of a room maintenance window relative to a day (YYYY-MM-DD, lodge time).
 * The end date is the check-out day, so the room is bookable again on that day.
 */
function toDay(value) {
  return new Date(value).toISOString().split('T')[0];
}

export function getBlockStatus(block, today) {
  const start = toDay(block.startDate);
  const end = toDay(block.endDate);
  if (end <= today) return { key: 'past', label: 'Finished', tone: 'neutral' };
  if (start <= today) return { key: 'active', label: 'In progress', tone: 'warning' };
  return { key: 'upcoming', label: 'Upcoming', tone: 'info' };
}
