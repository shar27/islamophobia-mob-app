// import { useState } from "react";
// import { useQuery, useMutation } from "@tanstack/react-query";
// import { queryClient, apiRequest } from "@/lib/queryClient";
// import { Button } from "@/components/ui/button";
// import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
// import { Badge } from "@/components/ui/badge";
// import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
// import {
//   CheckCircle,
//   XCircle,
//   Clock,
//   ExternalLink,
//   MapPin,
//   Calendar,
//   Shield,
//   Trash2,
// } from "lucide-react";
// import type { Incident } from "@shared/schema";

// // ---------- Types ----------
// interface ExtendedIncident extends Omit<Incident, "mediaFiles"> {
//   sourceUrl?: string | null;
//   mediaFiles?: string[] | null;
//   is_approved?: string;
// }

// type ApprovalResponse = {
//   success: boolean;
//   incidentId: string;
//   status: "approved" | "rejected" | "pending";
//   message?: string;
// };

// interface AdminPanelProps {
//   children: React.ReactNode;
// }

// function ensureArray<T>(val: unknown): T[] {
//   return Array.isArray(val) ? (val as T[]) : [];
// }

// // ---------- Component ----------
// export function AdminPanel({ children }: AdminPanelProps) {
//   const [isOpen, setIsOpen] = useState(false);

//   // Get ALL incidents (admin-only)
//   const {
//     data: allIncidents = [],
//     isLoading,
//   } = useQuery<ExtendedIncident[]>({
//     queryKey: ["admin", "incidents", "all"],
//     enabled: isOpen,
//     initialData: [],
//     queryFn: async () => {
//       const res = await fetch("/api/admin/incidents/all", { credentials: "include" });
//       if (!res.ok) throw new Error(`Failed to fetch all incidents (${res.status})`);
//       return ensureArray<ExtendedIncident>(await res.json());
//     },
//   });

//   // Get PENDING incidents (admin-only)
//   const { data: pendingIncidents = [] } = useQuery<ExtendedIncident[]>({
//     queryKey: ["admin", "incidents", "pending"],
//     enabled: isOpen,
//     initialData: [],
//     queryFn: async () => {
//       const res = await fetch("/api/admin/pending-incidents", { credentials: "include" });
//       if (!res.ok) throw new Error(`Failed to fetch pending incidents (${res.status})`);
//       return ensureArray<ExtendedIncident>(await res.json());
//     },
//   });

//   // Approve / Reject mutation (admin-only)
//   const approveMutation = useMutation<
//     ApprovalResponse,
//     Error,
//     { id: string; action: "approve" | "reject" }
//   >({
//     mutationFn: async ({ id, action }) => {
//       const status = action === "approve" ? "approved" : "rejected";
//       const res = await fetch(`/api/admin/incidents/${id}/approval`, {
//         method: "PUT",
//         headers: { "Content-Type": "application/json" },
//         credentials: "include",
//         body: JSON.stringify({ status }),
//       });
//       const text = await res.text();
//       if (!res.ok) throw new Error(`Approval failed (${res.status}) ${text}`);
//       return JSON.parse(text) as ApprovalResponse;
//     },
//     onSuccess: () => {
//       queryClient.invalidateQueries({ queryKey: ["admin", "incidents", "all"] });
//       queryClient.invalidateQueries({ queryKey: ["admin", "incidents", "pending"] });
//     },
//     onError: (err) => {
//       console.error("❌ approval error", err);
//       alert(String(err.message || err));
//     },
//   });

//   // Delete incident (still via API, but keep under admin control)
//   const deleteMutation = useMutation({
//     mutationFn: async (id: string) => apiRequest("DELETE", `/api/incidents/${id}`),
//     onSuccess: () => {
//       queryClient.invalidateQueries({ queryKey: ["admin", "incidents", "all"] });
//       queryClient.invalidateQueries({ queryKey: ["admin", "incidents", "pending"] });
//     },
//   });

//   // Categorize incidents
//   const approvedIncidents = allIncidents.filter(
//     (i) => i.isApproved === "approved" || i.is_approved === "approved"
//   );
//   const rejectedIncidents = allIncidents.filter(
//     (i) => i.isApproved === "rejected" || i.is_approved === "rejected"
//   );

//   // Helpers for styling
//   const getSeverityColor = (severity: string): string => {
//     switch (severity) {
//       case "critical":
//         return "bg-red-600 text-white";
//       case "high":
//         return "bg-red-500 text-white";
//       case "medium":
//         return "bg-orange-500 text-white";
//       case "low":
//         return "bg-green-600 text-white";
//       default:
//         return "bg-gray-500 text-white";
//     }
//   };

