import React, { useState, useRef, useEffect } from "react";
import Autosuggest from "react-autosuggest";
import { Modal } from "@/components/ui/modal";
import { Form, FormField, FormItem, FormMessage, FormControl, FormLabel } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { MapPin } from "lucide-react";
import { SimpleMediaUploader } from "./SimpleMediaUploader";
import { ObjectUploader } from "./ObjectUploader";


interface ReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  form: any;
  onSubmit: (data: any) => void;
  getCurrentLocation: () => void;
  isGettingLocation: boolean;
  uploadedFiles: any[];
  setUploadedFiles: (files: any[]) => void;
  userLocation?: string;
  submitIncidentMutation: any;
  setIsReportModalOpen: (val: boolean) => void;
  uploadedBlobNames: string[];
  setUploadedBlobNames: (names: string[]) => void;
}

export const ReportModal = React.memo(function ReportModal({
  isOpen,
  onClose,
  form,
  onSubmit,
  getCurrentLocation,
  isGettingLocation,
  uploadedFiles,
  setUploadedFiles,
  userLocation,
  submitIncidentMutation,
  setIsReportModalOpen,
  uploadedBlobNames,
  setUploadedBlobNames,
}: ReportModalProps) {
  const [locationQuery, setLocationQuery] = React.useState("");
  const [suggestions, setSuggestions] = React.useState<string[]>([]);
  const searchInput = React.useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isOpen && searchInput.current) {
      searchInput.current.focus({ preventScroll: true });
    }
  }, [isOpen]);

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
    <Modal
      isOpen={isOpen}
      onClose={onClose}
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
              <li>• Protect privacy - avoid full names or identifying details</li>
              <li>• Focus on the incident, not personal opinions</li>
              <li>• Reports are reviewed before publication</li>
            </ul>
          </div>


          {/* Title — ✅ Enabled */}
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

          {/* Location — ✅ Enabled */}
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
                    onChange: (_, { newValue }) => setLocationQuery(newValue),
                    onBlur: () => form.setValue("location", locationQuery),
                    ref: searchInput,
                  }}
                  onSuggestionSelected={(_, { suggestion }) => {
                    form.setValue("location", suggestion);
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
                : "Click the location button to auto-fill your current location (you can edit after)"}
            </p>
            <FormMessage />
          </FormItem>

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
                      <SelectTrigger className="cursor-pointer">
                        <SelectValue placeholder="Select time of incident" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent className="z-[10000]">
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
          {/* Description — ✅ Enabled now */}
          <FormField
            control={form.control}
            name="description"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Description</FormLabel>
                <FormControl>
                  <Textarea
                    rows={4}
                    placeholder="Provide a factual description..."
                    className="resize-none"
                    {...field}
                  />
                </FormControl>
                <p className="text-xs text-gray-500">
                  Focus on what happened, when, and where. Avoid identifying specific individuals.
                </p>
                <FormMessage />
              </FormItem>
            )}
          />


          {/* Severity Assessment */}
          {/* Incident Type — ✅ Enabled now */}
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
          {/* Media Upload Section */}
          <div className="space-y-3 mt-4">
            <label className="block text-sm font-medium text-gray-700">
              Attach Media (Optional)
            </label>
            <p className="text-xs text-gray-500">
              You can upload photos or videos as supporting evidence. These files will be securely stored for review.
            </p>

            <SimpleMediaUploader
              uploadedFiles={uploadedFiles}
              onFilesChange={(newFiles) => {
                setUploadedFiles(newFiles);
                form.setValue("mediaFiles", newFiles);
              }}
            />

            {uploadedFiles.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mt-2">
                {uploadedFiles.map((url, idx) => (
                  <div key={idx} className="relative text-xs text-gray-600">
                    <a
                      href={url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline text-blue-600"
                    >
                      {url.split("/").pop()}
                    </a>
                  </div>
                ))}
              </div>
            )}
          </div>


          {/* Contact Email — ✅ Enabled */}
          <FormField
            control={form.control}
            name="contactEmail"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Contact Email (Optional)</FormLabel>
                <FormControl>
                  <Input type="email" placeholder="your.email@example.com" {...field} />
                </FormControl>
                <p className="text-xs text-gray-500">
                  Only used for follow-up questions about the report. Not displayed publicly.
                </p>
                <FormMessage />
              </FormItem>
            )}
          />

          {/* Allow Contact — ✅ Enabled */}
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
                  If you choose "Yes", we may reach out for clarification or additional details.
                </p>
                <FormMessage />
              </FormItem>
            )}
          />


          {/* Disclaimer */}

          <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
            <p className="text-xs text-gray-600">
              By submitting this report, you confirm the information is accurate to the best of your knowledge.
              Reports are reviewed before publication and may be edited for clarity or privacy protection.
              This platform is for documentation purposes and does not replace official reporting to authorities.
            </p>
          </div>


          {/* Form Actions */}
          <div className="flex space-x-3 pt-4">
            <Button type="button" variant="outline" className="flex-1" onClick={() => setIsReportModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" className="flex-1 bg-primary hover:bg-blue-700" disabled={submitIncidentMutation.isPending}>
              {submitIncidentMutation.isPending ? "Submitting..." : "Submit Report"}
            </Button>
          </div>
        </form>
      </Form>
    </Modal>
  );
});
