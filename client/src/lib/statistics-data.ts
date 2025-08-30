// Islamophobia UK Statistics Data
// Source: Tell MAMA, Home Office, Reuters, The Guardian, Hertfordshire Constabulary

export interface StatisticRecord {
  id: string;
  metric: string;
  value: number;
  unit: string;
  location: string;
  periodStart: string;
  periodEnd: string;
  notes: string;
  source: string;
  sourceUrl: string;
}

export const statisticsData: StatisticRecord[] = [
  {
    id: "tellmama_2024_total_reports",
    metric: "Total anti-Muslim cases reported",
    value: 6313,
    unit: "cases",
    location: "UK",
    periodStart: "2024-01-01",
    periodEnd: "2024-12-31",
    notes: "Highest annual total since Tell MAMA began.",
    source: "Tell MAMA",
    sourceUrl: "https://tellmamauk.org/tell-mama-records-the-highest-number-of-anti-muslim-hate-cases-in-2024-since-its-founding/"
  },
  {
    id: "tellmama_2024_verified_incidents",
    metric: "Verified anti-Muslim incidents",
    value: 5837,
    unit: "incidents",
    location: "UK",
    periodStart: "2024-01-01",
    periodEnd: "2024-12-31",
    notes: "Subset of total reports verified by Tell MAMA.",
    source: "Reuters (Tell MAMA data)",
    sourceUrl: "https://www.reuters.com/world/uk/israel-gaza-war-fuels-record-level-anti-muslim-hatred-britain-monitoring-group-2025-02-19/"
  },
  {
    id: "tellmama_2024_assault_increase",
    metric: "Year-on-year change in Islamophobic assaults",
    value: 73,
    unit: "percent",
    location: "UK",
    periodStart: "2023-01-01",
    periodEnd: "2024-12-31",
    notes: "Increase in assaults category 2024 vs 2023.",
    source: "The Guardian (Tell MAMA data)",
    sourceUrl: "https://www.theguardian.com/news/2025/feb/19/uk-islamophobic-assaults-surged-by-73-in-2024-anti-hate-charity-reports"
  },
  {
    id: "tellmama_2024_threatening_behaviour_increase",
    metric: "Increase in 'threatening behaviour' (street-based)",
    value: 715,
    unit: "percent",
    location: "UK",
    periodStart: "2023-01-01",
    periodEnd: "2024-12-31",
    notes: "Change in categorised threatening behaviour 2024 vs 2023.",
    source: "Tell MAMA",
    sourceUrl: "https://tellmamauk.org/tell-mama-records-the-highest-number-of-anti-muslim-hate-cases-in-2024-since-its-founding/"
  },
  {
    id: "tellmama_2024_street_based_increase_vs2022",
    metric: "Increase in street-based cases vs 2022",
    value: 120,
    unit: "percent",
    location: "UK",
    periodStart: "2022-01-01",
    periodEnd: "2024-12-31",
    notes: "Two-year growth comparison.",
    source: "Tell MAMA",
    sourceUrl: "https://tellmamauk.org/tell-mama-records-the-highest-number-of-anti-muslim-hate-cases-in-2024-since-its-founding/"
  },
  {
    id: "watford_2025_carpenders_park_initial",
    metric: "Muslim graves vandalised (initial police figure)",
    value: 85,
    unit: "graves",
    location: "Carpenders Park Lawn Cemetery, Watford",
    periodStart: "2025-04-11",
    periodEnd: "2025-04-13",
    notes: "Police treated as Islamophobic hate crime; early count.",
    source: "Hertfordshire Constabulary",
    sourceUrl: "https://www.herts.police.uk/news/hertfordshire/news/2025/april-2025/investigation-launched-after-grave-plaques-damaged---carpenders-park/"
  },
  {
    id: "watford_2025_carpenders_park_confirmed_hate",
    metric: "Status of Watford grave vandalism",
    value: 1,
    unit: "treated_as_islamophobic_hate_crime",
    location: "Carpenders Park Lawn Cemetery, Watford",
    periodStart: "2025-04-13",
    periodEnd: "2025-04-15",
    notes: "Police explicitly confirmed Islamophobic hate-crime classification.",
    source: "Hertfordshire Constabulary",
    sourceUrl: "https://www.herts.police.uk/news/hertfordshire/news/2025/april-2025/police-appeal-for-information-after-muslim-grave-plaques-damaged-in-hate-crime---carpenders-park/"
  },
  {
    id: "watford_2025_carpenders_park_revised",
    metric: "Muslim graves vandalised (later revision)",
    value: 61,
    unit: "graves",
    location: "Carpenders Park Lawn Cemetery, Watford",
    periodStart: "2025-04-11",
    periodEnd: "2025-04-13",
    notes: "Media follow-up cited a revised count; include alongside initial figure for auditability.",
    source: "Islam Channel (citing police update)",
    sourceUrl: "https://islamchannel.tv/muslim-baby-graves-vandalised-in-islamophobic-hate-crime/"
  },
  {
    id: "home_office_release_schedule_yem2025",
    metric: "Official stats release schedule",
    value: 2025,
    unit: "year_ending_March",
    location: "England and Wales",
    periodStart: "2024-04-01",
    periodEnd: "2025-03-31",
    notes: "Home Office release scheduled 2025-10-09 09:30; will include police-recorded hate crime breakdown.",
    source: "Home Office",
    sourceUrl: "https://www.gov.uk/government/statistics/announcements/hate-crime-england-and-wales-year-ending-march-2025"
  }
];

// Helper functions for data analysis
export const getKeyStatistics = () => {
  return {
    totalCases2024: statisticsData.find(s => s.id === "tellmama_2024_total_reports")?.value || 0,
    verifiedIncidents2024: statisticsData.find(s => s.id === "tellmama_2024_verified_incidents")?.value || 0,
    assaultIncrease: statisticsData.find(s => s.id === "tellmama_2024_assault_increase")?.value || 0,
    threateningBehaviourIncrease: statisticsData.find(s => s.id === "tellmama_2024_threatening_behaviour_increase")?.value || 0
  };
};

export const getRecentIncidents = () => {
  return statisticsData.filter(s => s.periodStart.startsWith("2025"));
};

export const formatStatisticValue = (value: number, unit: string): string => {
  switch (unit) {
    case "percent":
      return `${value}%`;
    case "cases":
    case "incidents":
    case "graves":
      return value.toLocaleString();
    case "treated_as_islamophobic_hate_crime":
      return value === 1 ? "Confirmed" : "Not confirmed";
    case "year_ending_March":
      return `Year ending March ${value}`;
    default:
      return value.toString();
  }
};

export const formatPeriod = (start: string, end: string): string => {
  const startDate = new Date(start);
  const endDate = new Date(end);
  
  if (start === end) {
    return startDate.toLocaleDateString('en-GB');
  }
  
  if (startDate.getFullYear() === endDate.getFullYear()) {
    return `${startDate.getFullYear()}`;
  }
  
  return `${startDate.getFullYear()}-${endDate.getFullYear()}`;
};