//   const getSourceBadge = (incident: ExtendedIncident): JSX.Element => {
//     if (incident.sourceUrl) {
//       if (incident.sourceUrl.includes("x.com"))
//         return (
//           <Badge variant="outline" className="bg-black-50">
//             X
//           </Badge>
//         );
//       if (incident.sourceUrl.includes("instagram.com"))
//         return (
//           <Badge variant="outline" className="bg-pink-50">
//             Instagram
//           </Badge>
//         );
//       if (incident.sourceUrl.includes("facebook.com"))
//         return (
//           <Badge variant="outline" className="bg-blue-100">
//             Facebook
//           </Badge>
//         );
//       return (
//         <Badge variant="outline" className="bg-purple-50">
//           Social Media
//         </Badge>
//       );
//     }
//     return (
//       <Badge variant="outline" className="bg-gray-50">
//         Manual Report
//       </Badge>
//     );
//   };

//   // Incident Card Component
//   const IncidentCard = ({ incident }: { incident: ExtendedIncident }): JSX.Element => (
//     <Card className="mb-4">
//       <CardHeader className="pb-3">
//         <div className="flex justify-between items-start">
//           <div className="flex-1">
//             <CardTitle className="text-lg font-semibold text-gray-900 mb-2">
//               {incident.title}
//             </CardTitle>
//             <div className="flex items-center gap-2 mb-2">
//               <Badge className={getSeverityColor(incident.severity)}>
//                 {incident.severity.toUpperCase()}
//               </Badge>
//               {getSourceBadge(incident)}
//             </div>
//           </div>

//           {(incident.isApproved === "pending" || incident.is_approved === "pending") && (
//             <div className="flex gap-2 ml-4">
//               <Button
//                 size="sm"
//                 variant="outline"
//                 className="border-green-600 text-green-600 hover:bg-green-600 hover:text-white"
//                 onClick={() => approveMutation.mutate({ id: incident.id, action: "approve" })}
//                 disabled={approveMutation.isPending}
//                 data-testid={`button-approve-${incident.id}`}
//               >
//                 <CheckCircle className="h-4 w-4 mr-1" />
//                 Approve
//               </Button>

//               <Button
//                 size="sm"
//                 variant="outline"
//                 className="border-red-600 text-red-600 hover:bg-red-600 hover:text-white"
//                 onClick={() => approveMutation.mutate({ id: incident.id, action: "reject" })}
//                 disabled={approveMutation.isPending}
//                 data-testid={`button-reject-${incident.id}`}
//               >
//                 <XCircle className="h-4 w-4 mr-1" />
//                 Reject
//               </Button>
//             </div>
//           )}

//           {(incident.isApproved === "approved" || incident.is_approved === "approved") && (
//             <div className="flex gap-2 ml-4">
//               <Button
//                 size="sm"
//                 variant="outline"
//                 className="border-red-600 text-red-600 hover:bg-red-600 hover:text-white"
//                 onClick={() => deleteMutation.mutate(incident.id)}
//                 disabled={deleteMutation.isPending}
//                 data-testid={`button-delete-${incident.id}`}
//               >
//                 <Trash2 className="h-4 w-4 mr-1" />
//                 Delete
//               </Button>
//             </div>
//           )}
//         </div>
//       </CardHeader>

//       <CardContent>
//         <p className="text-gray-700 mb-3">{incident.description}</p>

//         <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm text-gray-600 mb-3">
//           <div className="flex items-center">
//             <MapPin className="h-4 w-4 mr-1" />
//             {incident.location}
//           </div>
//           <div className="flex items-center">
//             <Calendar className="h-4 w-4 mr-1" />
//             {new Date(String(incident.incidentDate)).toLocaleDateString()}
//           </div>
//           <div className="flex items-center">
//             <Shield className="h-4 w-4 mr-1" />
//             {incident.incidentType || "General"}
//           </div>
//           {incident.sourceUrl && (
//             <div className="flex items-center">
//               <ExternalLink className="h-4 w-4 mr-1" />
//               <a
//                 href={incident.sourceUrl}
//                 target="_blank"
//                 rel="noopener noreferrer"
//                 className="text-blue-600 hover:text-blue-800 underline"
//               >
//                 View Source
//               </a>
//             </div>
//           )}
//         </div>

