import React from "react";
import { Modal } from "@/components/ui/modal";
import { Form, FormField, FormItem, FormMessage, FormControl, FormLabel } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { MapPin } from "lucide-react";
import {MediaUpload} from "@/components/MediaUpload";


interface ReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  form: any; // RHF form instance
  onSubmit: (data: any) => void;
  locationQuery: string;
  setLocationQuery: (value: string) => void;
  locationSuggestions: string[];
  setLocationSuggestions: (suggestions: string[]) => void;
  getCurrentLocation: () => void;
  isGettingLocation: boolean;
  uploadedFiles: any[];
  setUploadedFiles: (files: any[]) => void;
  userLocation?: string;
  submitIncidentMutation: any;
  setIsReportModalOpen: (val: boolean) => void;
}

export function ReportModal({
  isOpen,
  onClose,
  form,
  onSubmit,
  locationQuery,
  setLocationQuery,
  locationSuggestions,
  setLocationSuggestions,
  getCurrentLocation,
  isGettingLocation,
  uploadedFiles,
  setUploadedFiles,
  userLocation,
  submitIncidentMutation,
  setIsReportModalOpen
}: ReportModalProps) {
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

          {/* Title */}
          <FormField
            control={form.control}
            name="title"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Incident Title</FormLabel>
                <FormControl>
                  <Input placeholder="Brief summary of the incident" {...field} autoFocus />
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

          {/* Location */}
          <FormItem>
            <FormLabel>Location</FormLabel>
            <div className="flex space-x-2 relative">
              <FormControl>
                <div className="relative w-full">
                  <Input
                    placeholder="City, area, or specific location"
                    value={locationQuery}
                    onChange={(e) => setLocationQuery(e.target.value)}
                    onBlur={() => form.setValue("location", locationQuery)}
                    className="flex-1"
                  />
                  {locationSuggestions.length > 0 && (
                    <ul className="absolute left-0 right-0 bg-white border rounded shadow z-50 max-h-64 overflow-auto">
                      {locationSuggestions.map((suggestion, i) => (
                        <li
                          key={i}
                          className="px-3 py-2 hover:bg-gray-100 cursor-pointer"
                          onMouseDown={() => {
                            setLocationQuery(suggestion);
                            form.setValue("location", suggestion);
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

          {/* Description */}
          <FormField
            control={form.control}
            name="description"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Description</FormLabel>
                <FormControl>
                  <Textarea rows={4} placeholder="Provide a factual description..." className="resize-none" {...field} />
                </FormControl>
                <p className="text-xs text-gray-500">
                  Focus on what happened, when, and where. Avoid identifying specific individuals.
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
                  <RadioGroup onValueChange={field.onChange} value={field.value} className="flex flex-col space-y-2">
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
          <MediaUpload onFilesChange={setUploadedFiles} uploadedFiles={uploadedFiles} />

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
                <p className="text-xs text-gray-500">
                  Only used for follow-up questions about the report. Not displayed publicly.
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
                  If you choose "Yes", we may reach out for clarification or additional details to improve our documentation.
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
              {submitIncidentMutation.isPending ? "Submitting..." : "Submit Report"}
            </Button>
          </div>
        </form>
      </Form>
    </Modal>
  );
}