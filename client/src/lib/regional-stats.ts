// Regional risk statistics for Muslim communities based on hate crime data and Reform UK vote shares
export interface RegionalRisk {
  region: string;
  riskMultiplier: number; // How much more likely to experience abuse compared to national average
  description: string;
  baselineIncidents: number;
  population: number;
  reformVoteShare?: number;
  keyFactors: string[];
}

export const regionalRiskData: RegionalRisk[] = [
  {
    region: "East England",
    riskMultiplier: 2.1,
    description: "Highest concentration of Reform UK strongholds including Clacton (46.2% vote share) and Great Yarmouth (44.3%)",
    baselineIncidents: 156,
    population: 6200000,
    reformVoteShare: 18.2,
    keyFactors: ["Reform UK strongholds", "Post-industrial decline", "Lower diversity", "Anti-immigration sentiment"]
  },
  {
    region: "Yorkshire and Humber", 
    riskMultiplier: 1.8,
    description: "Site of major 2024 riots including Rotherham asylum hotel attacks",
    baselineIncidents: 298,
    population: 5400000,
    reformVoteShare: 16.8,
    keyFactors: ["2024 riot epicenter", "Economic deprivation", "Tommy Robinson support", "Historical tensions"]
  },
  {
    region: "North East",
    riskMultiplier: 1.7,
    description: "Strong Reform UK second places and documented anti-Muslim sentiment",
    baselineIncidents: 89,
    population: 2600000,
    reformVoteShare: 15.9,
    keyFactors: ["Hartlepool/Sunderland riots 2024", "Newcastle mosque vandalism", "94% white British", "Family harassment"]
  },
  {
    region: "East Midlands",
    riskMultiplier: 1.6,
    description: "Reform victory in Ashfield and ongoing anti-immigration protests",
    baselineIncidents: 167,
    population: 4800000,
    reformVoteShare: 14.7,
    keyFactors: ["Nottingham August riots", "Leicester community tensions", "Reform seat won", "Mining area decline"]
  },
  {
    region: "North West",
    riskMultiplier: 1.4,
    description: "Mixed risk with urban protection but rural hostility documented",
    baselineIncidents: 445,
    population: 7300000,
    reformVoteShare: 12.3,
    keyFactors: ["Urban/rural divide", "Blackpool tensions", "Protest activity", "Economic inequality"]
  },
  {
    region: "South East",
    riskMultiplier: 1.2,
    description: "Ongoing asylum hotel protests including Epping demonstrations",
    baselineIncidents: 398,
    population: 9100000,
    reformVoteShare: 11.8,
    keyFactors: ["Gillingham mosque bacon attack", "Oxford mosque arson attempt", "Sussex University targeting", "236% incident increase"]
  },
  {
    region: "South West",
    riskMultiplier: 1.4,
    description: "Bristol and Plymouth riots 2024. Far-right targeting of Muslim communities during August unrest",
    baselineIncidents: 78,
    population: 5600000,
    reformVoteShare: 12.8,
    keyFactors: ["Bristol August riots", "Plymouth violence", "Exeter University incidents", "Rural hostility"]
  },
  {
    region: "West Midlands",
    riskMultiplier: 1.5,
    description: "68% increase in anti-Islam hate crimes. Birmingham (30% Muslim) particularly affected. Tamworth Holiday Inn riots",
    baselineIncidents: 245,
    population: 5900000,
    reformVoteShare: 13.1,
    keyFactors: ["68% hate crime increase", "Birmingham targeting", "Tamworth riots", "Court prosecutions surge"]
  },
  {
    region: "London",
    riskMultiplier: 0.8,
    description: "Safer than national average despite targeting of high-profile Muslims like Sadiq Khan",
    baselineIncidents: 567,
    population: 8900000,
    reformVoteShare: 7.2,
    keyFactors: ["High diversity", "Strong police presence", "Counter-protest activity", "Community solidarity"]
  },
  {
    region: "Scotland",
    riskMultiplier: 1.3,
    description: "Glasgow has highest hate crime rate in Scotland (22 per 10,000). New hate crime legislation revealing scale of incidents",
    baselineIncidents: 89,
    population: 5500000,
    reformVoteShare: 9.8,
    keyFactors: ["Glasgow concentration", "Religious hate crimes 7% of total", "New reporting legislation", "Post-industrial areas"]
  },
  {
    region: "Wales", 
    riskMultiplier: 1.1,
    description: "Growing Muslim population (50% increase) creates tensions. Cardiff mosque targeted by Britain First",
    baselineIncidents: 34,
    population: 3100000,
    reformVoteShare: 10.4,
    keyFactors: ["Cardiff concentration", "Rapid demographic change", "Far-right targeting", "Rural hostility"]
  },
  {
    region: "Northern Ireland",
    riskMultiplier: 2.8,
    description: "CRITICAL THREAT: England Defence League march Belfast 30/08, 2-5pm. Patriotic Alternative coordinating harassment. Police intel warns of targeting",
    baselineIncidents: 78,
    population: 1900000,
    reformVoteShare: 8.1,
    keyFactors: ["EDL march 30/08", "Patriotic Alternative", "Targeted harassment planned", "Police intel warnings"]
  }
];

