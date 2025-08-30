// Reform UK voter strongholds and planned march data for Muslim community safety awareness
export interface ReformArea {
  id: string;
  constituency: string;
  location: string;
  latitude: number;
  longitude: number;
  voteShare: number; // 2024 election percentage
  position: 'won' | 'second' | 'strong'; // won seat, came second, or strong showing
  riskLevel: 'high' | 'medium' | 'low';
  description: string;
}

export interface PlannedMarch {
  id: string;
  title: string;
  date: string;
  location: string;
  latitude: number;
  longitude: number;
  organizer: string;
  type: 'tommy-robinson' | 'anti-asylum' | 'reform-rally' | 'immigration-protest';
  riskLevel: 'high' | 'medium' | 'low';
  description: string;
  status: 'confirmed' | 'planned' | 'rumored';
}

// Reform UK strongholds based on 2024 election results and voter demographics
export const reformStrongholds: ReformArea[] = [
  {
    id: "clacton",
    constituency: "Clacton",
    location: "Clacton-on-Sea, Essex",
    latitude: 51.7891,
    longitude: 1.1560,
    voteShare: 46.2,
    position: 'won',
    riskLevel: 'high',
    description: "Nigel Farage's seat. Highest Reform vote share in UK. Strong anti-immigration sentiment documented."
  },
  {
    id: "great-yarmouth",
    constituency: "Great Yarmouth",
    location: "Great Yarmouth, Norfolk",
    latitude: 52.6082,
    longitude: 1.7285,
    voteShare: 44.3,
    position: 'won',
    riskLevel: 'high',
    description: "Reform victory. Post-industrial decline area with strong anti-Muslim sentiment recorded."
  },
  {
    id: "south-basildon",
    constituency: "South Basildon and East Thurrock",
    location: "Basildon, Essex",
    latitude: 51.5760,
    longitude: 0.4887,
    voteShare: 42.8,
    position: 'won',
    riskLevel: 'high',
    description: "Reform stronghold. Area featured in 2024 riots targeting Muslim communities."
  },
  {
    id: "boston-skegness",
    constituency: "Boston and Skegness",
    location: "Boston, Lincolnshire",
    latitude: 52.9741,
    longitude: -0.0250,
    voteShare: 41.2,
    position: 'won',
    riskLevel: 'high',
    description: "Reform victory. Highest immigration concerns in England. Anti-asylum protests documented."
  },
  {
    id: "ashfield",
    constituency: "Ashfield",
    location: "Ashfield, Nottinghamshire",
    latitude: 53.0976,
    longitude: -1.2464,
    voteShare: 39.8,
    position: 'won',
    riskLevel: 'high',
    description: "Reform victory in former mining area. Tommy Robinson support documented."
  },
  {
    id: "hartlepool",
    constituency: "Hartlepool",
    location: "Hartlepool, County Durham",
    latitude: 54.6869,
    longitude: -1.2120,
    voteShare: 36.7,
    position: 'second',
    riskLevel: 'medium',
    description: "Reform second place. Strong UKIP history. Anti-immigration protests documented 2025."
  },
  {
    id: "rotherham",
    constituency: "Rotherham",
    location: "Rotherham, South Yorkshire",
    latitude: 53.4302,
    longitude: -1.3564,
    voteShare: 35.1,
    position: 'second',
    riskLevel: 'high',
    description: "Reform second. Site of major 2024 asylum hotel attacks. Ongoing tensions documented."
  },
  {
    id: "blackpool-south",
    constituency: "Blackpool South",
    location: "Blackpool, Lancashire",
    latitude: 53.7897,
    longitude: -3.0479,
    voteShare: 34.9,
    position: 'second',
    riskLevel: 'medium',
    description: "Reform second place. High deprivation, strong anti-immigration sentiment."
  }
];

// Planned and ongoing marches/protests with anti-Muslim/immigration themes
export const plannedMarches: PlannedMarch[] = [
  {
    id: "tommy-robinson-september-2025",
    title: "Tommy Robinson 'Free Speech Festival'",
    date: "2025-09-13",
    location: "Central London",
    latitude: 51.5074,
    longitude: -0.1278,
    organizer: "Tommy Robinson supporters",
    type: 'tommy-robinson',
    riskLevel: 'high',
    description: "Major far-right rally planned. Previous events drew thousands with anti-Muslim chanting. Counter-protests expected.",
    status: 'confirmed'
  },
  {
    id: "epping-asylum-protests-ongoing",
    title: "Bell Hotel Anti-Asylum Protests",
    date: "2025-09-01", // Ongoing
    location: "Bell Hotel, Epping, Essex",
    latitude: 51.6944,
    longitude: 0.1063,
    organizer: "Local Reform UK supporters",
    type: 'anti-asylum',
    riskLevel: 'medium',
    description: "Ongoing weekly protests outside asylum hotel. Reform UK official shared platform with far-right Homeland party.",
    status: 'confirmed'
  },
  {
    id: "portsmouth-anti-migration-july",
    title: "Portsmouth Anti-Migration Rally",
    date: "2025-07-30",
    location: "Waterlooville, Portsmouth",
    latitude: 50.8816,
    longitude: -1.0307,
    organizer: "Portsmouth Patriots, Suella Braverman",
    type: 'immigration-protest',
    riskLevel: 'medium',
    description: "2,000 people demonstrated against migrant housing. Children shouting 'send them back' documented.",
    status: 'confirmed'
  },
  {
    id: "reform-conference-tommy-chants",
    title: "Reform UK Conference",
    date: "2025-01-15",
    location: "Birmingham NEC",
    latitude: 52.4514,
    longitude: -1.7185,
    organizer: "Reform UK",
    type: 'reform-rally',
    riskLevel: 'medium',
    description: "Reform supporters chanted 'Free Tommy Robinson' at official party conference. Anti-Muslim sentiment documented.",
    status: 'confirmed'
  }
];

export const getRiskLevel = (area: ReformArea): string => {
  switch (area.riskLevel) {
    case 'high': return '#dc2626'; // Red
    case 'medium': return '#f59e0b'; // Orange  
    case 'low': return '#eab308'; // Yellow
    default: return '#6b7280'; // Gray
  }
};

export const getMarchRiskLevel = (march: PlannedMarch): string => {
  switch (march.riskLevel) {
    case 'high': return '#7f1d1d'; // Dark red
    case 'medium': return '#c2410c'; // Dark orange
    case 'low': return '#a16207'; // Dark yellow
    default: return '#374151'; // Dark gray
  }
};