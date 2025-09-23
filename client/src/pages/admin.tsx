import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  CheckCircle,
  XCircle,
  Clock,
  ExternalLink,
  MapPin,
  Calendar,
  Shield,
  Key,
  ArrowLeft,
  Trash2,
} from "lucide-react";
import type { Incident } from "@shared/schema";

export default function AdminPage() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [publishing, setPublishing] = useState(false);

  // --- Simple admin login
  const handleAuth = async () => {
    try {
      const response = await fetch("/api/admin/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });

      const result = await response.json();
      if (result.success) {
        setIsAuthenticated(true);
        setError("");
      } else {
        setError(result.error || "Invalid username or password");
      }
    } catch {
      setError("Authentication failed. Please try again.");
    }
  };

  // --- Incidents (all) for the admin tabs
  const { data: allIncidents = [], isLoading } = useQuery({
    queryKey: ["/api/admin/incidents/all"],
    enabled: isAuthenticated,
  });

  // --- Pending media blobs (Azure "pending" container)
  const {
    data: pendingMedia = [],
    refetch: refetchPendingMedia,
  } = useQuery({
    queryKey: ["/api/admin/media/pending"],
    queryFn: async () => {
      console.log("📡 Fetching pending media...");
      const res = await fetch("/api/admin/media/pending");
      if (!res.ok) throw new Error("Failed to fetch pending media");
      const data = await res.json();
      console.log("✅ Media fetched:", data);
      return data.blobs || [];
    },
    enabled: isAuthenticated,
  });

  // -------------- Unified Approve Flow --------------

  // Guards to detect what is being approved
  function isPendingMedia(item: any): item is { name: string; url: string } {
    return !!item && typeof item.name === "string" && typeof item.url === "string";
  }
  function isIncident(item: any): item is { id: string } {
    return !!item && typeof item.id === "string";
  }

  async function approveIncidentById(id: string) {
    const res = await fetch(`/api/admin/incidents/${id}/approval`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ status: "approved" }),
    });
    if (!res.ok) throw new Error(`Approval failed (${res.status}): ${await res.text()}`);
  }

  async function rejectIncidentById(id: string) {
    const res = await fetch(`/api/admin/incidents/${id}/approval`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ status: "rejected" }),
    });
    if (!res.ok) throw new Error(`Rejection failed (${res.status}): ${await res.text()}`);
  }

  // (Optional) small helper to geocode if your publish route doesn't do it server-side
  const geocodeLocation = async (location: string) => {
    try {
      const response = await fetch(`/api/geocode?query=${encodeURIComponent(location)}`);
      if (!response.ok) throw new Error(`Geocode API failed with status ${response.status}`);
      const data = await response.json();
      if (data.results && data.results.length > 0) {
        const r = data.results[0];
        return { latitude: r.lat, longitude: r.lon };
      }
    } catch (e) {
      console.warn("Geocode error:", e);
    }
    // Sensible default → central London
    return { latitude: 51.5074, longitude: -0.1278 };
  };

  // Pending media → publish to public, insert into incidents, then approve that new incident
  async function publishPendingMedia(item: any) {
    const coords = await geocodeLocation(item.location || "Unknown");
    const payload = {
      blobName: item.name,
      title: item.title || "Incident Recording",
      location: item.location || "Unknown",
      incidentDate: item.incidentDate || new Date().toISOString(),
      incidentTime: item.incidentTime || "Unknown",
      incidentType: item.incidentType || "verbal",
      severity: item.severity || "medium",
      description: "Video evidence for gallery uploading",
      allowContact: "no",
      contactEmail: "",
      // If your canonical backend route accepts coords, include them:
      latitude: coords.latitude,
      longitude: coords.longitude,
    };

    // IMPORTANT: This path should hit your canonical route that:
    // - copies pending -> public
    // - inserts into incidents (returns createdIncident)
    const res = await fetch("/api/admin/media/publish", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    const text = await res.text();
    console.log("📊 Publish response status:", res.status);
    console.log("📊 Publish response text:", text);

    if (!res.ok) throw new Error(text || "Failed to publish media");

    const data = JSON.parse(text);
    return data?.createdIncident?.id as string | undefined;
  }

  // The single handler used by both "Approve Incident" and "Approve Media"
  const approve = async (item: any) => {
    try {
      setPublishing(true);

      if (isIncident(item)) {
        // YouTube/TikTok / normal incident → simple approve by ID
        await approveIncidentById(item.id);
      } else if (isPendingMedia(item)) {
        // Azure pending blob → publish then approve the newly created incident
        const newIncidentId = await publishPendingMedia(item);
        if (newIncidentId) {
          try {
            await approveIncidentById(newIncidentId);
          } catch (e) {
            // If your backend already marks published incidents as approved, this can be ignored
            console.warn("Approve newly created incident failed (may already be approved):", e);
          }
        }
      } else {
        throw new Error("Unknown item type to approve");
      }

      // Refresh both lists (map + gallery read these)
      refetchPendingMedia();
      queryClient.invalidateQueries({ queryKey: ["/api/incidents"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/incidents/all"] });

      alert("✅ Approved!");
    } catch (err: any) {
      console.error("❌ Approve failed:", err);
      alert(`Approval failed: ${err.message}`);
    } finally {
      setPublishing(false);
    }
  };

  // --- Reject a pending blob (delete from pending container listing)
  const rejectMedia = async (blobName: string) => {
    const res = await fetch(`/api/admin/media/pending/${encodeURIComponent(blobName)}`, {
      method: "DELETE",
    });
    if (res.ok) refetchPendingMedia();
  };

  // --- Delete (approved) incident
  async function deleteIncidentById(id: string) {
  // Grab the incident from the admin cache to get its mediaFiles
  const all = (queryClient.getQueryData<any[]>(["/api/admin/incidents/all"]) ?? []);
  const incident = all.find(i => i.id === id);

  // Best-effort: remove public blobs
  if (incident?.mediaFiles) {
    for (const url of incident.mediaFiles) {
      const m = url.match(/\/public-incidents\/([^?]+)/);
      if (m) {
        await fetch(`/api/admin/media/public/${encodeURIComponent(m[1])}`, { method: "DELETE" });
      }
    }
  }

  // Now remove the DB row
  await apiRequest("DELETE", `/api/incidents/${id}`);
  queryClient.invalidateQueries({ queryKey: ["/api/incidents"] });
  queryClient.invalidateQueries({ queryKey: ["/api/incidents/all"] });
}

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
        <Card className="w-full max-w-md">
          <CardHeader className="text-center">
            <div className="mx-auto w-12 h-12 bg-purple-100 rounded-full flex items-center justify-center mb-4">
              <Key className="h-6 w-6 text-purple-600" />
            </div>
            <CardTitle className="text-xl font-semibold">
              Admin Access
            </CardTitle>
            <p className="text-sm text-gray-600">
              Enter credentials to access incident management
            </p>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-3">
              <div>
                <Label htmlFor="username" className="text-sm font-medium">
                  Username
                </Label>
                <Input
                  id="username"
                  type="text"
                  placeholder="Enter username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  data-testid="input-admin-username"
                />
              </div>
              <div>
                <Label htmlFor="password" className="text-sm font-medium">
                  Password
                </Label>
                <Input
                  id="password"
                  type="password"
                  placeholder="Enter password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  onKeyPress={(e) => e.key === "Enter" && handleAuth()}
                  data-testid="input-admin-password"
                />
              </div>
              {error && <p className="text-sm text-red-600">{error}</p>}
            </div>
            <Button
              onClick={handleAuth}
              className="w-full"
              data-testid="button-admin-login"
            >
              Access Admin Panel
            </Button>
            <div className="text-center">
              <a
                href="/"
                className="text-sm text-blue-600 hover:text-blue-800 inline-flex items-center"
              >
                <ArrowLeft className="h-4 w-4 mr-1" />
                Back to Map
              </a>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  const pendingIncidents = (allIncidents as any[]).filter(
    (incident: any) =>
      incident.isApproved === "pending" || incident.is_approved === "pending"
  );
  const approvedIncidents = (allIncidents as any[]).filter(
    (incident: any) =>
      incident.isApproved === "approved" || incident.is_approved === "approved"
  );
  const rejectedIncidents = (allIncidents as any[]).filter(
    (incident: any) =>
      incident.isApproved === "rejected" || incident.is_approved === "rejected"
  );

  const getSeverityColor = (severity: string) => {
    switch (severity) {
      case "critical":
        return "bg-red-600 text-white";
      case "high":
        return "bg-red-500 text-white";
      case "medium":
        return "bg-orange-500 text-white";
      case "low":
        return "bg-green-600 text-white";
      default:
        return "bg-gray-500 text-white";
    }
  };

  const getSourceBadge = (incident: any) => {
    if (incident.sourceUrl) {
      if (incident.sourceUrl.includes("twitter.com"))
        return <Badge variant="outline" className="bg-blue-50">X</Badge>;
      if (incident.sourceUrl.includes("instagram.com"))
        return <Badge variant="outline" className="bg-pink-50">Instagram</Badge>;
      if (incident.sourceUrl.includes("facebook.com"))
        return <Badge variant="outline" className="bg-blue-100">Facebook</Badge>;
      return <Badge variant="outline" className="bg-purple-50">Social Media</Badge>;
    }
    return <Badge variant="outline" className="bg-gray-50">Manual Report</Badge>;
  };

  const IncidentCard = ({ incident }: { incident: any }) => (
    <Card className="mb-4">
      <CardHeader className="pb-3">
        <div className="flex justify-between items-start">
          <div className="flex-1">
            <CardTitle className="text-lg font-semibold text-gray-900 mb-2">
              {incident.title}
            </CardTitle>
            <div className="flex items-center gap-2 mb-2">
              <Badge className={getSeverityColor(incident.severity)}>
                {incident.severity.toUpperCase()}
              </Badge>
              {getSourceBadge(incident)}
            </div>
          </div>
          {(incident.isApproved === "pending" ||
            incident.is_approved === "pending") && (
              <div className="flex gap-2 ml-4">
                <Button
                  size="sm"
                  variant="outline"
                  className="border-green-600 text-green-600 hover:bg-green-600 hover:text-white"
                  onClick={() => approve(incident)}
                  disabled={publishing}
                >
                  <CheckCircle className="h-4 w-4 mr-1" /> Approve
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="border-red-600 text-red-600 hover:bg-red-600 hover:text-white"
                  onClick={async () => {
                    try {
                      setPublishing(true);
                      await rejectIncidentById(incident.id);
                      queryClient.invalidateQueries({ queryKey: ["/api/admin/incidents/all"] });
                    } catch (e: any) {
                      alert(`Reject failed: ${e.message}`);
                    } finally {
                      setPublishing(false);
                    }
                  }}
                  disabled={publishing}
                >
                  <XCircle className="h-4 w-4 mr-1" /> Reject
                </Button>
              </div>
            )}
          {(incident.isApproved === "approved" ||
            incident.is_approved === "approved") && (
              <div className="flex gap-2 ml-4">
                <Button
                  size="sm"
                  variant="outline"
                  className="border-red-600 text-red-600 hover:bg-red-600 hover:text-white"
                  onClick={async () => {
                    try {
                      setPublishing(true);
                      await deleteIncidentById(incident.id);
                      queryClient.invalidateQueries({ queryKey: ["/api/admin/incidents/all"] });
                    } catch (e: any) {
                      alert(`Delete failed: ${e.message}`);
                    } finally {
                      setPublishing(false);
                    }
                  }}
                  disabled={publishing}
                >
                  <Trash2 className="h-4 w-4 mr-1" /> Delete
                </Button>
              </div>
            )}
        </div>
      </CardHeader>
      <CardContent>
        <p className="text-gray-700 mb-3">{incident.description}</p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm text-gray-600 mb-3">
          <div className="flex items-center"><MapPin className="h-4 w-4 mr-1" />{incident.location}</div>
          <div className="flex items-center"><Calendar className="h-4 w-4 mr-1" />{new Date(incident.incidentDate).toLocaleDateString()}</div>
          <div className="flex items-center"><Shield className="h-4 w-4 mr-1" />{incident.incidentType || "General"}</div>
          {incident.sourceUrl && (
            <div className="flex items-center">
              <ExternalLink className="h-4 w-4 mr-1" />
              <a href={incident.sourceUrl} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:text-blue-800 underline">
                View Source
              </a>
            </div>
          )}
        </div>
        {incident.mediaFiles && incident.mediaFiles.length > 0 && (
          <div className="border-t pt-3">
            <p className="text-sm font-medium text-gray-700 mb-2">Media Files:</p>
            <div className="flex flex-wrap gap-2">
              {incident.mediaFiles.map((file: string, index: number) => (
                <Badge key={index} variant="outline" className="text-xs">
                  {file.split("/").pop()}
                </Badge>
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center py-6">
            <div>
              <h1 className="text-2xl font-semibold text-gray-900">Admin Panel</h1>
              <p className="text-sm text-gray-600">Manage incident reports and media</p>
            </div>
            <div className="flex items-center gap-4">
              <Button variant="outline" onClick={() => setIsAuthenticated(false)}>Logout</Button>
              <a href="/"><Button variant="outline"><ArrowLeft className="h-4 w-4 mr-2" /> Back to Map</Button></a>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {isLoading ? (
          <div className="text-center py-8">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto"></div>
            <p className="mt-2 text-gray-600">Loading incidents...</p>
          </div>
        ) : (
          <Tabs defaultValue="pending" className="w-full">
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="pending"><Clock className="h-4 w-4" /> Pending ({pendingIncidents.length})</TabsTrigger>
              <TabsTrigger value="approved"><CheckCircle className="h-4 w-4" /> Approved ({approvedIncidents.length})</TabsTrigger>
              <TabsTrigger value="rejected"><XCircle className="h-4 w-4" /> Rejected ({rejectedIncidents.length})</TabsTrigger>
            </TabsList>

            <TabsContent value="pending" className="mt-6">
              {pendingIncidents.length === 0 ? (
                <div className="text-center py-12">
                  <Clock className="h-16 w-16 text-gray-400 mx-auto mb-4" />
                  <h3 className="text-lg font-medium text-gray-900 mb-2">No pending incidents</h3>
                  <p className="text-gray-600">All incidents have been reviewed</p>
                </div>
              ) : (
                <div>
                  <div className="mb-6 p-4 bg-amber-50 border border-amber-200 rounded-lg">
                    <h3 className="font-medium text-amber-800 mb-1">Review Required</h3>
                    <p className="text-sm text-amber-700">
                      These incidents need review before appearing on the public map.
                    </p>
                  </div>
                  {pendingIncidents.map((incident) => (
                    <IncidentCard key={incident.id} incident={incident} />
                  ))}
                </div>
              )}

              {/* Pending Media Uploads (blobs) */}
              <div className="mt-10">
                <h3 className="text-lg font-medium text-gray-900 mb-4">Pending Media Uploads</h3>
                {pendingMedia.length === 0 ? (
                  <p className="text-gray-600">No pending media files</p>
                ) : (
                  pendingMedia.map((item: any) => (
                    <Card key={item.name} className="mb-4">
                      <CardHeader>
                        <CardTitle className="text-sm break-all">{item.name}</CardTitle>
                      </CardHeader>
                      <CardContent>
                        {/\.(mp4|webm|mov)$/i.test(item.name) ? (
                          <video src={item.url} controls className="w-full rounded" />
                        ) : (
                          <img src={item.url} alt={item.name} className="w-full rounded" />
                        )}
                        <div className="mt-3 text-sm text-gray-700 space-y-1">
                          {item.title && <p><strong>Title:</strong> {item.title}</p>}
                          {item.location && <p><strong>Location:</strong> {item.location}</p>}
                          {item.incidentDate && (
                            <p><strong>Date:</strong> {new Date(item.incidentDate).toLocaleDateString()}</p>
                          )}
                          {item.incidentTime && <p><strong>Time:</strong> {item.incidentTime}</p>}
                          {item.incidentType && <p><strong>Type:</strong> {item.incidentType}</p>}
                          {item.severity && (
                            <p>
                              <strong>Severity:</strong>{" "}
                              <span className={`font-semibold ${item.severity === "critical"
                                ? "text-red-700"
                                : item.severity === "high"
                                  ? "text-red-500"
                                  : item.severity === "medium"
                                    ? "text-orange-500"
                                    : "text-green-600"
                                }`}>
                                {item.severity}
                              </span>
                            </p>
                          )}
                        </div>
                        <div className="flex gap-2 mt-3">
                          <Button size="sm" onClick={() => approve(item)} disabled={publishing}>
                            {publishing ? "Publishing..." : "Approve"}
                          </Button>

                          <Button size="sm" variant="destructive" onClick={() => rejectMedia(item.name)}>
                            Reject
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  ))
                )}
              </div>
            </TabsContent>

            <TabsContent value="approved" className="mt-6">
              {approvedIncidents.length === 0 ? (
                <div className="text-center py-12">
                  <CheckCircle className="h-16 w-16 text-gray-400 mx-auto mb-4" />
                  <h3 className="text-lg font-medium text-gray-900 mb-2">No approved incidents</h3>
                  <p className="text-gray-600">No incidents have been approved yet</p>
                </div>
              ) : (
                approvedIncidents.map((incident) => (
                  <IncidentCard key={incident.id} incident={incident} />
                ))
              )}
            </TabsContent>

            <TabsContent value="rejected" className="mt-6">
              {rejectedIncidents.length === 0 ? (
                <div className="text-center py-12">
                  <XCircle className="h-16 w-16 text-gray-400 mx-auto mb-4" />
                  <h3 className="text-lg font-medium text-gray-900 mb-2">No rejected incidents</h3>
                  <p className="text-gray-600">No incidents have been rejected</p>
                </div>
              ) : (
                rejectedIncidents.map((incident) => (
                  <IncidentCard key={incident.id} incident={incident} />
                ))
              )}
            </TabsContent>
          </Tabs>
        )}
      </div>
    </div>
  );
}
