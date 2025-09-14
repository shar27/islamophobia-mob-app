import { useState, useEffect } from "react";
import { useMutation } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetTrigger,
} from "@/components/ui/sheet";
import { useToast } from "@/hooks/use-toast";
import { z } from "zod";
import { AlertCircle, CheckCircle } from "lucide-react";

const submitPostSchema = z.object({
  postUrl: z.string().url("Please enter a valid social media URL"),
  additionalContext: z.string().optional(),
  submitterEmail: z
    .string()
    .email("Please enter a valid email")
    .optional()
    .or(z.literal("")),
});

interface SubmitPostModalProps {
  children?: React.ReactNode;
  formData: {
    postUrl: string;
    additionalContext: string;
    submitterEmail: string;
  };
  setFormData: React.Dispatch<
    React.SetStateAction<{
      postUrl: string;
      additionalContext: string;
      submitterEmail: string;
    }>
  >;
}

export function SubmitPostModal({
  children,
  formData,
  setFormData,
}: SubmitPostModalProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [submissionResult, setSubmissionResult] = useState<{
    success: boolean;
    message: string;
    incident?: any;
    existingIncident?: any;
  } | null>(null);

  const { toast } = useToast();

  // ✅ Keep state updates outside, just use props
  const handleChange = (field: string, value: string) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const submitMutation = useMutation({
    mutationFn: async (data: typeof formData) => {
      const cleanData = {
        postUrl: data.postUrl,
        ...(data.additionalContext && { additionalContext: data.additionalContext }),
        ...(data.submitterEmail && { submitterEmail: data.submitterEmail }),
      };

      const response = await fetch("/api/user-submission/submit-post", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(cleanData),
      });

      if (!response.ok) throw new Error("Failed to submit post");

      return response.json();
    },
    onSuccess: (data) => {
      setSubmissionResult(data);
      if (data.success) {
        toast({
          title: "Post Submitted Successfully",
          description:
            "Your submission is under review and will appear on the map once approved.",
        });
      } else if (data.existingIncident) {
        toast({
          title: "Post Already Added",
          description: "This post is already in our database.",
        });
      }
    },
    onError: (error) => {
      console.error("Submission error:", error);
      toast({
        title: "Submission Failed",
        description:
          error?.message ||
          "There was an error processing your submission. Please try again.",
        variant: "destructive",
      });
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    try {
      submitPostSchema.parse({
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
    setFormData({ postUrl: "", additionalContext: "", submitterEmail: "" });
    setSubmissionResult(null);
  };

  const handleClose = () => {
    setIsOpen(false);
    handleReset();
  };

  // 🔍 Debug: verify we are not remounting unnecessarily
  useEffect(() => {
    console.log("SubmitPostModal mounted");
  }, []);

  return (
    <Sheet open={isOpen} onOpenChange={setIsOpen}>
      <SheetTrigger asChild>{children}</SheetTrigger>
      <SheetContent side="right" className="sm:max-w-[425px]" forceMount>
        <SheetHeader>
          <SheetTitle>Submit a Post</SheetTitle>
          <SheetDescription>
            Share a social media post to be reviewed and possibly added to the map.
          </SheetDescription>
        </SheetHeader>

        {submissionResult ? (
          <div className="text-center space-y-4 mt-4">
            {submissionResult.success ? (
              <CheckCircle className="mx-auto h-10 w-10 text-green-500" />
            ) : (
              <AlertCircle className="mx-auto h-10 w-10 text-red-500" />
            )}
            <p>{submissionResult.message}</p>
            <Button onClick={handleClose} className="w-full">
              Close
            </Button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4 mt-4">
            <div>
              <Label htmlFor="postUrl">Post URL</Label>
              <Input
                id="postUrl"
                placeholder="https://twitter.com/example/status/123..."
                value={formData.postUrl}
                onChange={(e) => handleChange("postUrl", e.target.value)}
                required
              />
            </div>

            <div>
              <Label htmlFor="additionalContext">Additional Context</Label>
              <Textarea
                id="additionalContext"
                placeholder="Optional details about the incident"
                value={formData.additionalContext}
                onChange={(e) =>
                  handleChange("additionalContext", e.target.value)
                }
              />
            </div>

            <div>
              <Label htmlFor="submitterEmail">Your Email (optional)</Label>
              <Input
                id="submitterEmail"
                type="email"
                placeholder="you@example.com"
                value={formData.submitterEmail}
                onChange={(e) => handleChange("submitterEmail", e.target.value)}
              />
            </div>

            <Button type="submit" className="w-full">
              {submitMutation.isPending ? "Submitting..." : "Submit"}
            </Button>
          </form>
        )}
      </SheetContent>
    </Sheet>
  );
}
