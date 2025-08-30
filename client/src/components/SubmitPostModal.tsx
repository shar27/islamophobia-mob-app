import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { Share, AlertCircle, CheckCircle, Clock } from "lucide-react";
import { z } from "zod";

const submitPostSchema = z.object({
  postUrl: z.string().url("Please enter a valid social media URL"),
  additionalContext: z.string().optional(),
  submitterEmail: z.string().email("Please enter a valid email").optional().or(z.literal("")),
});

interface SubmitPostModalProps {
  children?: React.ReactNode;
}

export function SubmitPostModal({ children }: SubmitPostModalProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [formData, setFormData] = useState({
    postUrl: "",
    additionalContext: "",
    submitterEmail: "",
  });
  const [submissionResult, setSubmissionResult] = useState<{
    success: boolean;
    message: string;
    incident?: any;
    existingIncident?: any;
  } | null>(null);

  const { toast } = useToast();
  const queryClient = useQueryClient();

  const submitMutation = useMutation({
    mutationFn: async (data: typeof formData) => {
      // Clean up data to not send empty strings
      const cleanData = {
        postUrl: data.postUrl,
        ...(data.additionalContext && { additionalContext: data.additionalContext }),
        ...(data.submitterEmail && { submitterEmail: data.submitterEmail })
      };
      
      console.log("Sending data:", cleanData);
      
      const response = await fetch("/api/user-submission/submit-post", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(cleanData),
      });
      
      if (!response.ok) {
        throw new Error("Failed to submit post");
      }
      
      return response.json();
    },
    onSuccess: (data) => {
      setSubmissionResult(data);
      if (data.success) {
        toast({
          title: "Post Submitted Successfully",
          description: "Your submission is under review and will appear on the map once approved.",
        });
        // Don't invalidate queries since submissions are pending approval
      } else if (data.existingIncident) {
        toast({
          title: "Post Already Added",
          description: "This post has already been processed and is in our database.",
          variant: "default",
        });
      }
    },
    onError: (error) => {
      console.error("Submission error:", error);
      console.error("Full error details:", JSON.stringify(error, null, 2));
      toast({
        title: "Submission Failed",
        description: error?.message || "There was an error processing your submission. Please try again.",
        variant: "destructive",
      });
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    
    try {
      // Validate form data
      const validatedData = submitPostSchema.parse({
        postUrl: formData.postUrl,
        additionalContext: formData.additionalContext || undefined,
        submitterEmail: formData.submitterEmail || undefined,
      });
      
      submitMutation.mutate(formData);
    } catch (error) {
      if (error instanceof z.ZodError) {
        toast({
          title: "Validation Error",
          description: error.errors[0].message,
          variant: "destructive",
        });
      }
    }
  };

  const handleReset = () => {
    setFormData({
      postUrl: "",
      additionalContext: "",
      submitterEmail: "",
    });
    setSubmissionResult(null);
  };

  const handleClose = () => {
    setIsOpen(false);
    handleReset();
  };

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        {children || (
          <Button variant="outline" size="sm" data-testid="button-submit-post">
            <Share className="h-4 w-4 mr-2" />
            Submit Social Post
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="sm:max-w-[500px]" data-testid="modal-submit-post">
        <DialogHeader>
          <DialogTitle>Submit Social Media Post</DialogTitle>
          <DialogDescription>
            Share a social media post URL that documents an Islamophobia incident. 
            We'll extract the details and add it to our tracker if it hasn't been added already.
          </DialogDescription>
        </DialogHeader>

        {submissionResult ? (
          <div className="space-y-4">
            {submissionResult.success ? (
              <div className="flex items-start space-x-3 p-4 bg-blue-50 rounded-lg border border-blue-200">
                <Clock className="h-5 w-5 text-blue-600 mt-0.5" />
                <div>
                  <h4 className="font-medium text-blue-900">Submission Under Review</h4>
                  <p className="text-sm text-blue-700 mt-1">{submissionResult.message}</p>
                  {submissionResult.incident && (
                    <div className="mt-2 text-xs text-blue-600">
                      <p><strong>Title:</strong> {submissionResult.incident.title}</p>
                      <p><strong>Location:</strong> {submissionResult.incident.location}</p>
                      <p><strong>Severity:</strong> {submissionResult.incident.severity}</p>
                    </div>
                  )}
                </div>
              </div>
            ) : submissionResult.existingIncident ? (
              <div className="flex items-start space-x-3 p-4 bg-green-50 rounded-lg border border-green-200">
                <CheckCircle className="h-5 w-5 text-green-600 mt-0.5" />
                <div>
                  <h4 className="font-medium text-green-900">Already Added</h4>
                  <p className="text-sm text-green-700 mt-1">{submissionResult.message}</p>
                  {submissionResult.existingIncident && (
                    <div className="mt-2 text-xs text-green-600">
                      <p><strong>Title:</strong> {submissionResult.existingIncident.title}</p>
                      <p><strong>Location:</strong> {submissionResult.existingIncident.location}</p>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex items-start space-x-3 p-4 bg-red-50 rounded-lg border border-red-200">
                <AlertCircle className="h-5 w-5 text-red-600 mt-0.5" />
                <div>
                  <h4 className="font-medium text-red-900">Submission Failed</h4>
                  <p className="text-sm text-red-700 mt-1">{submissionResult.message}</p>
                </div>
              </div>
            )}
            
            <div className="flex space-x-2">
              <Button onClick={handleReset} variant="outline" className="flex-1" data-testid="button-submit-another">
                Submit Another
              </Button>
              <Button onClick={handleClose} className="flex-1" data-testid="button-close-modal">
                Close
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="postUrl">Social Media Post URL *</Label>
              <Input
                id="postUrl"
                type="url"
                placeholder="https://twitter.com/user/status/... or https://facebook.com/post/..."
                value={formData.postUrl}
                onChange={(e) => setFormData(prev => ({ ...prev, postUrl: e.target.value }))}
                required
                data-testid="input-post-url"
              />
              <p className="text-xs text-gray-500">
                Supported: Twitter/X, Facebook, Instagram, TikTok, YouTube, news articles
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="additionalContext">Additional Context (Optional)</Label>
              <Textarea
                id="additionalContext"
                placeholder="Provide any additional details about the incident that might not be clear from the post..."
                value={formData.additionalContext}
                onChange={(e) => setFormData(prev => ({ ...prev, additionalContext: e.target.value }))}
                rows={3}
                data-testid="textarea-additional-context"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="submitterEmail">Your Email (Optional)</Label>
              <Input
                id="submitterEmail"
                type="email"
                placeholder="your.email@example.com"
                value={formData.submitterEmail}
                onChange={(e) => setFormData(prev => ({ ...prev, submitterEmail: e.target.value }))}
                data-testid="input-submitter-email"
              />
              <p className="text-xs text-gray-500">
                Optional: We may contact you for clarification. Your email won't be published.
              </p>
            </div>

            <div className="flex space-x-2 pt-4">
              <Button
                type="button"
                variant="outline"
                onClick={handleClose}
                className="flex-1"
                data-testid="button-cancel"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={submitMutation.isPending || !formData.postUrl}
                className="flex-1"
                data-testid="button-submit"
              >
                {submitMutation.isPending ? "Processing..." : "Submit Post"}
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}