export const getRegionalRisk = (userLocation?: string): RegionalRisk | null => {
  if (!userLocation) return null;
  
  const location = userLocation.toLowerCase();
  return regionalRiskData.find(region => 
    location.includes(region.region.toLowerCase()) ||
    (region.region === "London" && (location.includes("london") || location.includes("greater london"))) ||
    (region.region === "Yorkshire and Humber" && (location.includes("yorkshire") || location.includes("leeds") || location.includes("sheffield") || location.includes("bradford") || location.includes("rotherham"))) ||
    (region.region === "North West" && (location.includes("manchester") || location.includes("liverpool") || location.includes("blackpool") || location.includes("preston"))) ||
    (region.region === "East England" && (location.includes("essex") || location.includes("norfolk") || location.includes("suffolk") || location.includes("clacton") || location.includes("great yarmouth"))) ||
    (region.region === "North East" && (location.includes("newcastle") || location.includes("sunderland") || location.includes("durham") || location.includes("hartlepool"))) ||
    (region.region === "East Midlands" && (location.includes("nottingham") || location.includes("leicester") || location.includes("derby") || location.includes("ashfield"))) ||
    (region.region === "South East" && (location.includes("kent") || location.includes("surrey") || location.includes("berkshire") || location.includes("epping") || location.includes("oxford") || location.includes("brighton") || location.includes("sussex") || location.includes("gillingham"))) ||
    (region.region === "South West" && (location.includes("bristol") || location.includes("plymouth") || location.includes("exeter") || location.includes("cornwall") || location.includes("devon") || location.includes("somerset"))) ||
    (region.region === "West Midlands" && (location.includes("birmingham") || location.includes("coventry") || location.includes("wolverhampton") || location.includes("tamworth") || location.includes("dudley") || location.includes("walsall"))) ||
    (region.region === "Scotland" && (location.includes("scotland") || location.includes("glasgow") || location.includes("edinburgh") || location.includes("dundee") || location.includes("aberdeen"))) ||
    (region.region === "Wales" && (location.includes("wales") || location.includes("cardiff") || location.includes("swansea") || location.includes("newport") || location.includes("cymru"))) ||
    (region.region === "Northern Ireland" && (location.includes("northern ireland") || location.includes("belfast") || location.includes("derry") || location.includes("londonderry") || location.includes("newtownards")))
  ) || null;
};

export const getMostDangerousRegion = (): RegionalRisk => {
  return regionalRiskData.reduce((prev, current) => 
    current.riskMultiplier > prev.riskMultiplier ? current : prev
  );
};