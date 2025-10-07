import { useState } from 'react';
import { Link, useLocation } from 'wouter';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetTrigger } from '@/components/ui/sheet';
import { 
  Home, 
  Camera, 
  Film,
  TrendingUp, 
  Shield, 
  Mail, 
  Menu,
  AlertTriangle,
  Images,
  Settings
} from 'lucide-react';

const navigationItems = [
  { href: '/', label: 'Home', icon: Home },
  { href: '/upload', label: 'Upload Youtube/Tiktok', icon: Film },
  { href: '/gallery', label: 'Media Gallery', icon: Images },
  // { href: '/admin', label: 'Admin Panel', icon: Shield },
];
//test
export function Navigation() {
  const [location] = useLocation();
  const [isOpen, setIsOpen] = useState(false);

  const NavItems = ({ mobile = false }) => (
    <div className={mobile ? 'flex flex-col space-y-4' : 'flex items-center space-x-1'}>
      {navigationItems.map(({ href, label, icon: Icon }) => {
        const isActive = location === href || 
          (href !== '/' && location.startsWith(href));
        
        return (
          <Link key={href} href={href}>
            <Button
              variant={isActive ? 'default' : 'ghost'}
              size={mobile ? 'lg' : 'sm'}
              className={`${mobile ? 'w-full justify-start' : ''} ${
                isActive ? 'bg-red-600 text-white hover:bg-red-700' : 'hover:bg-gray-100'
              }`}
              onClick={() => mobile && setIsOpen(false)}
              data-testid={`nav-${href.slice(1) || 'home'}`}
            >
              <Icon className={`${mobile ? 'mr-3' : 'mr-2'} h-4 w-4`} />
              {label}
            </Button>
          </Link>
        );
      })}
    </div>
  );

  return (
    <>
      {/* Desktop Navigation */}
      <nav className="hidden md:block bg-white border-b border-gray-200 sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-6">
          <div className="flex items-center justify-between h-16">
            <Link href="/">
              <div className="flex items-center space-x-3" data-testid="nav-logo">
                <div className="bg-red-600 text-white p-2 rounded-lg">
                  <AlertTriangle className="h-6 w-6" />
                </div>
                <div>
                  <h1 className="text-xl font-bold text-gray-900">Islamophobia UK</h1>
                  <p className="text-xs text-gray-500">Incident Tracking Platform</p>
                </div>
              </div>
            </Link>
            
            <NavItems />
          </div>
        </div>
      </nav>

      {/* Mobile Navigation */}
      <nav className="md:hidden bg-white border-b border-gray-200 sticky top-0 z-50">
        <div className="flex items-center justify-between h-16 px-4">
          <Link href="/">
            <div className="flex items-center space-x-2" data-testid="nav-logo-mobile">
              <div className="bg-red-600 text-white p-2 rounded">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-lg font-bold text-gray-900">Islamophobia UK</h1>
              </div>
            </div>
          </Link>
          
          <Sheet open={isOpen} onOpenChange={setIsOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="sm" data-testid="nav-menu-button">
                <Menu className="h-6 w-6" />
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="w-80">
              <div className="flex flex-col space-y-6 pt-6">
                <div className="flex items-center space-x-3 pb-4 border-b">
                  <div className="bg-red-600 text-white p-3 rounded-lg">
                    <AlertTriangle className="h-8 w-8" />
                  </div>
                  <div>
                    <h2 className="text-xl font-bold text-gray-900">Islamophobia UK</h2>
                    <p className="text-sm text-gray-500">Incident Tracking Platform</p>
                  </div>
                </div>
                
                <NavItems mobile />
                
                <div className="pt-6 border-t">
                  <p className="text-xs text-gray-500 text-center">
                    Comprehensive tracking and reporting<br />
                    of Islamophobic incidents across the UK
                  </p>
                </div>
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </nav>
    </>
  );
}