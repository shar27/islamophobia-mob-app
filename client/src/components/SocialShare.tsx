import { useState } from "react";
import { Share2, Copy, Check, Facebook, MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";

interface SocialShareProps {
  incidentId: string;
  title: string;
  description: string;
  shareableUrl?: string;
}

export function SocialShare({ incidentId, title, description, shareableUrl }: SocialShareProps) {
  const [copied, setCopied] = useState(false);
  const { toast } = useToast();
  
  const fullUrl = shareableUrl || `${window.location.origin}/incident/${incidentId}`;
  const encodedUrl = encodeURIComponent(fullUrl);
  const encodedTitle = encodeURIComponent(`Islamophobia UK Incident: ${title}`);
  const encodedDescription = encodeURIComponent(description.substring(0, 200) + "...");

  const socialLinks = {
    facebook: `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`,
    twitter: `https://twitter.com/intent/tweet?url=${encodedUrl}&text=${encodedTitle}`,
    whatsapp: `https://wa.me/?text=${encodedTitle}%20${encodedUrl}`,
    telegram: `https://t.me/share/url?url=${encodedUrl}&text=${encodedTitle}`,
    tiktok: `https://www.tiktok.com/upload?caption=${encodedTitle}%20Learn%20more:%20${encodedUrl}`,
    youtube: `https://studio.youtube.com/channel/upload?caption=${encodedTitle}%20Learn%20more:%20${encodedUrl}`,
    instagram: `https://www.instagram.com/` // Instagram requires manual sharing
  };

  const copyToClipboard = async () => {
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopied(true);
      toast({
        title: "Link copied!",
        description: "The incident link has been copied to your clipboard.",
      });
      setTimeout(() => setCopied(false), 2000);
    } catch (error) {
      toast({
        title: "Copy failed",
        description: "Please manually copy the link from the input field.",
        variant: "destructive",
      });
    }
  };

  const openSocialShare = (platform: keyof typeof socialLinks) => {
    if (platform === 'instagram') {
      toast({
        title: "Instagram Sharing",
        description: "Copy the link and share it in your Instagram story or post caption.",
      });
      copyToClipboard();
      return;
    }
    
    window.open(socialLinks[platform], '_blank', 'width=600,height=400');
  };

  const handleVideoUpload = (platform: 'tiktok' | 'youtube') => {
    toast({
      title: `${platform === 'tiktok' ? 'TikTok' : 'YouTube'} Upload`,
      description: `Opening ${platform === 'tiktok' ? 'TikTok' : 'YouTube'} upload page. Include the incident link in your video description.`,
    });
    
    if (platform === 'tiktok') {
      window.open('https://www.tiktok.com/upload', '_blank');
    } else {
      window.open('https://studio.youtube.com/', '_blank');
    }
    
    // Copy link for easy pasting
    copyToClipboard();
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg">
          <Share2 className="h-5 w-5" />
          Share This Incident
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        
        {/* Shareable Link */}
        <div className="space-y-2">
          <label className="text-sm font-medium text-gray-700">
            Shareable Link
          </label>
          <div className="flex gap-2">
            <Input
              value={fullUrl}
              readOnly
              className="flex-1"
              data-testid="input-shareable-url"
            />
            <Button
              onClick={copyToClipboard}
              variant="outline"
              size="sm"
              data-testid="button-copy-link"
            >
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            </Button>
          </div>
        </div>

        {/* Quick Share Buttons */}
        <div className="space-y-3">
          <div className="text-sm font-medium text-gray-700">Share on Social Media</div>
          
          <div className="grid grid-cols-2 gap-2">
            <Button
              onClick={() => openSocialShare('facebook')}
              variant="outline"
              size="sm"
              className="flex items-center gap-2 text-blue-600 border-blue-200 hover:bg-blue-50"
              data-testid="button-share-facebook"
            >
              <Facebook className="h-4 w-4" />
              Facebook
            </Button>
            
            <Button
              onClick={() => openSocialShare('twitter')}
              variant="outline"
              size="sm"
              className="flex items-center gap-2 text-blue-400 border-blue-200 hover:bg-blue-50"
              data-testid="button-share-twitter"
            >
              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor">
                <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
              </svg>
              Twitter/X
            </Button>
            
            <Button
              onClick={() => openSocialShare('whatsapp')}
              variant="outline"
              size="sm"
              className="flex items-center gap-2 text-green-600 border-green-200 hover:bg-green-50"
              data-testid="button-share-whatsapp"
            >
              <MessageCircle className="h-4 w-4" />
              WhatsApp
            </Button>
            
            <Button
              onClick={() => openSocialShare('telegram')}
              variant="outline"
              size="sm"
              className="flex items-center gap-2 text-blue-500 border-blue-200 hover:bg-blue-50"
              data-testid="button-share-telegram"
            >
              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor">
                <path d="m20.665 3.717-17.73 6.837c-1.21.486-1.203 1.161-.222 1.462l4.552 1.42 10.532-6.645c.498-.303.953-.14.579.192l-8.533 7.701h-.002l.002.001-.314 4.692c.46 0 .663-.211.921-.46l2.211-2.15 4.599 3.397c.848.467 1.457.227 1.668-.785L21.9 4.334c.252-1.06-.382-1.539-1.235-1.617z"/>
              </svg>
              Telegram
            </Button>
          </div>
        </div>

        {/* Video Platform Upload */}
        <div className="space-y-3">
          <div className="text-sm font-medium text-gray-700">Upload Video Content</div>
          
          <div className="grid grid-cols-2 gap-2">
            <Button
              onClick={() => handleVideoUpload('tiktok')}
              variant="outline"
              size="sm"
              className="flex items-center gap-2 text-black border-gray-300 hover:bg-gray-50"
              data-testid="button-upload-tiktok"
            >
              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor">
                <path d="M19.321 5.562a5.124 5.124 0 0 1-.443-.258 6.228 6.228 0 0 1-1.035-.768c-.499-.484-.914-1.028-1.237-1.618a7.585 7.585 0 0 1-.617-1.415C15.796.618 15.632 0 15.632 0h-3.927v15.8a2.912 2.912 0 1 1-2.912-2.912c.15 0 .3.011.448.034V9.124a6.705 6.705 0 0 0-.448-.016 6.7 6.7 0 1 0 6.7 6.7V9.769a9.958 9.958 0 0 0 3.828.756V6.598c-.377 0-.748-.034-1.1-.1"/>
              </svg>
              TikTok
            </Button>
            
            <Button
              onClick={() => handleVideoUpload('youtube')}
              variant="outline"
              size="sm"
              className="flex items-center gap-2 text-red-600 border-red-200 hover:bg-red-50"
              data-testid="button-upload-youtube"
            >
              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor">
                <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/>
              </svg>
              YouTube
            </Button>
          </div>
        </div>

        {/* Instagram Note */}
        <div className="p-3 bg-purple-50 rounded-lg border border-purple-200">
          <div className="flex items-start gap-2">
            <svg className="h-4 w-4 text-purple-600 mt-0.5" viewBox="0 0 24 24" fill="currentColor">
              <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z"/>
            </svg>
            <div>
              <p className="text-sm font-medium text-purple-800">Instagram</p>
              <p className="text-xs text-purple-600">
                Copy the link above and include it in your Instagram post or story caption
              </p>
            </div>
          </div>
        </div>

        <p className="text-xs text-gray-500">
          When sharing on social media, please include relevant context and encourage people to visit the link for full details and to report similar incidents.
        </p>
      </CardContent>
    </Card>
  );
}