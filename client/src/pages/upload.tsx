import { useState, useEffect } from "react";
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
import { log } from "console";

export default function Upload() {
  const { toast } = useToast();
  const [uploadedFiles, setUploadedFiles] = useState<string[]>([]);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [youtubeUrl, setYoutubeUrl] = useState("");
  const [locationSuggestions, setLocationSuggestions] = useState<string[]>([]);
  const [locationQuery, setLocationQuery] = useState("");

  // Debounced location suggestions via backend proxy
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
        console.log(data);


        setLocationSuggestions(
          data.results?.map((r: any) => r.address) || []
        );
      } catch (err) {
        console.error("Azure Maps autocomplete failed:", err);
        setLocationSuggestions([]);
      }
    }, 300);

    return () => clearTimeout(timeout);
  }, [locationQuery]);

  const form = useForm<InsertIncident>({
    resolver: zodResolver(insertIncidentSchema),
    mode: "onSubmit",
    defaultValues: {
      title: "",
      description: "",
      location: "",
      incidentTime: 'Unknown',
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

  // Extract YouTube video ID from URL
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

      if (parsedUrl.hostname === "youtu.be") {
        return parsedUrl.pathname.slice(1) || false;
      }

      if (parsedUrl.searchParams.has("v")) {
        return parsedUrl.searchParams.get("v") || false;
      }

      const pathMatch = parsedUrl.pathname.match(/\/(embed|shorts|v|live|clip)\/([^\/?#]+)/);
      if (pathMatch) {
        return pathMatch[2] || false;
      }

      return false;
    } catch (error) {
      return false;
    }
  };

  // Populate form fields from YouTube video data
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

      const videoData = await YouTubeAPI.getVideoMetadata(videoId);

      form.setValue("title", videoData.title);
      form.setValue("description", videoData.title);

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

  // Backend-proxied geocoding function
  const geocodeLocation = async (location: string) => {
    try {
      const response = await fetch(`/api/geocode?query=${encodeURIComponent(location)}`);
      if (!response.ok) throw new Error(`Geocode API request failed with status ${response.status}`);

      const data = await response.json();

      if (data.results && data.results.length > 0) {
        const result = data.results[0];
        return {
          latitude: result.lat,
          longitude: result.lon,
        };
      }

      console.warn("No geocode results found for:", location);
      return {
        latitude: 51.5074,
        longitude: -0.1278,
      };
    } catch (error) {
      console.error("Geocode error:", error);
      return {
        latitude: 51.5074,
        longitude: -0.1278,
      };
    }
  };
  console.log("[DEBUG] Validation errors:", form.formState.errors);

  // Submit incident mutation
  const submitIncidentMutation = useMutation({
    mutationFn: async (data: InsertIncident) => {
      console.log("[DEBUG] Validation errors:", form.formState.errors);


      const coordinates = await geocodeLocation(data.location);
      const formData = {
        ...data,
        incidentTime: "Unknown",
        mediaFiles: uploadedFiles,
        latitude: coordinates.latitude,
        longitude: coordinates.longitude,
      };
      const response = await apiRequest("POST", "/api/incidents", formData);
      console.log(response);
      return response;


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
      console.error("[DEBUG] Submission error:", error);
      toast({
        title: "Submission Failed",
        description:
          error?.response?.data?.message ||
          error?.message ||
          "Unknown error occurred. Check console logs.",
        variant: "destructive",
        duration: 5000,
      });
    },

  });

  const onSubmit = (data: InsertIncident) => {
    submitIncidentMutation.mutate(data);
    console.log("[DEBUG] Form data before submit:", data);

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
                            <SelectItem value="Unknown" data-testid="option-notsure">
                              Unknown
                            </SelectItem>
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
                <FormField
                  control={form.control}
                  name="location"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Location</FormLabel>
                      <FormControl>
                        <div className="relative">
                          <Input
                            placeholder="City, area, or specific location"
                            value={locationQuery}
                            onChange={(e) => {
                              setLocationQuery(e.target.value);
                              field.onChange(e.target.value);
                            }}
                          />
                          {locationSuggestions.length > 0 && (
                            <ul className="absolute left-0 right-0 bg-white border rounded shadow z-50">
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
                      <FormMessage />
                    </FormItem>
                  )}
                />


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
                            <SelectItem value="online">
                              Online Abuse
                            </SelectItem>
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
                {/* <div className="border-t pt-6">
                  <h3 className="text-lg font-semibold text-gray-900 mb-4">
                    Video and Photo Evidence
                  </h3>
                  <MediaUpload
                    onFilesChange={setUploadedFiles}
                    uploadedFiles={uploadedFiles}
                  />
                </div> */}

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
                  {
                    submitIncidentMutation.isPending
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