//         {incident.mediaFiles && incident.mediaFiles.length > 0 && (
//           <div className="border-t pt-3">
//             <p className="text-sm font-medium text-gray-700 mb-2">Media Files:</p>
//             <div className="flex flex-wrap gap-2">
//               {incident.mediaFiles.map((file, index) => (
//                 <Badge key={index} variant="outline" className="text-xs">
//                   {file.split("/").pop()}
//                 </Badge>
//               ))}
//             </div>
//           </div>
//         )}
//       </CardContent>
//     </Card>
//   );

//   return (
//     <>
//       <div onClick={() => setIsOpen(true)}>{children}</div>

//       {isOpen && (
//         <div className="fixed inset-0 bg-black bg-opacity-50 z-[9999] flex items-center justify-center p-4">
//           <div className="bg-white rounded-xl shadow-xl max-w-6xl w-full max-h-[90vh] overflow-hidden">
//             <div className="p-6 border-b border-gray-200">
//               <div className="flex justify-between items-center">
//                 <h2 className="text-xl font-semibold text-gray-900">
//                   Admin Panel - Incident Management
//                 </h2>
//                 <Button variant="outline" onClick={() => setIsOpen(false)} data-testid="button-close-admin">
//                   Close
//                 </Button>
//               </div>
//             </div>

//             <div className="p-6 overflow-y-auto max-h-[calc(90vh-120px)]">
//               {isLoading ? (
//                 <div className="text-center py-8">
//                   <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto"></div>
//                   <p className="mt-2 text-gray-600">Loading incidents...</p>
//                 </div>
//               ) : (
//                 <Tabs defaultValue="pending" className="w-full">
//                   <TabsList className="grid w-full grid-cols-3">
//                     <TabsTrigger value="pending" className="flex items-center gap-2">
//                       <Clock className="h-4 w-4" />
//                       Pending ({pendingIncidents.length})
//                     </TabsTrigger>
//                     <TabsTrigger value="approved" className="flex items-center gap-2">
//                       <CheckCircle className="h-4 w-4" />
//                       Approved ({approvedIncidents.length})
//                     </TabsTrigger>
//                     <TabsTrigger value="rejected" className="flex items-center gap-2">
//                       <XCircle className="h-4 w-4" />
//                       Rejected ({rejectedIncidents.length})
//                     </TabsTrigger>
//                   </TabsList>

//                   <TabsContent value="pending" className="mt-4">
//                     {pendingIncidents.length === 0 ? (
//                       <div className="text-center py-8">
//                         <Clock className="h-12 w-12 text-gray-400 mx-auto mb-4" />
//                         <p className="text-gray-600">No pending incidents to review</p>
//                       </div>
//                     ) : (
//                       <div>
//                         <p className="text-sm text-gray-600 mb-4">
//                           Review incidents collected from social media monitoring and manual submissions.
//                         </p>
//                         {pendingIncidents.map((incident) => (
//                           <IncidentCard key={incident.id} incident={incident} />
//                         ))}
//                       </div>
//                     )}
//                   </TabsContent>

//                   <TabsContent value="approved" className="mt-4">
//                     {approvedIncidents.length === 0 ? (
//                       <div className="text-center py-8">
//                         <CheckCircle className="h-12 w-12 text-gray-400 mx-auto mb-4" />
//                         <p className="text-gray-600">No approved incidents</p>
//                       </div>
//                     ) : (
//                       <div>
//                         <p className="text-sm text-gray-600 mb-4">
//                           Approved incidents that are visible on the public map.
//                         </p>
//                         {approvedIncidents.map((incident) => (
//                           <IncidentCard key={incident.id} incident={incident} />
//                         ))}
//                       </div>
//                     )}
//                   </TabsContent>

//                   <TabsContent value="rejected" className="mt-4">
//                     {rejectedIncidents.length === 0 ? (
//                       <div className="text-center py-8">
//                         <XCircle className="h-12 w-12 text-gray-400 mx-auto mb-4" />
//                         <p className="text-gray-600">No rejected incidents</p>
//                       </div>
//                     ) : (
//                       <div>
//                         <p className="text-sm text-gray-600 mb-4">
//                           Incidents that were reviewed and rejected.
//                         </p>
//                         {rejectedIncidents.map((incident) => (
//                           <IncidentCard key={incident.id} incident={incident} />
//                         ))}
//                       </div>
//                     )}
//                   </TabsContent>
//                 </Tabs>
//               )}
//             </div>
//           </div>
//         </div>
//       )}
//     </>
//   );
// }
