import { useState, useEffect, useMemo, useRef } from "react";
import { YouTubeAPI } from "@shared/youtube-config";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { MediaUpload } from "@/components/MediaUpload";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { insertIncidentSchema, type InsertIncident } from "@shared/schema";
import {
  Camera,
  Upload as UploadIcon,
  CheckCircle,
  AlertTriangle,
  Youtube,
  Sparkles,
} from "lucide-react";

/* ---------------- Location Autocomplete ---------------- */

type Suggestion = {
  display_name: string;
  lat: string;
  lon: string;
};

function useDebounced<T>(value: T, delay = 300) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setV(value), delay);
    return () => clearTimeout(id);
  }, [value, delay]);
  return v;
}

function LocationAutocomplete({
  value,
  onChange,
  onPick,
  placeholder = "City, area, or specific location",
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  onPick: (picked: { label: string; lat: number; lon: number }) => void;
  placeholder?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const debounced = useDebounced(value, 350);
  const wrapRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onDocMouseDown = (e: MouseEvent) => {
      if (!wrapRef.current) return;
      if (!wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDocMouseDown);
    return () => document.removeEventListener("mousedown", onDocMouseDown);
  }, []);

  useEffect(() => {
    const q = debounced.trim();
    if (!q || q.length < 2) {
      setSuggestions([]);
      setOpen(false);
      return;
    }
    setLoading(true);
    fetch(
      `https://nominatim.openstreetmap.org/search?format=json&limit=5&countrycodes=gb&q=${encodeURIComponent(
        q
      )}`,
      {
        headers: {
          Accept: "application/json",
          "User-Agent": "islamophobia-tracker/1.0",
          Referer: typeof window !== "undefined" ? window.location.origin : "",
        },
      }
    )
      .then((r) => r.json())
      .then((data: Suggestion[]) => {
        setSuggestions(data || []);
        setOpen((data || []).length > 0);
        if (data?.length) inputRef.current?.focus();
      })
      .catch(() => {
        setSuggestions([]);
        setOpen(false);
      })
      .finally(() => setLoading(false));
  }, [debounced]);

  const items = useMemo(() => suggestions.slice(0, 5), [suggestions]);

  return (
    <div className="relative" ref={wrapRef}>
      <Input
        ref={inputRef}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={className}
        onFocus={() => {
          if (items.length) setOpen(true);
        }}
        autoComplete="off"
        spellCheck={false}
      />
      {open && (
        <div
          className="absolute z-50 mt-1 w-full rounded-md border bg-white shadow-sm"
          tabIndex={-1}
          onMouseDown={(e) => e.preventDefault()} // prevent blur
        >
          <div className="max-h-64 overflow-auto">
            {loading && (
              <div className="px-3 py-2 text-sm text-gray-500">Searching…</div>
            )}
            {!loading && items.length === 0 && (
              <div className="px-3 py-2 text-sm text-gray-500">No results</div>
            )}
            {items.map((s, i) => (
              <button
                key={`${s.lat}-${s.lon}-${i}`}
                type="button"
                className="w-full text-left px-3 py-2 text-sm hover:bg-gray-50"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  const lat = parseFloat(s.lat);
                  const lon = parseFloat(s.lon);
                  onPick({ label: s.display_name, lat, lon });
                  setOpen(false);
                  requestAnimationFrame(() => inputRef.current?.focus());
                }}
              >
                {s.display_name}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------------- Upload Page ---------------- */

export default function Upload() {
  const { toast } = useToast();
  const [uploadedFiles, setUploadedFiles] = useState<string[]>([]);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [youtubeUrl, setYoutubeUrl] = useState("");
  const [coords, setCoords] = useState<{ lat: number; lon: number }>({
    lat: 51.5074,
    lon: -0.1278,
  });

  const form = useForm<InsertIncident>({
    resolver: zodResolver(insertIncidentSchema),
    defaultValues: {
      title: "",
      description: "",
      location: "",
      incidentType: "verbal",
      severity: "medium",
      incidentDate: new Date().toISOString().split("T")[0],
      contactEmail: "",
      allowContact: "no",
      latitude: 51.5074,
      longitude: -0.1278,
      mediaFiles: [],
    },
  });

  /* ---------- YouTube helpers ---------- */

  const extractYoutubeId = (url: string) => {
    try {
      const u = new URL(url);
      const host = u.hostname;
      if (!["youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be"].includes(host))
        return false;
      if (host === "youtu.be") return u.pathname.slice(1) || false;
      const v = u.searchParams.get("v");
      if (v) return v;
      const m = u.pathname.match(/\/(embed|shorts|v|live|clip)\/([^\/?#]+)/);
      return m ? m[2] : false;
    } catch {
      return false;
    }
  };

  const populateFromYoutube = async () => {
    if (!youtubeUrl) return;
    const videoId = extractYoutubeId(youtubeUrl);
    if (!videoId) {
      toast({
        title: "Invalid YouTube URL",
        description: "Please enter a valid YouTube URL",
        variant: "destructive",
        duration: 3000,
      });
      return;
    }
    try {
      toast({
        title: "Fetching video information…",
        description: "Please wait while we retrieve video details.",
        duration: 2000,
      });
      const videoData = await YouTubeAPI.getVideoMetadata(videoId);
      form.setValue("title", videoData.title);
      form.setValue("description", videoData.title);
      setUploadedFiles((prev) => [...prev, youtubeUrl]);
      toast({
        title: "Video Details Fetched",
        description: "Fields have been filled from the video.",
        duration: 3000,
      });
    } catch (e) {
      console.error(e);
      toast({
        title: "Failed to fetch video info",
        description: "Please enter the details manually.",
        variant: "destructive",
        duration: 3000,
      });
    }
  };

  /* ---------- Submit mutation ---------- */

  const submitIncidentMutation = useMutation({
    mutationFn: async (data: InsertIncident) => {
      const payload = {
        ...data,
        mediaFiles: uploadedFiles,
        latitude: coords.lat,
        longitude: coords.lon,
      };
      // apiRequest already returns parsed JSON
      return await apiRequest("POST", "/api/incidents", payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/incidents"] });
      setIsSubmitted(true);
      toast({
        title: "✓ Report Submitted Successfully",
        description:
          "Your video evidence has been submitted for review and will be published once approved.",
        duration: 6000,
      });
    },
    onError: (error: any) => {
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

  const onSubmit = (data: InsertIncident) => {
    submitIncidentMutation.mutate(data);
  };

  if (isSubmitted) {
    return (
      <div className="bg-gray-50 flex items-center justify-center p-6">
        <Card className="max-w-md w-full text-center">
          <CardContent className="pt-6">
            <CheckCircle className="w-16 h-16 text-green-600 mx-auto mb-4" />
            <h2 className="text-2xl font-bold text-gray-900 mb-2">
              Report Submitted
            </h2>
            <p className="text-gray-600 mb-6">
              Thank you for your submission. Your video evidence will be
              reviewed and published once approved.
            </p>
            <div className="space-y-3">
              <Button
                onClick={() => {
                  setIsSubmitted(false);
                  form.reset();
                  setUploadedFiles([]);
                  setYoutubeUrl("");
                }}
                className="w-full"
              >
                Submit Another Report
              </Button>
              <Button
                variant="outline"
                onClick={() => (window.location.href = "/gallery")}
                className="w-full"
              >
                View Media Gallery
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="bg-gray-50 py-8">
      <div className="max-w-4xl mx-auto px-6">
        {/* Header */}
        <div className="text-center mb-8">
          <div className="flex items-center justify-center mb-4">
            <div className="bg-red-600 text-white p-3 rounded-full mr-3">
              <Camera className="w-8 h-8" />
            </div>
            <h1 className="text-3xl font-bold text-gray-900">
              Upload Video Evidence
            </h1>
          </div>
          <p className="text-gray-600 text-lg">
            Document incidents with video recordings, photos, or YouTube links
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <UploadIcon className="w-5 h-5" />
              Incident Report with Media Evidence
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
                {/* Auto-populate */}
                <div className="bg-blue-50 border border-blue-200 rounded-lg p-5">
                  <h3 className="text-lg font-semibold text-gray-900 mb-3 flex items-center">
                    <Youtube className="w-5 h-5 text-red-600 mr-2" />
                    Auto-Populate from YouTube or TikTok
                  </h3>
                  <p className="text-sm text-gray-600 mb-4">
                    Paste a YouTube or TikTok URL to automatically fill in incident details
                  </p>
                  <div className="flex gap-2">
                    <Input
                      placeholder="Paste YouTube or TikTok URL here"
                      value={youtubeUrl}
                      onChange={(e) => setYoutubeUrl(e.target.value)}
                      className="flex-1"
                    />
                    <Button
                      type="button"
                      onClick={populateFromYoutube}
                      disabled={!youtubeUrl}
                      className="flex items-center gap-2"
                    >
                      <Sparkles className="w-4 h-4" />
                      Auto-Fill
                    </Button>
                  </div>
                </div>

                {/* Basic Information */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <FormField
                    control={form.control}
                    name="title"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Incident Title</FormLabel>
                        <FormControl>
                          <Input placeholder="Brief description of what happened" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="location"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Location</FormLabel>
                        <FormControl>
                          <LocationAutocomplete
                            value={field.value}
                            onChange={(v) => {
                              field.onChange(v);
                            }}
                            onPick={({ label, lat, lon }) => {
                              form.setValue("location", label, { shouldValidate: true });
                              setCoords({ lat, lon });
                            }}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <FormField
                  control={form.control}
                  name="description"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Detailed Description</FormLabel>
                      <FormControl>
                        <Textarea
                          placeholder="Provide detailed information about the incident, including time, people involved, and what happened"
                          className="min-h-[120px]"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                {/* Incident Details */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <FormField
                    control={form.control}
                    name="incidentType"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Type of Incident</FormLabel>
                        <Select onValueChange={field.onChange} defaultValue={field.value}>
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder="Select type" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="verbal">Verbal Harassment</SelectItem>
                            <SelectItem value="physical">Physical Assault</SelectItem>
                            <SelectItem value="online">Online Abuse</SelectItem>
                            <SelectItem value="workplace">Workplace Discrimination</SelectItem>
                            <SelectItem value="education">Educational Institution</SelectItem>
                            <SelectItem value="public">Public Space</SelectItem>
                            <SelectItem value="property">Property/Vandalism</SelectItem>
                            <SelectItem value="other">Other</SelectItem>
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="severity"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Severity Level</FormLabel>
                        <Select onValueChange={field.onChange} defaultValue={field.value}>
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder="Select severity" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="low">Low</SelectItem>
                            <SelectItem value="medium">Medium</SelectItem>
                            <SelectItem value="high">High</SelectItem>
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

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
                </div>

                {/* Media Upload Section */}
                <div className="border-t pt-6">
                  <h3 className="text-lg font-semibold text-gray-900 mb-4">
                    Video and Photo Evidence
                  </h3>
                  <MediaUpload onFilesChange={setUploadedFiles} uploadedFiles={uploadedFiles} />
                </div>

                {/* Contact Information */}
                <div className="border-t pt-6">
                  <h3 className="text-lg font-semibold text-gray-900 mb-4">
                    Contact Information (Optional)
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <FormField
                      control={form.control}
                      name="contactEmail"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Email Address</FormLabel>
                          <FormControl>
                            <Input type="email" placeholder="your@email.com" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="allowContact"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Allow Follow-up Contact</FormLabel>
                          <Select onValueChange={field.onChange} defaultValue={field.value}>
                            <FormControl>
                              <SelectTrigger>
                                <SelectValue />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              <SelectItem value="no">No, keep anonymous</SelectItem>
                              <SelectItem value="yes">Yes, you may contact me</SelectItem>
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                   } from "lucide-react";

export default function Upload() {
  const { toast } = useToast();
  const [uploadedFiles, setUploadedFiles] = useState<string[]>([]);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [youtubeUrl, setYoutubeUrl] = useState("");

  const form = useForm<InsertIncident>({
    resolver: zodResolver(insertIncidentSchema),
    defaultValues: {
      title: "",
      description: "",
      location: "",
      incidentType: "harassment",
      severity: "medium",
      incidentDate: new Date().toISOString().split("T")[0],
      contactEmail: "",
      allowContact: "no",
      latitude: 51.5074, // Default to London
      longitude: -0.1278,
      mediaFiles: [],
    },
  });

  // Add this function before your populateFromYoutube function
  const extractYoutubeId = (url: string) => {
    try {
      const parsedUrl = new URL(url);
      const youtubeDomains = [
        "youtube.com",
        "www.youtube.com",
        "youtu.be",
        "m.youtube.com",
      ];

      if (!youtubeDomains.includes(parsedUrl.hostname)) {
        return false;
      }

      // youtu.be short URLs
      if (parsedUrl.hostname === "youtu.be") {
        return parsedUrl.pathname.slice(1) || false;
      }

      // Regular watch parameter
      if (parsedUrl.searchParams.has("v")) {
        return parsedUrl.searchParams.get("v") || false;
      }

      // Extract from path for embed/shorts/live URLs
      const pathMatch = parsedUrl.pathname.match(
        /\/(embed|shorts|v|live|clip)\/([^\/?#]+)/,
      );
      if (pathMatch) {
        return pathMatch[2] || false;
      }

      return false;
    } catch (error) {
      return false;
    }
  };

  // Then your existing populateFromYoutube function
  const populateFromYoutube = async () => {
    if (!youtubeUrl) return;

    const videoId = extractYoutubeId(youtubeUrl);
    if (!videoId) {
      toast({
        title: "Invalid YouTube URL",
        description: "Please enter a valid YouTube URL",
        variant: "destructive",
        duration: 3000,
      });
      return;
    }

    try {
      toast({
        title: "Fetching video information...",
        description: "Please wait while we retrieve video details",
        duration: 2000,
      });

      // Use your shared YouTube API utility
      const videoData = await YouTubeAPI.getVideoMetadata(videoId);

      // Auto-populate with real data
      form.setValue("title", videoData.title);
      form.setValue("description", videoData.title);
      // Leave location and date blank for user to fill

      // Add the YouTube URL to uploaded files
      setUploadedFiles((prev) => [...prev, youtubeUrl]);

      toast({
        title: "Video Details Fetched!",
        description: "We've retrieved the actual video information",
        duration: 3000,
      });
    } catch (error) {
      console.error("Error fetching YouTube data:", error);
      toast({
        title: "Failed to fetch video info",
        description: "Please manually enter the incident details",
        variant: "destructive",
        duration: 3000,
      });
    }
  };
  // Geocoding function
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

      return { latitude: 51.5074, longitude: -0.1278 }; // Default to London
    } catch (error) {
      return { latitude: 51.5074, longitude: -0.1278 };
    }
  };

  // Submit incident mutation
  const submitIncidentMutation = useMutation({
    mutationFn: async (data: InsertIncident) => {
      const coordinates = await geocodeLocation(data.location);
      const formData = {
        ...data,
        mediaFiles: uploadedFiles,
        latitude: coordinates.latitude,
        longitude: coordinates.longitude,
      };
      const response = await apiRequest("POST", "/api/incidents", formData);
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/incidents"] });
      setIsSubmitted(true);

      toast({
        title: "✓ Report Submitted Successfully",
        description:
          "Your video evidence has been submitted for review and will be published once approved.",
        duration: 6000,
      });
    },
    onError: (error: any) => {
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

  const onSubmit = (data: InsertIncident) => {
    submitIncidentMutation.mutate(data);
  };

  if (isSubmitted) {
    return (
      <div className="bg-gray-50 flex items-center justify-center p-6">
        <Card className="max-w-md w-full text-center">
          <CardContent className="pt-6">
            <CheckCircle className="w-16 h-16 text-green-600 mx-auto mb-4" />
            <h2 className="text-2xl font-bold text-gray-900 mb-2">
              Report Submitted
            </h2>
            <p className="text-gray-600 mb-6">
              Thank you for your submission. Your video evidence will be
              reviewed and published once approved.
            </p>
            <div className="space-y-3">
              <Button
                onClick={() => {
                  setIsSubmitted(false);
                  form.reset();
                  setUploadedFiles([]);
                  setYoutubeUrl("");
                }}
                className="w-full"
              >
                Submit Another Report
              </Button>
              <Button
                variant="outline"
                onClick={() => (window.location.href = "/gallery")}
                className="w-full"
              >
                View Media Gallery
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="bg-gray-50 py-8">
      <div className="max-w-4xl mx-auto px-6">
        {/* Header */}
        <div className="text-center mb-8">
          <div className="flex items-center justify-center mb-4">
            <div className="bg-red-600 text-white p-3 rounded-full mr-3">
              <Camera className="w-8 h-8" />
            </div>
            <h1 className="text-3xl font-bold text-gray-900">
              Upload Video Evidence
            </h1>
          </div>
          <p className="text-gray-600 text-lg">
            Document incidents with video recordings, photos, or YouTube links
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <UploadIcon className="w-5 h-5" />
              Incident Report with Media Evidence
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Form {...form}>
              <form
                onSubmit={form.handleSubmit(onSubmit)}
                className="space-y-6"
              >
                {/* YouTube/TikTok Auto-Populate Section */}
                <div className="bg-blue-50 border border-blue-200 rounded-lg p-5">
                  <h3 className="text-lg font-semibold text-gray-900 mb-3 flex items-center">
                    <Youtube className="w-5 h-5 text-red-600 mr-2" />
                    Auto-Populate from YouTube or TikTok
                  </h3>
                  <p className="text-sm text-gray-600 mb-4">
                    Paste a YouTube or TikTok URL to automatically fill in
                    incident details
                  </p>

                  <div className="flex gap-2">
                    <Input
                      placeholder="Paste YouTube or TikTok URL here"
                      value={youtubeUrl}
                      onChange={(e) => setYoutubeUrl(e.target.value)}
                      className="flex-1"
                    />
                    <Button
                      type="button"
                      onClick={populateFromYoutube}
                      disabled={!youtubeUrl}
                      className="flex items-center gap-2"
                    >
                      <Sparkles className="w-4 h-4" />
                      Auto-Fill
                    </Button>
                  </div>
                </div>

                {/* Basic Information */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <FormField
                    control={form.control}
                    name="title"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Incident Title</FormLabel>
                        <FormControl>
                          <Input
                            placeholder="Brief description of what happened"
                            {...field}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="location"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Location</FormLabel>
                        <FormControl>
                          <Input
                            placeholder="City, area, or specific location"
                            {...field}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <FormField
                  control={form.control}
                  name="description"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Detailed Description</FormLabel>
                      <FormControl>
                        <Textarea
                          placeholder="Provide detailed information about the incident, including time, people involved, and what happened"
                          className="min-h-[120px]"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                {/* Incident Details */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <FormField
                    control={form.control}
                    name="incidentType"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Type of Incident</FormLabel>
                        <Select
                          onValueChange={field.onChange}
                          defaultValue={field.value}
                        >
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder="Select type" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="verbal">
                              Verbal Harassment
                            </SelectItem>
                            <SelectItem value="physical">
                              Physical Assault
                            </SelectItem>
                            <SelectItem value="online">Online Abuse</SelectItem>
                            <SelectItem value="workplace">
                              Workplace Discrimination
                            </SelectItem>
                            <SelectItem value="education">
                              Educational Institution
                            </SelectItem>
                            <SelectItem value="public">
                              Public Space
                            </SelectItem>
                            <SelectItem value="property">
                              Property/Vandalism
                            </SelectItem>
                            <SelectItem value="other">Other</SelectItem>
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="severity"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Severity Level</FormLabel>
                        <Select
                          onValueChange={field.onChange}
                          defaultValue={field.value}
                        >
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder="Select severity" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="low">Low</SelectItem>
                            <SelectItem value="medium">Medium</SelectItem>
                            <SelectItem value="high">High</SelectItem>
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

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
                </div>

                {/* Media Upload Section */}
                <div className="border-t pt-6">
                  <h3 className="text-lg font-semibold text-gray-900 mb-4">
                    Video and Photo Evidence
                  </h3>
                  <MediaUpload
                    onFilesChange={setUploadedFiles}
                    uploadedFiles={uploadedFiles}
                  />
                </div>

                {/* Contact Information */}
                <div className="border-t pt-6">
                  <h3 className="text-lg font-semibold text-gray-900 mb-4">
                    Contact Information (Optional)
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <FormField
                      control={form.control}
                      name="contactEmail"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Email Address</FormLabel>
                          <FormControl>
                            <Input
                              type="email"
                              placeholder="your@email.com"
                              {...field}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={form.control}
                      name="allowContact"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Allow Follow-up Contact</FormLabel>
                          <Select
                            onValueChange={field.onChange}
                            defaultValue={field.value}
                          >
                            <FormControl>
                              <SelectTrigger>
                                <SelectValue />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              <SelectItem value="no">
                                No, keep anonymous
                              </SelectItem>
                              <SelectItem value="yes">
                                Yes, you may contact me
                              </SelectItem>
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                </div>

                <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
                  <div className="flex items-start">
                    <AlertTriangle className="w-5 h-5 text-amber-600 mt-0.5 mr-3" />
                    <div className="text-sm text-amber-800">
                      <p className="font-medium mb-1">Review Notice</p>
                      <p>
                        All submissions are reviewed before publication to
                        ensure accuracy and appropriateness. Video evidence may
                        take longer to process.
                      </p>
                    </div>
                  </div>
                </div>

                <Button
                  type="submit"
                  className="w-full bg-red-600 hover:bg-red-700"
                  disabled={submitIncidentMutation.isPending}
                >
                  {submitIncidentMutation.isPending
                    ? "Submitting..."
                    : "Submit Report with Evidence"}
                </Button>
              </form>
            </Form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
