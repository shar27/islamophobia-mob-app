import React, { useState, useRef, useEffect } from "react";
import Autosuggest from "react-autosuggest";
import { Form, FormField, FormItem, FormMessage, FormControl, FormLabel } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { MapPin } from "lucide-react";
import { useForm } from "react-hook-form";
import { useParams } from "wouter";
import { useMutation } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { zodResolver } from "@hookform/resolvers/zod";
import { insertIncidentSchema, type InsertIncident } from "@shared/schema";
import { apiRequest, queryClient } from "@/lib/queryClient";

export default function PartnerSubmitPage() {
  const { partnerName } = useParams();
  const referrer = new URLSearchParams(window.location.search).get("ref") || "";
  const { toast } = useToast();
    const [isSubmitted, setIsSubmitted] = useState(false);
  
// if (!partnerName) {
//     return (
//       <div className="max-w-2xl mx-auto p-6">
//         <h1 className="text-2xl font-bold mb-4">Invalid Partner Link</h1>
//         <p className="text-gray-600">
//           This partner submission link appears to be invalid. Please contact support.
//         </p>
//       </div>
//     );
//   }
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
       incidentTime: "Unknown",
       contactEmail: "",
       allowContact: "no",
       mediaFiles: [],
     },
     mode: "onSubmit",
   });

  const [locationQuery, setLocationQuery] = useState("");
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [uploadedFiles, setUploadedFiles] = useState<any[]>([]);
  const [isGettingLocation, setIsGettingLocation] = useState(false);
  const [userLocation, setUserLocation] = useState<string | undefined>(undefined);
  const searchInput = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (searchInput.current) {
      searchInput.current.focus({ preventScroll: true });
    }
  }, []);

  const fetchSuggestions = async (value: string) => {
    if (!value || value.length < 3) return [];
    try {
      const res = await fetch(`/api/geocode?query=${encodeURIComponent("UK " + value)}`);
      if (!res.ok) throw new Error(`Geocode API failed with status ${res.status}`);
      const data = await res.json();
      return data.results?.map((r: any) => r.address) || [];
    } catch (err) {
      console.error("Azure Maps autocomplete failed:", err);
      return [];
    }
  };

  const getCurrentLocation = async () => {
    if (!navigator.geolocation) return;
    setIsGettingLocation(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        const res = await fetch(`/api/reverse-geocode?lat=${latitude}&lon=${longitude}`);
        const data = await res.json();
        setUserLocation(data.address || `${latitude}, ${longitude}`);
        form.setValue("location", data.address || `${latitude}, ${longitude}`);
        setIsGettingLocation(false);
      },
      () => setIsGettingLocation(false)
    );
  };

  const geocodeLocation = async (location: string) => {
  const res = await fetch(`/api/geocode?query=${encodeURIComponent(location)}`);
  if (!res.ok) throw new Error("Geocode failed");
  const data = await res.json();
  if (data.results && data.results.length > 0) {
    return {
      latitude: parseFloat(data.results[0].lat),
      longitude: parseFloat(data.results[0].lon),
    };
  }
  return { latitude: null, longitude: null };
};


  // const submitIncidentMutation = useMutation({
  //   mutationFn: async (payload: any) => {
  //     const res = await fetch("/api/incidents", {
  //       method: "POST",
  //       headers: { "Content-Type": "application/json" },
  //       body: JSON.stringify(payload),
  //     });
  //     if (!res.ok) throw new Error("Failed to submit");
  //     return res.json();
  //   },
  //   onSuccess: (data) => {
  //     toast({
  //       title: "Incident Submitted",
  //       description: "Your report has been received and will be reviewed shortly.",
  //     });
  //     form.reset();
  //   },
  //   onError: (err: any) => {
  //     toast({
  //       title: "Submission Failed",
  //       description: err.message || "Please try again later.",
  //       variant: "destructive",
  //     });
  //   },
  // });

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
            partnerId: partnerName,
      sourceUrl: referrer,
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


  return (
    
    <div className="max-w-2xl mx-auto p-6">
      <h1 className="text-2xl font-bold mb-2">Report an Incident</h1>
      <p className="text-sm text-gray-600 mb-4">
        Reports submitted here are linked to <strong>{partnerName}</strong>.
      </p>

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">

          {/* Content Guidelines */}
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
            <h3 className="text-sm font-medium text-blue-900 mb-2">Content Guidelines</h3>
            <ul className="text-xs text-blue-800 space-y-1">
              <li>• Provide factual, objective descriptions</li>
              <li>• Protect privacy - avoid full names or identifying details</li>
              <li>• Focus on the incident, not personal opinions</li>
              <li>• Reports are reviewed before publication</li>
            </ul>
          </div>

          {/* Title */}
          <FormField
            control={form.control}
            name="title"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Incident Title</FormLabel>
                <FormControl>
                  <Input placeholder="Brief summary of the incident" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          {/* Location */}
          <FormItem>
            <FormLabel>Location</FormLabel>
            <div className="flex space-x-2 relative">
              <FormControl className="flex-1">
                <Autosuggest
                  suggestions={suggestions}
                  onSuggestionsFetchRequested={async ({ value }) => {
                    setSuggestions(await fetchSuggestions(value));
                  }}
                  onSuggestionsClearRequested={() => setSuggestions([])}
                  getSuggestionValue={(suggestion) => suggestion}
                  renderSuggestion={(suggestion) => <span>{suggestion}</span>}
                  inputProps={{
                    placeholder: "City, area, or specific location",
                    value: locationQuery,
                    onChange: (_, { newValue }) => {
                      setLocationQuery(newValue);
                      form.setValue("location", newValue);
                    },
                    onBlur: () => form.setValue("location", locationQuery),
                    ref: searchInput,
                  }}
                  onSuggestionSelected={(_, { suggestion }) => {
                    form.setValue("location", suggestion);
                    setLocationQuery(suggestion);
                  }}
                  theme={{
                    container: "relative w-full",
                    input:
                      "w-full border border-gray-300 rounded-md p-2 focus:outline-none focus:ring-2 focus:ring-blue-500",
                    suggestionsContainer:
                      "absolute z-50 bg-white border rounded shadow max-h-64 overflow-auto mt-1",
                    suggestion: "px-3 py-2 hover:bg-gray-100 cursor-pointer",
                    suggestionHighlighted: "bg-gray-200",
                  }}
                />
              </FormControl>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={getCurrentLocation}
                disabled={isGettingLocation}
                className="flex-shrink-0"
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
                : "Click to auto-detect your current location (you can edit it after)."}
            </p>
            <FormMessage />
          </FormItem>

          {/* Date + Time */}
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
                      <SelectTrigger className="cursor-pointer">
                        <SelectValue placeholder="Select time" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="Morning">Morning</SelectItem>
                      <SelectItem value="Afternoon">Afternoon</SelectItem>
                      <SelectItem value="Evening">Evening</SelectItem>
                      <SelectItem value="Notsure">Unknown</SelectItem>
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>

          {/* Description */}
          <FormField
            control={form.control}
            name="description"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Description</FormLabel>
                <FormControl>
                  <Textarea rows={4} placeholder="Provide a factual description..." {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          {/* Incident Type */}
          <FormField
            control={form.control}
            name="incidentType"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Incident Type</FormLabel>
                <Select onValueChange={field.onChange} value={field.value}>
                  <FormControl>
                    <SelectTrigger className="cursor-pointer">
                      <SelectValue placeholder="Select incident type" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    <SelectItem value="verbal">Verbal Harassment</SelectItem>
                    <SelectItem value="physical">Physical Assault</SelectItem>
                    <SelectItem value="online">Online Harassment</SelectItem>
                    <SelectItem value="workplace">Workplace Discrimination</SelectItem>
                    <SelectItem value="education">Educational Institution</SelectItem>
                    <SelectItem value="public">Public Service Discrimination</SelectItem>
                    <SelectItem value="property">Property Damage</SelectItem>
                    <SelectItem value="other">Other</SelectItem>
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />

          {/* Contact Email */}
          <FormField
            control={form.control}
            name="contactEmail"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Contact Email (Optional)</FormLabel>
                <FormControl>
                  <Input type="email" placeholder="your.email@example.com" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          {/* Contact Preference */}
          <FormField
            control={form.control}
            name="allowContact"
            render={({ field }) => (
              <FormItem className="space-y-3">
                <FormLabel>Contact Preference</FormLabel>
                <FormControl>
                  <RadioGroup onValueChange={field.onChange} value={field.value} className="flex flex-col space-y-2">
                    <div className="flex items-center space-x-2">
                      <RadioGroupItem value="no" id="no-contact" />
                      <Label htmlFor="no-contact" className="text-sm">No, I prefer to remain anonymous</Label>
                    </div>
                    <div className="flex items-center space-x-2">
                      <RadioGroupItem value="yes" id="yes-contact" />
                      <Label htmlFor="yes-contact" className="text-sm">Yes, you may contact me for follow-up</Label>
                    </div>
                  </RadioGroup>
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          {/* Disclaimer */}
          <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
            <p className="text-xs text-gray-600">
              By submitting this report, you confirm the information is accurate to the best of your knowledge.
              Reports are reviewed before publication and may be edited for clarity or privacy protection.
            </p>
          </div>

          {/* Form Actions */}
          <div className="flex space-x-3 pt-4">
            <Button type="reset" variant="outline" className="flex-1">Clear</Button>
            <Button
              type="submit"
              className="flex-1 bg-primary hover:bg-blue-700"
              disabled={submitIncidentMutation.isPending}
            >
              {submitIncidentMutation.isPending ? "Submitting..." : "Submit Report"}
            </Button>
          </div>
        </form>
      </Form>
    </div>
  );
}
