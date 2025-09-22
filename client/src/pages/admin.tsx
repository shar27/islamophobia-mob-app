import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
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

  // Simple admin login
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

  const { data: allIncidents = [], isLoading } = useQuery({
    queryKey: ["/api/admin/incidents/all"],
    enabled: isAuthenticated,
  });
  const {
    data: pendingMedia = [],
    refetch: refetchPendingMedia,
    isFetching,
    isError,
    error: pendingMediaError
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



 const approveMedia = async (item: any) => {
  try {
    const res = await fetch("/api/admin/media/publish", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        blobName: item.name,
        title: item.title || "Untitled Incident",
        location: item.location || "Unknown",
        incidentDate: item.incidentDate || new Date().toISOString(),
        incidentTime: item.incidentTime || "Unknown",
        incidentType: item.incidentType || "verbal",
        severity: item.severity || "medium",
      }),
    });

    if (!res.ok) throw new Error(`Failed to approve media: ${res.statusText}`);

    const data = await res.json();
    console.log("✅ Published & inserted incident:", data.createdIncident);

    refetchPendingMedia();
  } catch (err) {
    console.error("❌ Approve media failed:", err);
    alert("Failed to approve media. Check console for details.");
  }
};


  const rejectMedia = async (blobName: string) => {
    const res = await fetch(`/api/admin/media/pending/${encodeURIComponent(blobName)}`, {
      method: "DELETE",
    });
    if (res.ok) refetchPendingMedia();
  };

  const approveMutation = useMutation({
    mutationFn: async ({
      id,
      action,
    }: {
      id: string;
      action: "approve" | "reject";
    }) => {
      const status = action === "approve" ? "approved" : "rejected";
      console.log("🔄 calling approval", { id, status });

      // First approve/reject incident
      const approvalResponse = await fetch(`/api/admin/incidents/${id}/approval`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ status }),
      });

      if (!approvalResponse.ok) {
        const text = await approvalResponse.text();
        throw new Error(`Approval failed (${approvalResponse.status}): ${text}`);
      }

      // If approved, publish pending media files
      if (status === "approved") {
        const incident = (allIncidents as any[]).find((i) => i.id === id);
        if (incident?.mediaFiles?.length > 0) {
          for (const file of incident.mediaFiles) {
            const blobName = file.split("/").pop();
            if (blobName) {
              console.log("📤 Publishing blob:", blobName);
              const publishResponse = await fetch("/api/admin/media/publish", {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ blobName }),
              });

              if (!publishResponse.ok) {
                console.error("❌ Failed to publish blob", blobName);
                throw new Error("Failed to publish media file");
              }
            }
          }
        }
      }

      return approvalResponse;
    },
    onError: (err) => {
      console.error("❌ approval error", err);
      alert(String(err));
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/incidents"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/incidents/all"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/pending-incidents"] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      return apiRequest("DELETE", `/api/incidents/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/incidents"] });
      queryClient.invalidateQueries({ queryKey: ["/api/incidents/all"] });
    },
  });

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
                  onClick={() => approveMutation.mutate({ id: incident.id, action: "approve" })}
                  disabled={approveMutation.isPending}
                >
                  <CheckCircle className="h-4 w-4 mr-1" /> Approve
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="border-red-600 text-red-600 hover:bg-red-600 hover:text-white"
                  onClick={() => approveMutation.mutate({ id: incident.id, action: "reject" })}
                  disabled={approveMutation.isPending}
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
                  onClick={() => deleteMutation.mutate(incident.id)}
                  disabled={deleteMutation.isPending}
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

              {/* ✅ NEW SECTION: Pending Media Uploads */}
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
                          <Button size="sm" onClick={() => approveMedia(item)}>Approve</Button>
                          <Button size="sm" variant="destructive" onClick={() => rejectMedia(item.name)}>Reject</Button>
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
