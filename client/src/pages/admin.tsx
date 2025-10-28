import { useState, useEffect } from "react";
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
import { MediaDisplay } from "@/components/MediaDisplay";

export default function AdminPage() {

  const [error, setError] = useState("");
  const [publishing, setPublishing] = useState(false);
  const [authState, setAuthState] = useState<{ isAuthenticated: boolean; user?: any } | null>(null);
  const STORAGE_ACCOUNT = "islamophobiarecordings";
  const PENDING_CONTAINER = "pending-incidents";
  const PENDING_SAS_TOKEN = import.meta.env.VITE_AZURE_PENDING_SAS_TOKEN || "";

  const buildMediaUrl = (filename: string) => {
    if (filename.startsWith('http')) {
      return filename;
    }
    return `https://${STORAGE_ACCOUNT}.blob.core.windows.net/${PENDING_CONTAINER}/${encodeURIComponent(filename)}?${PENDING_SAS_TOKEN}`;
  };

  const isVideo = (filename: string) => {
    return /\.(mp4|webm|mov|avi|mkv)$/i.test(filename);
  };

  const isImage = (filename: string) => {
    return /\.(jpg|jpeg|png|gif|webp)$/i.test(filename);
  };



  useEffect(() => {
    fetch("/api/auth/me", { credentials: "include" })
      .then(res => res.json())

      .then(data => setAuthState(data))
      .catch(() => setAuthState({ isAuthenticated: false }));
  }, []);


  // --- Incidents (all) for the admin tabs
  // const { data: allIncidents = [], isLoading } = useQuery({
  //   queryKey: ["/api/admin/incidents/all"],
  //   enabled: authState?.isAuthenticated === true,
  // });
  const { data: allIncidents = [], isLoading } = useQuery({
    queryKey: ["/api/admin/incidents/all", authState?.user?.roles?.[0]],
    queryFn: async () => {
      const role = authState?.user?.roles?.[0];
      const res = await fetch(`/api/admin/incidents/all?role=${role}`, {
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to fetch incidents");
      return await res.json();
    },
    enabled: authState?.isAuthenticated === true,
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
    enabled: authState?.isAuthenticated === true,
  });


  // --- Enhance pending incidents with blob URLs from pendingMedia ---
  const blobMap: Record<string, string> = Object.fromEntries(
    (pendingMedia || [])
      .filter((b: any) => b?.name && b?.url)
      .map((b: any) => [b.name, b.url])
  );

  // Create enriched pending incidents array
  const pendingIncidentsWithUrls = (allIncidents as any[])
    .filter(
      (incident: any) =>
        incident.isApproved === "pending" ||
        incident.is_approved === "pending"
    )
    .map((incident: any) => {
      const mediaFiles = Array.isArray(incident.mediaFiles)
        ? incident.mediaFiles
        : [];
      const mediaUrls = mediaFiles
        .map((name: string) => blobMap[name] || null)
        .filter((url: string | null): url is string => !!url);

      return { ...incident, mediaUrls };
    });


  // --- Public media blobs (Azure "public" container)
  const {
    data: publicMedia = [],
    refetch: refetchPublicMedia,
  } = useQuery({
    queryKey: ["/api/admin/media/public"],
    queryFn: async () => {
      const res = await fetch("/api/admin/media/public");
      if (!res.ok) throw new Error("Failed to fetch public media");
      const data = await res.json();
      return data.blobs || [];
    },
    enabled: authState?.isAuthenticated === true,
  });

  // --- Role-based access control ---
  const roles = authState?.user?.roles || [];
  const isSuperAdmin = roles.includes("SuperAdmin");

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
    try {
      console.log("🗑️ Starting delete flow for incident:", id);

      // 1️⃣ Get incident & its mediaFiles from cache
const role = authState?.user?.roles?.[0];
const all = (queryClient.getQueryData<any[]>(["/api/admin/incidents/all", role]) ?? []);      const incident = all.find((i) => i.id === id);
      if (!incident) throw new Error(`Incident with id ${id} not found`);

      // 2️⃣ Delete blobs first (if any)
      if (incident?.mediaFiles?.length) {
        for (const original of incident.mediaFiles) {
          console.log("🖼️ Found mediaFile:", original);

          let blobName: string | null = null;
          const match = original.match(/\/public-incidents\/([^?]+)/);
          if (match) {
            blobName = match[1];
            console.log("📂 Extracted from URL:", blobName);
          } else if (!original.includes("/")) {
            blobName = original.trim();
            console.log("📂 Using plain filename:", blobName);
          } else {
            console.warn("⚠️ Could not extract blob name from:", original);
          }

          if (blobName) {
            const resp = await fetch(`/api/admin/media/public/${encodeURIComponent(blobName)}`, {
              method: "DELETE",
            });

            const json = await resp.json().catch(() => ({}));
            console.log(`🗑️ Delete request for ${blobName} →`, resp.status, json);

            if (!json.deleted) {
              console.warn(`⚠️ Blob '${blobName}' was not deleted (maybe already gone)`);
            }
          }
        }
      } else {
        console.log("ℹ️ No media files attached, skipping blob delete step.");
      }

      // 3️⃣ Delete DB row AFTER blobs
      console.log("🔥 Deleting incident from DB...");
      await apiRequest("DELETE", `/api/incidents/${id}`);

      // 4️⃣ Refresh queries
      queryClient.invalidateQueries({ queryKey: ["/api/incidents"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/incidents/all"] });
      refetchPublicMedia?.();

      console.log("✅ Delete completed. Reloading page in 5s...");
      setTimeout(() => {
        window.location.reload();
      }, 5000);
    } catch (error: any) {
      console.error("❌ Delete failed:", error);
      alert(`Failed to delete incident: ${error.message}`);
    }
  }

  if (authState === null) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p>Loading...</p>
      </div>
    );
  }



  if (!authState?.isAuthenticated) {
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

            {error && <p className="text-sm text-red-600">{error}</p>}

            <Button
              className="w-full"
              onClick={() => window.location.href = "/api/auth/login"}
            >
              Sign in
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
                    if (!confirm("⚠️ This will delete from Azure and remove the incident from the database. Are you sure?")) {
                      return;
                    }
                    try {
                      setPublishing(true);
                      await deleteIncidentById(incident.id);
                    } catch (e: any) {
                      alert(`Delete failed: ${e.message}`);
                    } finally {
                      setPublishing(false);
                    }
                  }}
                  disabled={publishing}
                >
                  {publishing ? (
                    <>
                      <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-red-600 mr-2"></div>
                      Deleting...
                    </>
                  ) : (
                    <>
                      <Trash2 className="h-4 w-4 mr-1" /> Delete
                    </>
                  )}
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
         {/* ✅ NEW: Contact Information Section */}
      {incident.allowContact === "yes" && incident.contactEmail && (
        <div className="mb-3 p-3 bg-blue-50 border border-blue-200 rounded-lg">
          <p className="text-sm font-medium text-blue-900 mb-1">Contact Information</p>
          <div className="flex items-center text-sm text-blue-700">
            <svg className="h-4 w-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
            </svg>
            <a href={`mailto:${incident.contactEmail}`} className="hover:underline">
              {incident.contactEmail}
            </a>
          </div>
        </div>
      )}
        {incident.mediaFiles && incident.mediaFiles.length > 0 && (
          <div className="border-t pt-3">
            <p className="text-sm font-medium text-gray-700 mb-2">Media Files:</p>
            <div className="grid grid-cols-1 gap-3">

              {incident.mediaFiles.map((file: string, index: number) => {
                console.log("🎥 File URL:", file); // ADD THIS LINE
                const filename = file.split("/").pop()?.split("?")[0] || file;

                return (
                  <div key={index} className="border rounded-lg p-3 bg-gray-50">
                    {isVideo(filename) ? (
                      <div className="mb-2">
                        <video src={file} controls className="w-full rounded" preload="metadata">
                          Your browser does not support the video tag.
                        </video>
                      </div>
                    ) : isImage(filename) ? (
                      <div className="mb-2">
                        <img src={file} alt={filename} className="w-full rounded" />
                      </div>
                    ) : (file.includes("youtube.com") || file.includes("youtu.be") ? null : (
                      <div className="p-4 text-center text-gray-500 bg-gray-100 rounded">
                        Unsupported file type
                      </div>
                    )
                    )}

                    <Badge variant="outline" className="text-xs">{filename}</Badge>
                  </div>
                );
              })}
            </div>
            <MediaDisplay mediaFiles={incident.mediaFiles.filter(
              (f: string) => f.includes("youtube.com") || f.includes("youtu.be")
            )} />  </div>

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
              <Button
                variant="outline"
                onClick={() => {
                  fetch("/api/auth/logout", { method: "POST", credentials: "include" })
                    .then(res => res.json())
                    .then(data => {
                      if (data.logoutUrl) {
                        window.location.href = data.logoutUrl; // go to Azure logout endpoint
                      } else {
                        window.location.href = "/"; // fallback to home
                      }
                    })
                    .catch(err => {
                      console.error("Logout failed", err);
                      window.location.href = "/";
                    });
                }}
              >
                Logout
              </Button>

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
              <TabsTrigger disabled={!isSuperAdmin} value="approved"><CheckCircle className="h-4 w-4" /> Approved ({approvedIncidents.length})</TabsTrigger>
              <TabsTrigger disabled={!isSuperAdmin} value="rejected"><XCircle className="h-4 w-4" /> Rejected ({rejectedIncidents.length})</TabsTrigger>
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
                  {pendingIncidentsWithUrls.map((incident) => (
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
