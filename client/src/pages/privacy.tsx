import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Shield, Eye, Cookie, Database, Mail, Download, Trash2, Edit, Lock, AlertTriangle } from "lucide-react";
import { useState } from "react";
import { useToast } from "@/hooks/use-toast";
import { Link } from "wouter";

export function PrivacyPage() {
  const [cookieConsent, setCookieConsent] = useState({
    essential: true,
    analytics: false,
    marketing: false,
    preferences: true
  });
  const [showDataRequest, setShowDataRequest] = useState(false);
  const { toast } = useToast();

  const handleCookieChange = (type: keyof typeof cookieConsent, value: boolean) => {
    if (type === 'essential') return; // Essential cookies cannot be disabled
    setCookieConsent(prev => ({ ...prev, [type]: value }));
    toast({
      title: "Cookie preferences updated",
      description: `${type} cookies ${value ? 'enabled' : 'disabled'}`,
    });
  };

  const handleDataRequest = (type: string) => {
    setShowDataRequest(true);
    toast({
      title: "Data request initiated",
      description: `Your ${type} request will be processed within 30 days`,
    });
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-blue-50">
      {/* Header */}
      <div className="bg-white border-b border-gray-200 sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <Link href="/">
              <Button variant="ghost" className="flex items-center space-x-2">
                <span className="text-xl font-bold text-primary">← Islamophobia UK</span>
              </Button>
            </Link>
            <Badge variant="outline" className="text-green-600 border-green-200">
              GDPR Compliant
            </Badge>
          </div>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Page Header */}
        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold text-gray-900 mb-4">Privacy & Data Protection</h1>
          <p className="text-lg text-gray-600 max-w-2xl mx-auto">
            Your privacy is our priority. We are fully compliant with UK Data Protection Act 2018 and EU GDPR regulations.
          </p>
        </div>

        {/* Privacy Policy Overview */}
        <Card className="mb-8">
          <CardHeader>
            <CardTitle className="flex items-center space-x-2">
              <Shield className="h-5 w-5 text-green-600" />
              <span>Privacy Policy Summary</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <h4 className="font-semibold text-gray-900">Data We Collect</h4>
                <ul className="text-sm text-gray-600 space-y-1">
                  <li>• Incident reports (location, description, date)</li>
                  <li>• Contact information (only when provided)</li>
                  <li>• Usage analytics (anonymized)</li>
                  <li>• Technical data (IP address, browser type)</li>
                </ul>
              </div>
              <div className="space-y-2">
                <h4 className="font-semibold text-gray-900">How We Use Data</h4>
                <ul className="text-sm text-gray-600 space-y-1">
                  <li>• Document and track Islamophobia incidents</li>
                  <li>• Provide statistical analysis and reporting</li>
                  <li>• Improve platform functionality</li>
                  <li>• Respond to support requests</li>
                </ul>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Cookie Preferences */}
        <Card className="mb-8">
          <CardHeader>
            <CardTitle className="flex items-center space-x-2">
              <Cookie className="h-5 w-5 text-blue-600" />
              <span>Cookie Preferences</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <Label htmlFor="essential" className="font-medium">Essential Cookies</Label>
                  <p className="text-sm text-gray-600">Required for basic website functionality</p>
                </div>
                <Switch
                  id="essential"
                  checked={cookieConsent.essential}
                  disabled
                  data-testid="switch-essential-cookies"
                />
              </div>
              <Separator />
              <div className="flex items-center justify-between">
                <div>
                  <Label htmlFor="analytics" className="font-medium">Analytics Cookies</Label>
                  <p className="text-sm text-gray-600">Help us understand how you use our platform</p>
                </div>
                <Switch
                  id="analytics"
                  checked={cookieConsent.analytics}
                  onCheckedChange={(value) => handleCookieChange('analytics', value)}
                  data-testid="switch-analytics-cookies"
                />
              </div>
              <Separator />
              <div className="flex items-center justify-between">
                <div>
                  <Label htmlFor="marketing" className="font-medium">Marketing Cookies</Label>
                  <p className="text-sm text-gray-600">Used for targeted content and advertisements</p>
                </div>
                <Switch
                  id="marketing"
                  checked={cookieConsent.marketing}
                  onCheckedChange={(value) => handleCookieChange('marketing', value)}
                  data-testid="switch-marketing-cookies"
                />
              </div>
              <Separator />
              <div className="flex items-center justify-between">
                <div>
                  <Label htmlFor="preferences" className="font-medium">Preference Cookies</Label>
                  <p className="text-sm text-gray-600">Remember your settings and preferences</p>
                </div>
                <Switch
                  id="preferences"
                  checked={cookieConsent.preferences}
                  onCheckedChange={(value) => handleCookieChange('preferences', value)}
                  data-testid="switch-preference-cookies"
                />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* GDPR Rights */}
        <Card className="mb-8">
          <CardHeader>
            <CardTitle className="flex items-center space-x-2">
              <Database className="h-5 w-5 text-purple-600" />
              <span>Your GDPR Rights</span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid md:grid-cols-2 gap-4">
              <Button
                variant="outline"
                className="justify-start h-auto p-4"
                onClick={() => handleDataRequest('access')}
                data-testid="button-data-access"
              >
                <div className="text-left">
                  <div className="flex items-center space-x-2 mb-1">
                    <Eye className="h-4 w-4" />
                    <span className="font-medium">Access Your Data</span>
                  </div>
                  <p className="text-xs text-gray-600">Download all data we have about you</p>
                </div>
              </Button>

              <Button
                variant="outline"
                className="justify-start h-auto p-4"
                onClick={() => handleDataRequest('correction')}
                data-testid="button-data-correction"
              >
                <div className="text-left">
                  <div className="flex items-center space-x-2 mb-1">
                    <Edit className="h-4 w-4" />
                    <span className="font-medium">Correct Your Data</span>
                  </div>
                  <p className="text-xs text-gray-600">Request corrections to inaccurate data</p>
                </div>
              </Button>

              <Button
                variant="outline"
                className="justify-start h-auto p-4"
                onClick={() => handleDataRequest('deletion')}
                data-testid="button-data-deletion"
              >
                <div className="text-left">
                  <div className="flex items-center space-x-2 mb-1">
                    <Trash2 className="h-4 w-4" />
                    <span className="font-medium">Delete Your Data</span>
                  </div>
                  <p className="text-xs text-gray-600">Request permanent deletion of your data</p>
                </div>
              </Button>

              <Button
                variant="outline"
                className="justify-start h-auto p-4"
                onClick={() => handleDataRequest('restriction')}
                data-testid="button-data-restriction"
              >
                <div className="text-left">
                  <div className="flex items-center space-x-2 mb-1">
                    <Lock className="h-4 w-4" />
                    <span className="font-medium">Restrict Processing</span>
                  </div>
                  <p className="text-xs text-gray-600">Limit how we process your data</p>
                </div>
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Data Request Form */}
        {showDataRequest && (
          <Card className="mb-8 border-blue-200 bg-blue-50">
            <CardHeader>
              <CardTitle className="flex items-center space-x-2">
                <Mail className="h-5 w-5 text-blue-600" />
                <span>Data Request Submitted</span>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                <p className="text-sm text-gray-700">
                  Your data request has been submitted and will be processed within 30 days as required by GDPR.
                </p>
                <div className="bg-white p-3 rounded border">
                  <p className="text-xs text-gray-600 mb-2">Contact us for urgent requests:</p>
                  <p className="text-sm font-medium">help@islamophobiauk.co.uk</p>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Security Information */}
        <Card className="mb-8">
          <CardHeader>
            <CardTitle className="flex items-center space-x-2">
              <AlertTriangle className="h-5 w-5 text-orange-600" />
              <span>Data Security</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid md:grid-cols-3 gap-4">
              <div className="text-center p-4 bg-green-50 rounded-lg">
                <Shield className="h-8 w-8 text-green-600 mx-auto mb-2" />
                <h4 className="font-semibold text-green-800">Encrypted Storage</h4>
                <p className="text-xs text-green-700">All data encrypted at rest and in transit</p>
              </div>
              <div className="text-center p-4 bg-blue-50 rounded-lg">
                <Lock className="h-8 w-8 text-blue-600 mx-auto mb-2" />
                <h4 className="font-semibold text-blue-800">Secure Access</h4>
                <p className="text-xs text-blue-700">Multi-factor authentication for admin access</p>
              </div>
              <div className="text-center p-4 bg-purple-50 rounded-lg">
                <Database className="h-8 w-8 text-purple-600 mx-auto mb-2" />
                <h4 className="font-semibold text-purple-800">Data Minimization</h4>
                <p className="text-xs text-purple-700">We only collect necessary data</p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Contact Information */}
        <Card>
          <CardHeader>
            <CardTitle>Contact & Questions</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              <p className="text-sm text-gray-700">
                For privacy-related questions or to exercise your rights, contact us:
              </p>
              <div className="bg-gray-50 p-4 rounded border">
                <div className="space-y-2 text-sm">
                  <p><strong>Email:</strong> help@islamophobiauk.co.uk</p>
                  <p><strong>Subject:</strong> Privacy Request - [Your Request Type]</p>
                  <p><strong>Response Time:</strong> Within 30 days (GDPR compliance)</p>
                </div>
              </div>
              <p className="text-xs text-gray-600">
                Last updated: August 27, 2025 | This policy complies with UK Data Protection Act 2018 and EU GDPR
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}