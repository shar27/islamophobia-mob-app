import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
import { Clock, Activity, TrendingUp, Calendar } from 'lucide-react';

interface SocialMediaStatus {
  lastRun: string;
  incidentsCollected: number;
  totalIncidents: number;
}

export function SocialMediaPanel() {
  const [status, setStatus] = useState<SocialMediaStatus | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    
    const fetchStatusSafe = async () => {
      if (!mounted) return;
      await fetchStatus();
    };

    fetchStatusSafe();
    // Refresh status every minute to show latest data
    const interval = setInterval(fetchStatusSafe, 60000);
    
    return () => {
      mounted = false;
      clearInterval(interval);
    };
  }, []);

  const fetchStatus = async () => {
    try {
      const response = await fetch('/api/social/status');
      if (!response.ok) return;
      
      const data = await response.json();
      setStatus({
        lastRun: data.lastRun,
        incidentsCollected: data.incidentsCollected || 0,
        totalIncidents: data.totalIncidents || 0,
      });
    } catch (error) {
      console.error('Failed to fetch social media status:', error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Activity className="h-5 w-5 text-blue-600" />
            Social Media Monitoring
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-gray-600">Loading monitoring status...</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Activity className="h-5 w-5 text-blue-600" />
          Social Media Monitoring
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Three-column grid for metrics */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Today's Count */}
          <div className="bg-blue-50 p-4 rounded-lg">
            <div className="flex items-center gap-2 mb-1">
              <Calendar className="h-4 w-4 text-blue-600" />
              <span className="text-xs font-medium text-blue-600">Today</span>
            </div>
            <div className="text-2xl font-bold text-blue-700">
              {status?.incidentsCollected || 0}
            </div>
            <div className="text-xs text-blue-600 mt-1">
              Posts collected today
            </div>
          </div>

          {/* Total All-Time Count */}
          <div className="bg-purple-50 p-4 rounded-lg">
            <div className="flex items-center gap-2 mb-1">
              <TrendingUp className="h-4 w-4 text-purple-600" />
              <span className="text-xs font-medium text-purple-600">Total</span>
            </div>
            <div className="text-2xl font-bold text-purple-700">
              {status?.totalIncidents?.toLocaleString() || 0}
            </div>
            <div className="text-xs text-purple-600 mt-1">
              All-time posts tracked
            </div>
          </div>

          {/* Last Updated */}
          <div className="bg-green-50 p-4 rounded-lg">
            <div className="flex items-center gap-2 mb-1">
              <Clock className="h-4 w-4 text-green-600" />
              <span className="text-xs font-medium text-green-600">Updated</span>
            </div>
            <div className="text-sm font-semibold text-green-700 mt-1">
              {status?.lastRun !== 'Never' 
                ? new Date(status?.lastRun || '').toLocaleTimeString([], { 
                    hour: '2-digit', 
                    minute: '2-digit' 
                  })
                : 'Pending...'}
            </div>
            <div className="text-xs text-green-600 mt-1">
              {status?.lastRun !== 'Never'
                ? new Date(status?.lastRun || '').toLocaleDateString([], {
                    month: 'short',
                    day: 'numeric'
                  })
                : 'First run soon'}
            </div>
          </div>
        </div>

        <div className="border-t pt-4">
          <h4 className="font-medium mb-2">Automatic Collection</h4>
          <ul className="text-sm text-gray-600 space-y-1">
            <li>• Monitors X for UK anti-Muslim sentiment across 15 search terms</li>
            <li>• Collects real tweets via Twitter API with strict UK filtering</li>
            <li>• Runs automatically every 20 minutes to collect new UK posts</li>
          </ul>
        </div>

        <div className="text-xs text-gray-500 border-t pt-2">
          UK-only monitoring via Twitter API • Data stored for trend analysis • Updates every 20 minutes
        </div>
      </CardContent>
    </Card>
  );
}