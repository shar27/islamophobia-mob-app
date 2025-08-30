// UK geographical boundaries and mapping utilities
export const UK_BOUNDS = {
  center: [54.5, -2.0] as [number, number],
  zoom: 6,
  maxBounds: [
    [49.5, -8.5], // Southwest corner
    [60.5, 2.0]   // Northeast corner
  ] as [[number, number], [number, number]]
};

// Helper function to get severity color
export function getSeverityColor(severity: string): string {
  switch (severity) {
    case 'critical':
      return '#991b1b'; // Dark red
    case 'high':
      return '#dc2626'; // Red
    case 'medium':
      return '#ea580c'; // Orange
    case 'low':
      return '#16a34a'; // Green
    default:
      return '#9ca3af'; // Gray (default)
  }
}

// Helper function to format date for display
export function formatDate(date: Date | string): string {
  const d = new Date(date);
  const now = new Date();
  const diffTime = Math.abs(now.getTime() - d.getTime());
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

  if (diffDays === 1) return 'Yesterday';
  if (diffDays <= 7) return `${diffDays} days ago`;
  if (diffDays <= 30) return `${Math.ceil(diffDays / 7)} weeks ago`;
  if (diffDays <= 365) return `${Math.ceil(diffDays / 30)} months ago`;
  return `${Math.ceil(diffDays / 365)} years ago`;
}

// Helper function to get date range for filtering
export function getDateRange(period: string): { startDate: Date; endDate: Date } {
  const now = new Date();
  const endDate = new Date(now);
  let startDate = new Date(now);

  switch (period) {
    case 'week':
      startDate.setDate(now.getDate() - 7);
      break;
    case 'month':
      startDate.setMonth(now.getMonth() - 1);
      break;
    case 'quarter':
      startDate.setMonth(now.getMonth() - 3);
      break;
    case 'year':
      startDate.setFullYear(now.getFullYear() - 1);
      break;
    default:
      startDate = new Date('2020-01-01'); // All time
      break;
  }

  return { startDate, endDate };
}
