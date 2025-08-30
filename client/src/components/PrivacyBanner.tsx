import { useState, useEffect } from "react";
import { X, Shield, Cookie, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Modal } from "@/components/ui/modal";

export function PrivacyBanner() {
  const [showBanner, setShowBanner] = useState(false);
  const [showPrivacyModal, setShowPrivacyModal] = useState(false);
  const [cookieConsent, setCookieConsent] = useState({
    essential: true, // Always true, can't be disabled
    analytics: false,
    functional: false
  });

  useEffect(() => {
    // Check if user has already made cookie choices
    const consent = localStorage.getItem('cookie-consent');
    if (!consent) {
      setShowBanner(true);
    } else {
      const savedConsent = JSON.parse(consent);
      setCookieConsent(savedConsent);
    }
  }, []);

  const acceptAll = () => {
    const newConsent = {
      essential: true,
      analytics: true,
      functional: true
    };
    setCookieConsent(newConsent);
    localStorage.setItem('cookie-consent', JSON.stringify(newConsent));
    setShowBanner(false);
  };

  const acceptEssentialOnly = () => {
    const newConsent = {
      essential: true,
      analytics: false,
      functional: false
    };
    setCookieConsent(newConsent);
    localStorage.setItem('cookie-consent', JSON.stringify(newConsent));
    setShowBanner(false);
  };

  const saveCustomPreferences = () => {
    localStorage.setItem('cookie-consent', JSON.stringify(cookieConsent));
    setShowBanner(false);
  };

  if (!showBanner) {
    return (
      <>
        {/* Privacy settings button in corner */}
        <Button
          variant="outline"
          size="sm"
          className="fixed bottom-4 left-4 z-50 bg-white/90 backdrop-blur-sm"
          onClick={() => setShowPrivacyModal(true)}
          data-testid="button-privacy-settings"
        >
          <Shield className="w-4 h-4 mr-2" />
          Privacy
        </Button>

        <PrivacyModal 
          isOpen={showPrivacyModal} 
          onClose={() => setShowPrivacyModal(false)}
          currentConsent={cookieConsent}
          onConsentChange={setCookieConsent}
          onSave={saveCustomPreferences}
        />
      </>
    );
  }

  return (
    <>
      <div className="fixed bottom-0 left-0 right-0 z-50 bg-white border-t shadow-lg p-4">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-start gap-4">
              <Cookie className="w-6 h-6 text-blue-600 mt-1 flex-shrink-0" />
              <div className="flex-1">
                <h3 className="font-semibold text-lg mb-2">Privacy & Cookie Notice</h3>
                <p className="text-sm text-gray-600 mb-4">
                  We use cookies and collect data to provide this incident tracking service. 
                  Your privacy is important - we never sell data and only collect what's necessary 
                  for documenting Islamophobia incidents and improving public safety.
                </p>
                
                <div className="space-y-2 mb-4">
                  <div className="flex items-center space-x-2">
                    <Checkbox 
                      checked={cookieConsent.essential} 
                      disabled 
                      data-testid="checkbox-essential-cookies"
                    />
                    <label className="text-sm font-medium">Essential cookies (required)</label>
                  </div>
                  <div className="flex items-center space-x-2">
                    <Checkbox 
                      checked={cookieConsent.analytics}
                      onCheckedChange={(checked) => 
                        setCookieConsent(prev => ({ ...prev, analytics: !!checked }))
                      }
                      data-testid="checkbox-analytics-cookies"
                    />
                    <label className="text-sm">Analytics cookies (help us improve)</label>
                  </div>
                  <div className="flex items-center space-x-2">
                    <Checkbox 
                      checked={cookieConsent.functional}
                      onCheckedChange={(checked) => 
                        setCookieConsent(prev => ({ ...prev, functional: !!checked }))
                      }
                      data-testid="checkbox-functional-cookies"
                    />
                    <label className="text-sm">Functional cookies (save preferences)</label>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button 
                    onClick={acceptAll}
                    data-testid="button-accept-all"
                  >
                    Accept All
                  </Button>
                  <Button 
                    variant="outline" 
                    onClick={acceptEssentialOnly}
                    data-testid="button-essential-only"
                  >
                    Essential Only
                  </Button>
                  <Button 
                    variant="outline" 
                    onClick={saveCustomPreferences}
                    data-testid="button-save-custom"
                  >
                    Save Preferences
                  </Button>
                  <Button 
                    variant="ghost" 
                    size="sm"
                    onClick={() => setShowPrivacyModal(true)}
                    data-testid="button-privacy-policy"
                  >
                    <FileText className="w-4 h-4 mr-1" />
                    Privacy Policy
                  </Button>
                </div>
              </div>
              
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowBanner(false)}
                className="flex-shrink-0"
                data-testid="button-close-banner"
              >
                <X className="w-4 h-4" />
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      <PrivacyModal 
        isOpen={showPrivacyModal} 
        onClose={() => setShowPrivacyModal(false)}
        currentConsent={cookieConsent}
        onConsentChange={setCookieConsent}
        onSave={saveCustomPreferences}
      />
    </>
  );
}

