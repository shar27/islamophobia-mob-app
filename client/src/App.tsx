import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Navigation } from "@/components/Navigation";
import Home from "@/pages/home";
import Upload from "@/pages/upload";
import Gallery from "@/pages/gallery";
import Admin from "@/pages/admin";
import NotFound from "@/pages/not-found";
import { PrivacyPage } from "@/pages/privacy";
import PartnerSubmitPage from "@/pages/partner-submit";

function Router() {
  return (
    <div className="min-h-screen flex flex-col">
      <Navigation />
      <main className="flex-1">
        <Switch>
          <Route path="/" component={Home} />
          <Route path="/upload" component={Upload} />
          <Route path="/gallery" component={Gallery} />
           <Route path="/v/:id" component={Gallery} />
          <Route path="/admin" component={Admin} />
          <Route path="/partner-submit/:partnerName+" component={PartnerSubmitPage} />
          <Route path="/privacy" component={PrivacyPage} />
          <Route component={NotFound} />
        </Switch>
      </main>
      <footer className="bg-gray-50 border-t py-6">
        <div className="max-w-7xl mx-auto px-4 text-center">
          <div className="flex justify-center items-center space-x-4 text-sm text-gray-500 mb-2">
            <a href="/contact" className="hover:text-gray-700">Contact Support</a>
            <span>•</span>
            <a href="/privacy" className="hover:text-gray-700">Privacy Policy</a>
          </div>
          <p className="text-xs text-gray-400">
            Comprehensive tracking and reporting of Islamophobic incidents across the UK
          </p>
           <p className="text-xs text-gray-400">
          Made by Shariq JIlani Ahmed <a className="text-gray-600 hover:text-gray-700" href="https://www.linkedin.com/in/shariq-ahmed-627905282">Follow me on Linkedin</a>
          </p>
        </div>
      </footer>
    </div>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Router />
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
