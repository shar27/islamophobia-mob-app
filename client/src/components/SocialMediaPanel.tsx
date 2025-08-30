import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
import { Clock, Activity } from 'lucide-react';

interface SocialMediaStatus {
  lastRun: string;
  incidentsCollected: number;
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
        incidentsCollected: data.incidentsCollected || 0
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
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-blue-50 p-4 rounded-lg">
            <div className="text-2xl font-bold text-blue-700">{status?.incidentsCollected || 0}</div>
            <div className="text-sm text-blue-600">Incidents Collected Today</div>
          </div>
          <div className="bg-green-50 p-4 rounded-lg">
            <div className="flex items-center gap-2 text-green-700">
              <Clock className="h-4 w-4" />
              <span className="text-sm font-medium">Last Updated</span>
            </div>
            <div className="text-sm text-green-600 mt-1">
              {status?.lastRun !== 'Never' ? new Date(status?.lastRun || '').toLocaleString() : 'Running soon...'}
            </div>
          </div>
        </div>

        <div className="border-t pt-4">
          <h4 className="font-medium mb-2">Automatic Collection</h4>
          <ul className="text-sm text-gray-600 space-y-1">
            <li>• Monitors Twitter, Instagram, and Facebook for #islamophobia posts</li>
            <li>• Identifies genuine incident reports using content analysis</li>
            <li>• Extracts UK location data and creates map entries</li>
            <li>• Runs automatically 3 times daily (6 AM, 2 PM, 10 PM) to update incident data</li>
          </ul>
        </div>

        <div className="text-xs text-gray-500 border-t pt-2">
          Updates 3 times daily at 6 AM, 2 PM, and 10 PM GMT.
        </div>
        

      </CardContent>
    </Card>
  );
}