function PrivacyModal({ 
  isOpen, 
  onClose, 
  currentConsent, 
  onConsentChange, 
  onSave 
}: {
  isOpen: boolean;
  onClose: () => void;
  currentConsent: any;
  onConsentChange: (consent: any) => void;
  onSave: () => void;
}) {
  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Privacy & Data Protection">
      <div className="max-h-96 overflow-y-auto space-y-4">
        <div>
          <h3 className="font-semibold text-lg mb-2">Your Privacy Rights</h3>
          <p className="text-sm text-gray-600 mb-4">
            Under GDPR and UK data protection laws, you have comprehensive rights over your personal data.
          </p>
        </div>

        <div className="space-y-3">
          <h4 className="font-medium">What We Collect</h4>
          <ul className="text-sm text-gray-600 space-y-1">
            <li>• Incident reports (only what you choose to submit)</li>
            <li>• Location data (for mapping incidents)</li>
            <li>• Contact info (optional, only with your consent)</li>
            <li>• Technical data (IP address, browser info for security)</li>
            <li>• Public social media posts containing #islamophobia</li>
          </ul>
        </div>

        <div className="space-y-3">
          <h4 className="font-medium">How We Use Data</h4>
          <ul className="text-sm text-gray-600 space-y-1">
            <li>• Document Islamophobia incidents for public awareness</li>
            <li>• Create anonymized statistics and reports</li>
            <li>• Improve community safety and support</li>
            <li>• Prevent spam and maintain security</li>
          </ul>
        </div>

        <div className="space-y-3">
          <h4 className="font-medium">Your Rights</h4>
          <ul className="text-sm text-gray-600 space-y-1">
            <li>• Access your data</li>
            <li>• Correct inaccurate information</li>
            <li>• Request data deletion</li>
            <li>• Object to processing</li>
            <li>• Data portability</li>
          </ul>
        </div>

        <div className="border-t pt-4 space-y-3">
          <h4 className="font-medium">Cookie Preferences</h4>
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-sm">Essential (required)</label>
              <Checkbox checked={true} disabled />
            </div>
            <div className="flex items-center justify-between">
              <label className="text-sm">Analytics</label>
              <Checkbox 
                checked={currentConsent.analytics}
                onCheckedChange={(checked) => 
                  onConsentChange({ ...currentConsent, analytics: !!checked })
                }
              />
            </div>
            <div className="flex items-center justify-between">
              <label className="text-sm">Functional</label>
              <Checkbox 
                checked={currentConsent.functional}
                onCheckedChange={(checked) => 
                  onConsentChange({ ...currentConsent, functional: !!checked })
                }
              />
            </div>
          </div>
        </div>

        <div className="border-t pt-4">
          <p className="text-xs text-gray-500 mb-3">
            Contact: privacy@islamophobiauk.co.uk for privacy questions or to exercise your rights.
            Full privacy policy available in project documentation.
          </p>
          <div className="flex gap-2">
            <Button onClick={() => { onSave(); onClose(); }} className="flex-1">
              Save Preferences
            </Button>
            <Button variant="outline" onClick={onClose}>
              Close
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
}