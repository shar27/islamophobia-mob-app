import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { MapContainer, TileLayer, CircleMarker, Popup } from "react-leaflet";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Shield,
  Plus,
  MapPin,
  InfoIcon,
  Calendar,
  Search,
  Mail,
  ArrowUpDown,
  Filter,
  Video,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import {
  insertIncidentSchema,
  type Incident,
  type InsertIncident,
} from "@shared/schema";
import { UK_BOUNDS, getSeverityColor, formatDate } from "@/lib/map-data";
import {
  reformStrongholds,
  plannedMarches,
  getRiskLevel,
  getMarchRiskLevel,
  type ReformArea,
  type PlannedMarch,
} from "@/lib/reform-data";
import {
  regionalRiskData,
  getRegionalRisk,
  getMostDangerousRegion,
} from "@/lib/regional-stats";
import { MediaUpload } from "@/components/MediaUpload";
import { SocialShare } from "@/components/SocialShare";
import { SocialMediaPanel } from "@/components/SocialMediaPanel";
import { SubmitPostModal } from "@/components/SubmitPostModal";
import { ContactModal } from "@/components/ContactModal";
import { SentimentSlideshow } from "@/components/SentimentSlideshow";

import { statisticsData, getKeyStatistics } from "@/lib/statistics-data";
import "leaflet/dist/leaflet.css";


