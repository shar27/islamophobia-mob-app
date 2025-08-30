import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { TrendingUp, AlertTriangle, MapPin, Calendar, ExternalLink } from "lucide-react";
import { statisticsData, getKeyStatistics, getRecentIncidents, formatStatisticValue, formatPeriod } from "@/lib/statistics-data";

export function StatisticsPanel() {
  const keyStats = getKeyStatistics();
  const recentIncidents = getRecentIncidents();

  return (
    <div className="space-y-6">
      {/* Key 2024 Statistics */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <TrendingUp className="h-5 w-5 text-red-600" />
            2024 UK Statistics
          </CardTitle>
          <CardDescription>
            Official data from Tell MAMA and verified sources
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <div className="text-3xl font-bold text-red-600">
                {keyStats.totalCases2024.toLocaleString()}
              </div>
              <div className="text-sm text-muted-foreground">
                Total anti-Muslim cases reported
              </div>
              <Badge variant="destructive">
                Highest since Tell MAMA began
              </Badge>
            </div>
            
            <div className="space-y-2">
              <div className="text-3xl font-bold text-orange-600">
                {keyStats.verifiedIncidents2024.toLocaleString()}
              </div>
              <div className="text-sm text-muted-foreground">
                Verified incidents
              </div>
              <Badge variant="secondary">
                92% verification rate
              </Badge>
            </div>
          </div>

          <Separator />

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <div className="text-2xl font-bold text-red-700">
                +{keyStats.assaultIncrease}%
              </div>
              <div className="text-sm text-muted-foreground">
                Increase in Islamophobic assaults
              </div>
              <Badge variant="destructive">
                Year-on-year 2024 vs 2023
              </Badge>
            </div>
            
            <div className="space-y-2">
              <div className="text-2xl font-bold text-red-800">
                +{keyStats.threateningBehaviourIncrease}%
              </div>
              <div className="text-sm text-muted-foreground">
                Increase in threatening behaviour
              </div>
              <Badge variant="destructive">
                Street-based incidents
              </Badge>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Recent 2025 Incidents */}
      {recentIncidents.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-amber-600" />
              Recent 2025 Incidents
            </CardTitle>
            <CardDescription>
              Current year incidents from official sources
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {recentIncidents.map((incident) => (
              <div key={incident.id} className="border rounded-lg p-4 space-y-2">
                <div className="flex items-start justify-between">
                  <div className="space-y-1 flex-1">
                    <h4 className="font-medium text-sm">
                      {incident.metric}
                    </h4>
                    <div className="flex items-center gap-4 text-sm text-muted-foreground">
                      <div className="flex items-center gap-1">
                        <MapPin className="h-3 w-3" />
                        {incident.location}
                      </div>
                      <div className="flex items-center gap-1">
                        <Calendar className="h-3 w-3" />
                        {formatPeriod(incident.periodStart, incident.periodEnd)}
                      </div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-lg font-bold text-red-600">
                      {formatStatisticValue(incident.value, incident.unit)}
                    </div>
                    <Badge variant="outline" className="text-xs">
                      {incident.source}
                    </Badge>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">
                  {incident.notes}
                </p>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* All Statistics Data */}
      <Card>
        <CardHeader>
          <CardTitle>Complete Statistics Database</CardTitle>
          <CardDescription>
            Comprehensive data from Tell MAMA, Home Office, and official sources
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {statisticsData.map((stat) => (
              <div key={stat.id} className="border rounded p-3 space-y-2">
                <div className="flex items-start justify-between">
                  <div className="space-y-1 flex-1">
                    <h4 className="font-medium text-sm">
                      {stat.metric}
                    </h4>
                    <div className="flex items-center gap-4 text-xs text-muted-foreground">
                      <div className="flex items-center gap-1">
                        <MapPin className="h-3 w-3" />
                        {stat.location}
                      </div>
                      <div className="flex items-center gap-1">
                        <Calendar className="h-3 w-3" />
                        {formatPeriod(stat.periodStart, stat.periodEnd)}
                      </div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-lg font-bold">
                      {formatStatisticValue(stat.value, stat.unit)}
                    </div>
                    <div className="flex items-center gap-1">
                      <Badge variant="outline" className="text-xs">
                        {stat.source}
                      </Badge>
                      <a
                        href={stat.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-blue-600 hover:text-blue-800"
                        data-testid={`link-source-${stat.id}`}
                      >
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">
                  {stat.notes}
                </p>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}