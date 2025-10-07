// src/components/RecordingForm.tsx
import React from "react";
import { z } from "zod";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Form,
  FormField,
  FormItem,
  FormMessage,
  FormControl,
  FormLabel,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import Autosuggest from "react-autosuggest";
import { MapPin } from "lucide-react";

// ✅ Define schema for validation
const RecordingFormSchema = z.object({
  blobName: z.string().min(1, "Missing blob name — recording not found"),
  title: z.string().min(3, "Title must be at least 3 characters"),
  location: z.string().min(3, "Please specify a location"),
  incidentDate: z.string().min(1, "Please select a date"),
  incidentTime: z.enum(["Morning", "Afternoon", "Evening", "Unknown"]),
  incidentType: z.string().min(1, "Select a type"),
});

// ✅ Infer TS type from Zod schema
export type RecordingFormValues = z.infer<typeof RecordingFormSchema>;

interface RecordingFormProps {
  blobName: string;
  onSubmit: (values: RecordingFormValues) => void;
  getCurrentLocation?: () => void;
  isGettingLocation?: boolean;
  userLocation?: string;
  showCancel?: boolean;
  onCancel?: () => void;
}

export function RecordingForm({
  blobName,
  onSubmit,
  getCurrentLocation,
  isGettingLocation,
  userLocation,
  showCancel = false,
  onCancel,
}: RecordingFormProps) {
  const form = useForm<RecordingFormValues>({
    resolver: zodResolver(RecordingFormSchema),
    defaultValues: {
      blobName,
      title: "",
      location: "",
      incidentDate: "",
      incidentTime: "Unknown",
      incidentType: "",
    },
  });

  const [locationQuery, setLocationQuery] = React.useState("");
  const [suggestions, setSuggestions] = React.useState<string[]>([]);
  const searchInput = React.useRef<HTMLInputElement | null>(null);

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

  return (
    <Form {...form}>
      <form
        onSubmit={form.handleSubmit(onSubmit)}
        className="space-y-6"
      >
        {/* ✅ Hidden field for blob name */}
        <input type="hidden" {...form.register("blobName")} value={blobName} />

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
            {getCurrentLocation && (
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
            )}
          </div>
          <p className="text-xs text-gray-500">
            {userLocation
              ? `Auto-detected: ${userLocation.substring(0, 50)}${userLocation.length > 50 ? "..." : ""}`
              : "Click the location button to auto-fill your current location (you can edit after)"}
          </p>
          <FormMessage />
        </FormItem>

        {/* Date */}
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

        {/* Time */}
        <FormField
          control={form.control}
          name="incidentTime"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Time of Incident</FormLabel>
              <Select onValueChange={field.onChange} value={field.value}>
                <FormControl>
                  <SelectTrigger className="cursor-pointer">
                    <SelectValue placeholder="Select time of incident" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent className="z-[10000]">
                  <SelectItem value="Morning">Morning</SelectItem>
                  <SelectItem value="Afternoon">Afternoon</SelectItem>
                  <SelectItem value="Evening">Evening</SelectItem>
                  <SelectItem value="Unknown">Unknown</SelectItem>
                </SelectContent>
              </Select>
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
                  <SelectTrigger>
                    <SelectValue placeholder="Select incident type" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent className="z-[10000]">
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

        {/* Actions */}
        <div className="flex space-x-3 pt-4">
          {showCancel && (
            <Button type="button" variant="outline" onClick={onCancel} className="flex-1">
              Cancel
            </Button>
          )}
          <Button type="submit" className="flex-1 bg-primary hover:bg-blue-700">
            Submit Incident
          </Button>
        </div>
      </form>
    </Form>
  );
}