export default function Home() {
  const { toast } = useToast();
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [submittedIncident, setSubmittedIncident] = useState<{
    id: string;
    title: string;
    description: string;
    shareableUrl?: string;
  } | null>(null);
  const [uploadedFiles, setUploadedFiles] = useState<string[]>([]);
  const [selectedFilters, setSelectedFilters] = useState({
    dateRange: "all",
    severities: ["critical", "high", "medium"],
    searchQuery: "",
  });
  const [showReformAreas, setShowReformAreas] = useState(false);
  const [showPlannedMarches, setShowPlannedMarches] = useState(false);
  const [userLocation, setUserLocation] = useState<string>("");
  const [isGettingLocation, setIsGettingLocation] = useState(false);
  const [searchLocationCoords, setSearchLocationCoords] = useState<{
    lat: number;
    lng: number;
  } | null>(null);

  // NEW STATE: Sorting and filtering for recent incidents
  const [incidentSortBy, setIncidentSortBy] = useState<
    "date" | "severity" | "location"
  >("date");
  const [incidentSortOrder, setIncidentSortOrder] = useState<"asc" | "desc">(
    "desc",
  );
  const [incidentTypeFilter, setIncidentTypeFilter] = useState<string>("all");
  // Azure Maps autocomplete state
  const [locationQuery, setLocationQuery] = useState("");
  const [locationSuggestions, setLocationSuggestions] = useState<string[]>([]);

  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;

  // Debounced fetch for Azure Maps location suggestions via our backend proxy
  useEffect(() => {
    if (!locationQuery || locationQuery.length < 3) {
      setLocationSuggestions([]);
      return;
    }

    const timeout = setTimeout(async () => {
      try {
        const res = await fetch(`/api/geocode?query=${encodeURIComponent(locationQuery)}`);
        if (!res.ok) throw new Error(`Geocode API failed with status ${res.status}`);
        const data = await res.json();
        setLocationSuggestions(data.results?.map((r: any) => r.address) || []);
      } catch (err) {
        console.error("Azure Maps autocomplete failed:", err);
        setLocationSuggestions([]);
      }
    }, 300);

    return () => clearTimeout(timeout);
  }, [locationQuery]);


  // Fetch incidents
  const { data: incidents = [], isLoading, error } = useQuery<Incident[]>({
    queryKey: ["/api/incidents"],
  });

  // Debug logging for production troubleshooting
  useEffect(() => {
    console.log('Frontend Debug:', {
      incidentsCount: incidents.length,
      isLoading,
      error: error?.message,
      firstIncident: incidents[0]?.title,
      environment: process.env.NODE_ENV || 'development'
    });
  }, [incidents.length, isLoading, error]);

  // Filter incidents based on selected filters
  const filteredIncidents = incidents.filter((incident) => {
    // Date filter
    if (selectedFilters.dateRange !== "all") {
      const now = new Date();
      const incidentDate = new Date(incident.incidentDate);
      const daysDiff = Math.ceil(
        (now.getTime() - incidentDate.getTime()) / (1000 * 60 * 60 * 24),
      );

      switch (selectedFilters.dateRange) {
        case "week":
          if (daysDiff > 7) return false;
          break;
        case "month":
          if (daysDiff > 30) return false;
          break;
        case "quarter":
          if (daysDiff > 90) return false;
          break;
        case "year":
          if (daysDiff > 365) return false;
          break;
      }
    }

    // Severity filter
    if (!selectedFilters.severities.includes(incident.severity)) {
      return false;
    }

    // Search filter - more flexible matching
    if (selectedFilters.searchQuery) {
      const searchTerm = selectedFilters.searchQuery.toLowerCase().trim();
      const locationText = incident.location.toLowerCase();
      const titleText = incident.title.toLowerCase();
      const descriptionText = incident.description.toLowerCase();

      // Check if search term matches any part of location, title, or description
      const hasMatch =
        locationText.includes(searchTerm) ||
        titleText.includes(searchTerm) ||
        descriptionText.includes(searchTerm) ||
        // Also check for partial city/area matches
        searchTerm
          .split(" ")
          .some((word) => word.length > 2 && locationText.includes(word));

      if (!hasMatch) {
        return false;
      }
    }

    return true;
  });

  // NEW: Sort and filter recent incidents
  // Reset to page 1 when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [selectedFilters, incidentTypeFilter, incidentSortBy, incidentSortOrder]);

  const processedIncidents = filteredIncidents
    .filter((incident) => {
      // Apply type filter
      if (
        incidentTypeFilter !== "all" &&
        incident.incidentType !== incidentTypeFilter
      ) {
        return false;
      }
      return true;
    })
    .sort((a, b) => {
      // Apply sorting
      let aValue, bValue;

      switch (incidentSortBy) {
        case "date":
          aValue = new Date(a.incidentDate).getTime();
          bValue = new Date(b.incidentDate).getTime();
          break;
        case "severity":
          // Define severity order for proper sorting
          const severityOrder = { critical: 4, high: 3, medium: 2, low: 1 };
          aValue = severityOrder[a.severity as keyof typeof severityOrder] || 0;
          bValue = severityOrder[b.severity as keyof typeof severityOrder] || 0;
          break;
        case "location":
          aValue = a.location.toLowerCase();
          bValue = b.location.toLowerCase();
          break;
        default:
          return 0;
      }

      if (incidentSortOrder === "asc") {
        return aValue < bValue ? -1 : aValue > bValue ? 1 : 0;
      } else {
        return aValue > bValue ? -1 : aValue < bValue ? 1 : 0;
      }
    });

  // Calculate statistics
  const stats = {
    total: incidents.length,
    localReports: incidents.length, // This should show as "Local Reports" in the UI
    thisMonth: incidents.filter((i) => {
      const daysDiff = Math.ceil(
        (new Date().getTime() - new Date(i.incidentDate).getTime()) /
        (1000 * 60 * 60 * 24),
      );
      return daysDiff <= 30;
    }).length,
    thisWeek: incidents.filter((i) => {
      const daysDiff = Math.ceil(
        (new Date().getTime() - new Date(i.incidentDate).getTime()) /
        (1000 * 60 * 60 * 24),
      );
      return daysDiff <= 7;
    }).length,
  };

  // Form for incident reporting
  const form = useForm<InsertIncident>({
    resolver: zodResolver(insertIncidentSchema),
    defaultValues: {
      title: "",
      description: "",
      location: "",
      latitude: 51.5074, // Default to London coordinates
      longitude: -0.1278,
      incidentType: "verbal", // Default to most common type
      severity: "medium", // Default to medium severity
      incidentDate: new Date().toISOString().split("T")[0], // Today's date
      incidentTime: "Not sure",
      contactEmail: "",
      allowContact: "no",
      mediaFiles: [],
    },
    mode: "onSubmit",
  });

  // Get user's current location
  const getCurrentLocation = () => {
    setIsGettingLocation(true);
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        async (position) => {
          const lat = position.coords.latitude;
          const lng = position.coords.longitude;

          try {
            // Reverse geocoding to get address
            const response = await fetch(
              `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json`,
            );
            const data = await response.json();
            const address = data.display_name || `${lat}, ${lng}`;

            form.setValue("location", address);
            form.setValue("latitude", lat);
            form.setValue("longitude", lng);
            setUserLocation(address);
          } catch (error) {
            // Fallback to coordinates if geocoding fails
            const coords = `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
            form.setValue("location", coords);
            form.setValue("latitude", lat);
            form.setValue("longitude", lng);
            setUserLocation(coords);
          }
          setIsGettingLocation(false);
        },
        (error) => {
          setIsGettingLocation(false);
          toast({
            title: "Location access denied",
            description:
              "Please enter your location manually or enable location access.",
            variant: "destructive",
          });
        },
      );
    } else {
      setIsGettingLocation(false);
      toast({
        title: "Geolocation not supported",
        description: "Please enter your location manually.",
        variant: "destructive",
      });
    }
  };

  // Submit incident mutation
  const submitIncidentMutation = useMutation({
    mutationFn: async (data: InsertIncident) => {
      const formData = { ...data, mediaFiles: uploadedFiles };
      const response = await apiRequest("POST", "/api/incidents", formData);
      return response;
    },
    onSuccess: (response: any) => {
      queryClient.invalidateQueries({ queryKey: ["/api/incidents"] });

      // Store submitted incident info for sharing
      setSubmittedIncident({
        id: response.id,
        title: form.getValues("title"),
        description: form.getValues("description"),
        shareableUrl: response.shareableUrl,
      });

      form.reset();
      setUploadedFiles([]);
      setUserLocation("");
      setIsReportModalOpen(false);

      // Show success toast immediately
      toast({
        title: "✓ Report Submitted Successfully",
        description:
          "Thank you for your report. It has been submitted for review and will be published once approved.",
        duration: 6000,
      });

      // Show sharing modal after toast
      setTimeout(() => {
        setIsShareModalOpen(true);
      }, 2000);
    },
    onError: (error: any) => {
      console.error("Submission error:", error);
      toast({
        title: "Submission Failed",
        description:
          error?.message ||
          "Failed to submit report. Please check all fields and try again.",
        variant: "destructive",
        duration: 5000,
      });
    },
  });

  // Geocoding function (simplified)
  const geocodeLocation = async (location: string) => {
    try {
      const response = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(location + ", UK")}&limit=1`,
      );
      const data = await response.json();

      if (data && data.length > 0) {
        return {
          latitude: parseFloat(data[0].lat),
          longitude: parseFloat(data[0].lon),
        };
      }

      // Fallback to center of UK if geocoding fails
      return { latitude: 54.5, longitude: -2.0 };
    } catch (error) {
      return { latitude: 54.5, longitude: -2.0 };
    }
  };

  const onSubmit = async (data: InsertIncident) => {
    const coordinates = await geocodeLocation(data.location);
    submitIncidentMutation.mutate({
      ...data,
      latitude: coordinates.latitude,
      longitude: coordinates.longitude,
    });
  };

  const updateSeverityFilter = (severity: string, checked: boolean) => {
    setSelectedFilters((prev) => ({
      ...prev,
      severities: checked
        ? [...prev.severities, severity]
        : prev.severities.filter((s) => s !== severity),
    }));
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto mb-4"></div>
          <p className="text-gray-600">Loading incidents...</p>
        </div>
      </div>
    );
  }

  // Get regional risk for display
  const currentRegionRisk = getRegionalRisk(
    selectedFilters.searchQuery || userLocation,
  );
  const mostDangerousRegion = getMostDangerousRegion();

  return (
    <div className="bg-gray-50">
      {/* Regional Risk Banner */}
      {currentRegionRisk && (
        <div
          className={`px-4 py-3 text-center font-semibold text-white ${currentRegionRisk.riskMultiplier >= 2.0
            ? "bg-red-600"
            : currentRegionRisk.riskMultiplier >= 1.5
              ? "bg-orange-600"
              : "bg-yellow-600"
            }`}
        >
          ⚠️ You are {Math.round((currentRegionRisk.riskMultiplier - 1) * 100)}%
          more likely to experience abuse in {currentRegionRisk.region}
          {currentRegionRisk.riskMultiplier >= 2.0 && " - HIGH RISK AREA"}
        </div>
      )}

      {/* Current Threat Alert */}
      {!currentRegionRisk && (
        <div className="bg-red-100 border-l-4 border-red-500 px-4 py-3">
          <div className="flex items-center">
            <div className="w-5 h-5 text-red-600 mr-3 flex items-center justify-center">
              ⚠️
            </div>
            <div className="text-sm">
              <strong className="text-red-800">URGENT SAFETY ALERT:</strong>
              <span className="text-red-700 ml-1">

              </span>
            </div>
          </div>
        </div>
      )}

      {/* Header */}
      <header className="bg-white shadow-sm border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center py-4 sm:py-0 sm:h-16 gap-3 sm:gap-0">
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 bg-gradient-to-r from-orange-600 to-red-600 rounded-lg flex items-center justify-center shadow-md">
                <svg
                  width="24"
                  height="24"
                  viewBox="0 0 32 32"
                  className="text-white"
                >
                  <path
                    d="M16 5 L12 8 L12 16 C12 21 14.5 25.5 16 26 C17.5 25.5 20 21 20 16 L20 8 Z"
                    fill="currentColor"
                    opacity="0.9"
                  />
                  <path
                    d="M16 22 C14 20.5 11 18 11 15.5 C11 14.1 12.1 13 13.5 13 C14.5 13 15.3 13.5 16 14.2 C16.7 13.5 17.5 13 18.5 13 C19.9 13 21 14.1 21 15.5 C21 18 18 20.5 16 22 Z"
                    fill="white"
                  />
                </svg>
              </div>
              <div>
                <h1 className="text-lg sm:text-xl font-semibold text-gray-900">
                  Islamophobia UK
                </h1>
                <p className="text-xs text-gray-500 hidden sm:block">
                  Official platform combating anti-Muslim incidents across
                  Britain
                </p>
              </div>
            </div>
            <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
              <Button
                onClick={() => setIsReportModalOpen(true)}
                className="bg-primary hover:bg-blue-700"
                data-testid="button-report-incident"
              >
                <Plus className="h-4 w-4 mr-2" />
                Report Incident
              </Button>
              <SubmitPostModal>
                <Button
                  variant="outline"
                  className="border-primary text-primary hover:bg-primary hover:text-white"
                >
                  <Shield className="h-4 w-4 mr-2" />
                  Submit Social Post
                </Button>
              </SubmitPostModal>
              <Button
                onClick={() => {
                  window.location.href = '/upload';
                }}
                variant="outline"
                className="border-red-500 text-red-600 hover:bg-red-500 hover:text-white"
                data-testid="button-upload-video"
              >
                <Video className="h-4 w-4 mr-2" />
                Upload Video
              </Button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-6">
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-4 sm:gap-6">
          {/* Sidebar */}
          <div className="lg:col-span-1 space-y-4 sm:space-y-6 order-2 lg:order-1">
            {/* Statistics Card */}
            <Card>
              <CardContent className="pt-6">
                <h3 className="text-lg font-semibold text-gray-900 mb-4">
                  Islamophobia UK Statistics
                </h3>
                <div className="space-y-4">
                  <div className="flex justify-between items-center">
                    <span className="text-gray-600">Tell MAMA 2024</span>
                    <span className="font-semibold text-red-600">6,313</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-gray-600">Verified Cases</span>
                    <span className="font-semibold text-orange-600">5,837</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-gray-600">Assault Increase</span>
                    <span className="font-semibold text-red-600">+73%</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-gray-600">Local Reports</span>
                    <span className="font-semibold text-gray-900">
                      {stats.total}
                    </span>
                  </div>
                </div>
                <div className="mt-4 pt-4 border-t border-gray-200">
                  <p className="text-xs text-gray-500">
                    Complete coverage: Major incidents, workplace
                    discrimination, online harassment, transport incidents,
                    university microaggressions, healthcare discrimination
                    across all UK regions
                  </p>
                </div>
              </CardContent>
            </Card>

            {/* Filters Card */}
            <Card>
              <CardContent className="pt-6">
                <h3 className="text-lg font-semibold text-gray-900 mb-4">
                  Filters
                </h3>

                {/* Date Range Filter */}
                <div className="space-y-3 mb-6">
                  <Label className="text-sm font-medium text-gray-700">
                    Date Range
                  </Label>
                  <Select
                    value={selectedFilters.dateRange}
                    onValueChange={(value) =>
                      setSelectedFilters((prev) => ({
                        ...prev,
                        dateRange: value,
                      }))
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Time</SelectItem>
                      <SelectItem value="week">Past Week</SelectItem>
                      <SelectItem value="month">Past Month</SelectItem>
                      <SelectItem value="quarter">Past 3 Months</SelectItem>
                      <SelectItem value="year">Past Year</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {/* Severity Filter */}
                <div className="space-y-3 mb-6">
                  <Label className="text-sm font-medium text-gray-700">
                    Severity Level
                  </Label>
                  <div className="space-y-2">
                    {[
                      {
                        id: "critical",
                        label: "Critical",
                        color: "text-red-800",
                      },
                      { id: "high", label: "High", color: "text-red-600" },
                      {
                        id: "medium",
                        label: "Medium",
                        color: "text-orange-600",
                      },
                      { id: "low", label: "Low", color: "text-green-600" },
                    ].map((severity) => (
                      <div
                        key={severity.id}
                        className="flex items-center space-x-2"
                      >
                        <Checkbox
                          id={severity.id}
                          checked={selectedFilters.severities.includes(
                            severity.id,
                          )}
                          onCheckedChange={(checked) =>
                            updateSeverityFilter(
                              severity.id,
                              checked as boolean,
                            )
                          }
                        />
                        <Label
                          htmlFor={severity.id}
                          className={`text-sm ${severity.color}`}
                        >
                          {severity.label}
                        </Label>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Location Search */}
                <div className="space-y-3 mb-6">
                  <Label className="text-sm font-medium text-gray-700">
                    Search Location
                  </Label>
                  <div className="relative">
                    <Search className="absolute left-3 top-3 h-4 w-4 text-gray-400" />
                    <Input
                      placeholder="Enter city, area, or keyword"
                      className="pl-10"
                      value={selectedFilters.searchQuery}
                      onChange={(e) => {
                        const query = e.target.value;
                        setSelectedFilters((prev) => ({
                          ...prev,
                          searchQuery: query,
                        }));

                        // Try to geocode the search location for map highlighting
                        if (query.length > 2) {
                          fetch(
                            `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query + ", UK")}&limit=1`,
                          )
                            .then((res) => res.json())
                            .then((data) => {
                              if (data && data.length > 0) {
                                setSearchLocationCoords({
                                  lat: parseFloat(data[0].lat),
                                  lng: parseFloat(data[0].lon),
                                });
                              }
                            })
                            .catch(() => setSearchLocationCoords(null));
                        } else {
                          setSearchLocationCoords(null);
                        }
                      }}
                      data-testid="input-search-location"
                    />
                  </div>
                </div>

                {/* Safety Overlays */}
                <div className="space-y-3">
                  <Label className="text-sm font-medium text-amber-700">
                    Community Safety Information
                  </Label>
                  <div className="space-y-2 p-3 bg-amber-50 border border-amber-200 rounded-lg">
                    <div className="flex items-center space-x-2">
                      <Checkbox
                        id="reform-areas"
                        checked={showReformAreas}
                        onCheckedChange={(checked) =>
                          setShowReformAreas(checked === true)
                        }
                        data-testid="checkbox-reform-areas"
                      />
                      <label
                        htmlFor="reform-areas"
                        className="text-xs text-amber-700"
                      >
                        Show Reform UK strongholds (high anti-Muslim areas)
                      </label>
                    </div>
                    <div className="flex items-center space-x-2">
                      <Checkbox
                        id="planned-marches"
                        checked={showPlannedMarches}
                        onCheckedChange={(checked) =>
                          setShowPlannedMarches(checked === true)
                        }
                        data-testid="checkbox-planned-marches"
                      />
                      <label
                        htmlFor="planned-marches"
                        className="text-xs text-amber-700"
                      >
                        Show planned far-right marches and protests
                      </label>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Legend Card */}
            <Card>
              <CardContent className="pt-6">
                <h3 className="text-lg font-semibold text-gray-900 mb-4">
                  Map Legend
                </h3>
                <div className="space-y-3">
                  <div className="flex items-center space-x-3">
                    <div className="w-4 h-4 bg-red-800 rounded-full"></div>
                    <span className="text-sm text-gray-700">
                      Critical Severity
                    </span>
                  </div>
                  <div className="flex items-center space-x-3">
                    <div className="w-4 h-4 bg-red-500 rounded-full"></div>
                    <span className="text-sm text-gray-700">High Severity</span>
                  </div>
                  <div className="flex items-center space-x-3">
                    <div className="w-4 h-4 bg-orange-500 rounded-full"></div>
                    <span className="text-sm text-gray-700">
                      Medium Severity
                    </span>
                  </div>
                  <div className="flex items-center space-x-3">
                    <div className="w-4 h-4 bg-green-500 rounded-full"></div>
                    <span className="text-sm text-gray-700">Low Severity</span>
                  </div>
                  {selectedFilters.searchQuery && searchLocationCoords && (
                    <div className="flex items-center space-x-3 border-t pt-3 mt-3">
                      <div className="w-4 h-4 bg-blue-500 border-2 border-blue-700 rounded-full"></div>
                      <span className="text-sm text-gray-700">
                        Search Location
                      </span>
                    </div>
                  )}
                  {showReformAreas && (
                    <>
                      <div className="border-t pt-3 mt-3">
                        <h4 className="text-sm font-medium text-amber-700 mb-2">
                          Reform UK Areas
                        </h4>
                        <div className="flex items-center space-x-3">
                          <div className="w-4 h-4 bg-red-600 border-2 border-red-800 rounded-full"></div>
                          <span className="text-sm text-gray-700">
                            High Risk
                          </span>
                        </div>
                        <div className="flex items-center space-x-3">
                          <div className="w-4 h-4 bg-orange-500 border-2 border-orange-700 rounded-full"></div>
                          <span className="text-sm text-gray-700">
                            Medium Risk
                          </span>
                        </div>
                      </div>
                    </>
                  )}
                  {showPlannedMarches && (
                    <>
                      <div className="border-t pt-3 mt-3">
                        <h4 className="text-sm font-medium text-amber-700 mb-2">
                          Planned Events
                        </h4>
                        <div className="flex items-center space-x-3">
                          <div className="w-4 h-4 bg-red-800 border-2 border-red-900 rounded-full"></div>
                          <span className="text-sm text-gray-700">
                            High Risk Event
                          </span>
                        </div>
                        <div className="flex items-center space-x-3">
                          <div className="w-4 h-4 bg-orange-700 border-2 border-orange-800 rounded-full"></div>
                          <span className="text-sm text-gray-700">
                            Medium Risk Event
                          </span>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Map Container */}
          <div className="lg:col-span-3 order-1 lg:order-2">
            <Card className="overflow-hidden">
              <div className="p-3 sm:p-4 border-b border-gray-200">
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
                  <h2 className="text-lg font-semibold text-gray-900">
                    Incident Locations
                  </h2>
                  <div className="flex items-center space-x-2 text-xs sm:text-sm text-gray-500">
                    <InfoIcon className="h-4 w-4" />
                    <span className="hidden sm:inline">
                      Click markers for details
                    </span>
                    <span className="sm:hidden">Tap markers</span>
                  </div>
                </div>
              </div>

              <div className="h-64 sm:h-80 lg:h-[600px]">
                <MapContainer
                  center={UK_BOUNDS.center}
                  zoom={UK_BOUNDS.zoom}
                  maxBounds={UK_BOUNDS.maxBounds}
                  className="h-full w-full"
                  attributionControl={true}
                >
                  <TileLayer
                    attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                    url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                  />

                  {/* Search Location Marker */}
                  {searchLocationCoords && (
                    <CircleMarker
                      center={[
                        searchLocationCoords.lat,
                        searchLocationCoords.lng,
                      ]}
                      radius={12}
                      fillColor="#3b82f6"
                      color="#1d4ed8"
                      weight={3}
                      opacity={1}
                      fillOpacity={0.3}
                    >
                      <Popup>
                        <div className="p-2">
                          <h3 className="font-semibold text-sm text-blue-800">
                            🔍 Search Location
                          </h3>
                          <p className="text-xs text-gray-600">
                            {selectedFilters.searchQuery}
                          </p>
                        </div>
                      </Popup>
                    </CircleMarker>
                  )}

                  {filteredIncidents.map((incident) => (
                    <CircleMarker
                      key={incident.id}
                      center={[incident.latitude, incident.longitude]}
                      radius={8}
                      fillColor={getSeverityColor(incident.severity)}
                      color="#fff"
                      weight={2}
                      opacity={1}
                      fillOpacity={0.8}
                    >
                      <Popup>
                        <div className="p-2 max-w-xs">
                          <h3 className="font-semibold text-sm mb-1">
                            {incident.title}
                          </h3>
                          <p className="text-xs text-gray-600 mb-2">
                            {incident.description}
                          </p>
                          <div className="text-xs text-gray-500">
                            <div
                              className="inline-block w-2 h-2 rounded-full mr-1"
                              style={{
                                backgroundColor: getSeverityColor(
                                  incident.severity,
                                ),
                              }}
                            ></div>
                            {incident.severity.charAt(0).toUpperCase() +
                              incident.severity.slice(1)}{" "}
                            • {formatDate(incident.incidentDate)}
                          </div>
                        </div>
                      </Popup>
                    </CircleMarker>
                  ))}

                  {/* Reform UK Strongholds Overlay */}
                  {showReformAreas &&
                    reformStrongholds.map((area) => (
                      <CircleMarker
                        key={`reform-${area.id}`}
                        center={[area.latitude, area.longitude]}
                        radius={12}
                        fillColor={getRiskLevel(area)}
                        color="#000"
                        weight={3}
                        opacity={0.8}
                        fillOpacity={0.3}
                      >
                        <Popup>
                          <div className="p-2 max-w-xs">
                            <h3 className="font-semibold text-sm mb-1 text-amber-800">
                              ⚠️ Reform UK Stronghold
                            </h3>
                            <h4 className="font-medium text-sm mb-1">
                              {area.constituency}
                            </h4>
                            <p className="text-xs text-gray-600 mb-2">
                              {area.description}
                            </p>
                            <div className="text-xs text-gray-500">
                              <div>Vote Share: {area.voteShare}%</div>
                              <div>
                                Position:{" "}
                                {area.position === "won"
                                  ? "Reform Won Seat"
                                  : area.position === "second"
                                    ? "Came Second"
                                    : "Strong Showing"}
                              </div>
                              <div
                                className={`font-semibold ${area.riskLevel === "high" ? "text-red-600" : "text-orange-600"}`}
                              >
                                {area.riskLevel.toUpperCase()} RISK for Muslim
                                communities
                              </div>
                            </div>
                          </div>
                        </Popup>
                      </CircleMarker>
                    ))}

                  {/* Planned Marches Overlay */}
                  {showPlannedMarches &&
                    plannedMarches.map((march) => (
                      <CircleMarker
                        key={`march-${march.id}`}
                        center={[march.latitude, march.longitude]}
                        radius={10}
                        fillColor={getMarchRiskLevel(march)}
                        color="#fff"
                        weight={3}
                        opacity={1}
                        fillOpacity={0.7}
                      >
                        <Popup>
                          <div className="p-2 max-w-xs">
                            <h3 className="font-semibold text-sm mb-1 text-red-800">
                              🚨 Planned Event
                            </h3>
                            <h4 className="font-medium text-sm mb-1">
                              {march.title}
                            </h4>
                            <p className="text-xs text-gray-600 mb-2">
                              {march.description}
                            </p>
                            <div className="text-xs text-gray-500">
                              <div>
                                Date:{" "}
                                {new Date(march.date).toLocaleDateString()}
                              </div>
                              <div>Organizer: {march.organizer}</div>
                              <div>Status: {march.status.toUpperCase()}</div>
                              <div
                                className={`font-semibold ${march.riskLevel === "high" ? "text-red-600" : "text-orange-600"}`}
                              >
                                {march.riskLevel.toUpperCase()} RISK EVENT
                              </div>
                            </div>
                          </div>
                        </Popup>
                      </CircleMarker>
                    ))}
                </MapContainer>
              </div>
            </Card>
          </div>
        </div>

        {/* Social Media Integration Panel */}
        <div className="mt-6 sm:mt-8">
          <SocialMediaPanel />
        </div>

        {/* Recent Incidents List */}
        <div className="mt-6 sm:mt-8">
          <Card>
            <div className="p-4 sm:p-6 border-b border-gray-200 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
              <h2 className="text-lg font-semibold text-gray-900">
                Recent Incidents
              </h2>

              {/* NEW: Sorting and Filtering Controls */}
              <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
                <Select
                  value={incidentSortBy}
                  onValueChange={(value: "date" | "severity" | "location") =>
                    setIncidentSortBy(value)
                  }
                >
                  <SelectTrigger className="w-full sm:w-[180px]">
                    <div className="flex items-center">
                      <ArrowUpDown className="h-4 w-4 mr-2" />
                      <span>Sort by</span>
                    </div>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="date">Date</SelectItem>
                    <SelectItem value="severity">Severity</SelectItem>
                    <SelectItem value="location">Location</SelectItem>
                  </SelectContent>
                </Select>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setIncidentSortOrder(
                      incidentSortOrder === "asc" ? "desc" : "asc",
                    )
                  }
                  className="w-full sm:w-auto"
                >
                  {incidentSortOrder === "asc" ? "↑ Ascending" : "↓ Descending"}
                </Button>

                <Select
                  value={incidentTypeFilter}
                  onValueChange={setIncidentTypeFilter}
                >
                  <SelectTrigger className="w-full sm:w-[180px]">
                    <div className="flex items-center">
                      <Filter className="h-4 w-4 mr-2" />
                      <span>Filter type</span>
                    </div>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Types</SelectItem>
                    <SelectItem value="verbal">Verbal Harassment</SelectItem>
                    <SelectItem value="physical">Physical Assault</SelectItem>
                    <SelectItem value="online">Online Harassment</SelectItem>
                    <SelectItem value="workplace">Workplace</SelectItem>
                    <SelectItem value="education">Education</SelectItem>
                    <SelectItem value="public">Public Service</SelectItem>
                    <SelectItem value="property">Property Damage</SelectItem>
                    <SelectItem value="other">Other</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="divide-y divide-gray-200">
              {processedIncidents
                .slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage)
                .map((incident) => (
                  <div
                    key={incident.id}
                    className="p-4 sm:p-6 hover:bg-gray-50 transition-colors"
                    data-testid={`incident-${incident.id}`}
                  >
                    <div className="flex items-start space-x-3 sm:space-x-4">
                      <div
                        className="w-3 h-3 rounded-full mt-2 flex-shrink-0"
                        style={{
                          backgroundColor: getSeverityColor(incident.severity),
                        }}
                      ></div>
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between mb-2 gap-1">
                          <h3 className="text-sm font-medium text-gray-900 line-clamp-2">
                            {incident.title}
                          </h3>
                          <span className="text-xs text-gray-500 flex-shrink-0">
                            {formatDate(incident.incidentDate)}
                          </span>
                        </div>
                        <p className="text-sm text-gray-600 mb-2 line-clamp-3">
                          {incident.description.includes('Source:') ? (
                            <>
                              {incident.description.split('Source:')[0].trim()}
                              <br />
                              <a
                                href={incident.description.split('Source:')[1].trim()}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-blue-600 hover:text-blue-800 underline text-xs"
                              >
                                📰 Read news source
                              </a>
                            </>
                          ) : (
                            incident.description
                          )}
                        </p>
                        <div className="flex flex-col sm:flex-row sm:items-center sm:space-x-4 text-xs text-gray-500 gap-1 sm:gap-0">
                          <span className="flex items-center">
                            <MapPin className="inline h-3 w-3 mr-1" />
                            {incident.location}
                          </span>
                          <span
                            className={`flex-shrink-0 ${incident.severity === "critical"
                              ? "text-red-800"
                              : incident.severity === "high"
                                ? "text-red-600"
                                : incident.severity === "medium"
                                  ? "text-orange-600"
                                  : "text-green-600"
                              }`}
                          >
                            {incident.severity.charAt(0).toUpperCase() +
                              incident.severity.slice(1)}{" "}
                            Severity
                          </span>
                          <span className="text-xs bg-gray-100 px-2 py-1 rounded">
                            {incident.incidentType.charAt(0).toUpperCase() +
                              incident.incidentType.slice(1)}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}

              {processedIncidents.length === 0 && !isLoading && (
                <div className="p-8 text-center text-gray-500">
                  {incidents.length === 0
                    ? "Loading incident data..."
                    : "No incidents match your current filters. Try adjusting your criteria."
                  }
                </div>
              )}
              {isLoading && (
                <div className="p-8 text-center text-gray-500">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto mb-2"></div>
                  Loading incidents...
                </div>
              )}
            </div>

            {/* Pagination Controls */}
            {processedIncidents.length > itemsPerPage && (
              <div className="flex items-center justify-between px-4 py-3 border-t border-gray-200">
                <div className="flex items-center text-sm text-gray-500">
                  Showing {(currentPage - 1) * itemsPerPage + 1} to{" "}
                  {Math.min(currentPage * itemsPerPage, processedIncidents.length)} of{" "}
                  {processedIncidents.length} incidents
                </div>
                <div className="flex items-center space-x-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setCurrentPage(Math.max(1, currentPage - 1))}
                    disabled={currentPage === 1}
                    data-testid="pagination-prev"
                  >
                    Previous
                  </Button>
                  <div className="flex items-center space-x-1">
                    {Array.from({ length: Math.ceil(processedIncidents.length / itemsPerPage) })
                      .map((_, index) => index + 1)
                      .filter((page) => {
                        const totalPages = Math.ceil(processedIncidents.length / itemsPerPage);
                        return (
                          page === 1 ||
                          page === totalPages ||
                          Math.abs(page - currentPage) <= 1
                        );
                      })
                      .map((page, index, filteredPages) => (
                        <div key={page} className="flex items-center">
                          {index > 0 && filteredPages[index - 1] !== page - 1 && (
                            <span className="px-2 text-gray-400">...</span>
                          )}
                          <Button
                            variant={currentPage === page ? "default" : "outline"}
                            size="sm"
                            onClick={() => setCurrentPage(page)}
                            className="min-w-[40px]"
                            data-testid={`pagination-page-${page}`}
                          >
                            {page}
                          </Button>
                        </div>
                      ))}
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      setCurrentPage(
                        Math.min(
                          Math.ceil(processedIncidents.length / itemsPerPage),
                          currentPage + 1
                        )
                      )
                    }
                    disabled={
                      currentPage === Math.ceil(processedIncidents.length / itemsPerPage)
                    }
                    data-testid="pagination-next"
                  >
                    Next
                  </Button>
                </div>
              </div>
            )}
          </Card>
        </div>
      </main>

      {/* Report Modal */}
      <Modal
        isOpen={isReportModalOpen}
        onClose={() => setIsReportModalOpen(false)}
        title="Report an Incident"
        subtitle="Help document Islamophobia incidents to raise awareness and support affected communities."
      >
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            {/* Content Guidelines */}
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
              <h3 className="text-sm font-medium text-blue-900 mb-2">
                Content Guidelines
              </h3>
              <ul className="text-xs text-blue-800 space-y-1">
                <li>• Provide factual, objective descriptions</li>
                <li>
                  • Protect privacy - avoid full names or identifying details
                </li>
                <li>• Focus on the incident, not personal opinions</li>
                <li>• Reports are reviewed before publication</li>
              </ul>
            </div>

            {/* Incident Type */}
            <FormField
              control={form.control}
              name="incidentType"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Incident Type</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value}>
                    <FormControl>
                      <SelectTrigger
                        data-testid="select-incident-type"
                        className="cursor-pointer"
                      >
                        <SelectValue placeholder="Select incident type" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent className="z-[10000]">
                      <SelectItem value="verbal" data-testid="option-verbal">
                        Verbal Harassment
                      </SelectItem>
                      <SelectItem
                        value="physical"
                        data-testid="option-physical"
                      >
                        Physical Assault
                      </SelectItem>
                      <SelectItem value="online" data-testid="option-online">
                        Online Harassment
                      </SelectItem>
                      <SelectItem
                        value="workplace"
                        data-testid="option-workplace"
                      >
                        Workplace Discrimination
                      </SelectItem>
                      <SelectItem
                        value="education"
                        data-testid="option-education"
                      >
                        Educational Institution
                      </SelectItem>
                      <SelectItem value="public" data-testid="option-public">
                        Public Service Discrimination
                      </SelectItem>
                      <SelectItem
                        value="property"
                        data-testid="option-property"
                      >
                        Property Damage
                      </SelectItem>
                      <SelectItem value="other" data-testid="option-other">
                        Other
                      </SelectItem>
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Title */}
            <FormField
              control={form.control}
              name="title"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Incident Title</FormLabel>
                  <FormControl>
                    <Input
                      placeholder="Brief summary of the incident"
                      {...field}
                      autoFocus
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Date and Time */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="incidentDate"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Date of Incident</FormLabel>
                    <FormControl>
                      <Input type="date" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="incidentTime"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Time of Incident</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger
                          data-testid="select-incident-time"
                          className="cursor-pointer"
                        >
                          <SelectValue placeholder="Select time of incident" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent className="z-[10000]">
                        <SelectItem value="Morning" data-testid="option-morning">
                          Morning
                        </SelectItem>
                        <SelectItem value="Afternoon" data-testid="option-afternoon">
                          Afternoon
                        </SelectItem>
                        <SelectItem value="Evening" data-testid="option-evening">
                          Evening
                        </SelectItem>
                        <SelectItem value="Notsure" data-testid="option-notsure">
                          Not sure
                        </SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            {/* Location */}
            <FormField
              control={form.control}
              name="location"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Location</FormLabel>
                  <div className="flex space-x-2 relative">
                    <FormControl>
                      <div className="relative w-full">
                        <Input
                          placeholder="City, area, or specific location"
                          value={locationQuery}
                          onChange={(e) => {
                            setLocationQuery(e.target.value);
                            field.onChange(e.target.value);
                          }}
                          className="flex-1"
                        />
                        {locationSuggestions.length > 0 && (
                          <ul className="absolute left-0 right-0 bg-white border rounded shadow z-50 max-h-64 overflow-auto">
                            {locationSuggestions.map((suggestion, i) => (
                              <li
                                key={i}
                                className="px-3 py-2 hover:bg-gray-100 cursor-pointer"
                                onClick={() => {
                                  field.onChange(suggestion);
                                  setLocationQuery(suggestion);
                                  setLocationSuggestions([]);
                                }}
                              >
                                {suggestion}
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </FormControl>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={getCurrentLocation}
                      disabled={isGettingLocation}
                      className="flex-shrink-0"
                      data-testid="button-get-location"
                    >
                      {isGettingLocation ? (
                        <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-current"></div>
                      ) : (
                        <MapPin className="h-4 w-4" />
                      )}
                    </Button>
                  </div>


                  <p className="text-xs text-gray-500">
                    {userLocation
                      ? `Auto-detected: ${userLocation.substring(0, 50)}${userLocation.length > 50 ? "..." : ""}`
                      : "Click the location button to auto-fill your current location (you can edit after)"}
                  </p>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Description */}
            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Description</FormLabel>
                  <FormControl>
                    <Textarea
                      rows={4}
                      placeholder="Provide a factual description of what occurred..."
                      className="resize-none"
                      {...field}
                    />
                  </FormControl>
                  <p className="text-xs text-gray-500">
                    Focus on what happened, when, and where. Avoid identifying
                    specific individuals.
                  </p>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Severity Assessment */}
            <FormField
              control={form.control}
              name="severity"
              render={({ field }) => (
                <FormItem className="space-y-3">
                  <FormLabel>Severity Level</FormLabel>
                  <FormControl>
                    <RadioGroup
                      onValueChange={field.onChange}
                      value={field.value}
                      className="flex flex-col space-y-2"
                    >
                      <div className="flex items-center space-x-2">
                        <RadioGroupItem value="low" id="low" />
                        <Label htmlFor="low" className="text-sm">
                          Low - Microaggressions, minor discrimination
                        </Label>
                      </div>
                      <div className="flex items-center space-x-2">
                        <RadioGroupItem value="medium" id="medium" />
                        <Label htmlFor="medium" className="text-sm">
                          Medium - Verbal harassment, significant discrimination
                        </Label>
                      </div>
                      <div className="flex items-center space-x-2">
                        <RadioGroupItem value="high" id="high" />
                        <Label htmlFor="high" className="text-sm">
                          High - Threats, physical assault, property damage
                        </Label>
                      </div>
                    </RadioGroup>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Media Upload */}
            <MediaUpload
              onFilesChange={setUploadedFiles}
              uploadedFiles={uploadedFiles}
            />

            {/* Contact Email */}
            <FormField
              control={form.control}
              name="contactEmail"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Contact Email (Optional)</FormLabel>
                  <FormControl>
                    <Input
                      type="email"
                      placeholder="your.email@example.com"
                      {...field}
                    />
                  </FormControl>
                  <p className="text-xs text-gray-500">
                    Only used for follow-up questions about the report. Not
                    displayed publicly.
                  </p>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Allow Contact */}
            <FormField
              control={form.control}
              name="allowContact"
              render={({ field }) => (
                <FormItem className="space-y-3">
                  <FormLabel>Contact Preference</FormLabel>
                  <FormControl>
                    <RadioGroup
                      onValueChange={field.onChange}
                      value={field.value}
                      className="flex flex-col space-y-2"
                    >
                      <div className="flex items-center space-x-2">
                        <RadioGroupItem value="no" id="no-contact" />
                        <Label htmlFor="no-contact" className="text-sm">
                          No, I prefer to remain anonymous
                        </Label>
                      </div>
                      <div className="flex items-center space-x-2">
                        <RadioGroupItem value="yes" id="yes-contact" />
                        <Label htmlFor="yes-contact" className="text-sm">
                          Yes, you may contact me for follow-up questions
                        </Label>
                      </div>
                    </RadioGroup>
                  </FormControl>
                  <p className="text-xs text-gray-500">
                    If you choose "Yes", we may reach out for clarification or
                    additional details to improve our documentation.
                  </p>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Disclaimer */}
            <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
              <p className="text-xs text-gray-600">
                By submitting this report, you confirm the information is
                accurate to the best of your knowledge. Reports are reviewed
                before publication and may be edited for clarity or privacy
                protection. This platform is for documentation purposes and does
                not replace official reporting to authorities.
              </p>
            </div>

            {/* Form Actions */}
            <div className="flex space-x-3 pt-4">
              <Button
                type="button"
                variant="outline"
                className="flex-1"
                onClick={() => setIsReportModalOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                className="flex-1 bg-primary hover:bg-blue-700"
                disabled={submitIncidentMutation.isPending}
              >
                {submitIncidentMutation.isPending
                  ? "Submitting..."
                  : "Submit Report"}
              </Button>
            </div>
          </form>
        </Form>
      </Modal>

      {/* Social Share Modal */}
      <Modal
        isOpen={isShareModalOpen}
        onClose={() => setIsShareModalOpen(false)}
        title="Share Your Report"
        subtitle="Help raise awareness by sharing this incident on social media platforms."
      >
        {submittedIncident && (
          <SocialShare
            incidentId={submittedIncident.id}
            title={submittedIncident.title}
            description={submittedIncident.description}
            shareableUrl={submittedIncident.shareableUrl}
          />
        )}
      </Modal>



      {/* Sentiment Monitoring Slideshow */}
      <SentimentSlideshow />
    </div>
  );
}
