# Incident Reporting Platform

## Overview

This is a comprehensive full-stack application for reporting and visualizing hate crime incidents across the UK. The platform includes both a web application and native mobile apps for iOS and Android, allowing users to report incidents, view them on interactive maps, and share them on social media. Built with React frontend, Express backend, PostgreSQL database using Drizzle ORM, and React Native mobile apps with Expo.

**Recent Enhancement**: Added fully automated sentiment monitoring that scrapes anti-Muslim tweets every 30 minutes from Twitter/X to track broader discriminatory discourse. The system operates completely hands-free with no user interaction required, providing real-time monitoring of anti-Muslim sentiment separate from verified incident reports.

**Latest Integration**: Expanded the system with comprehensive 2025 incident data from extensive research across all sources including X/Twitter, news outlets, and official reports. Database now contains 57 verified incidents covering every severity level from major terror plots to daily microaggressions across the entire British Isles including England, Scotland, Wales, Northern Ireland, and the Republic of Ireland. Added complete spectrum coverage including critical attacks (10), high-severity harassment (18), medium discrimination cases (14), and low-level daily microaggressions (15) such as shop comments, workplace bias, and transport harassment. Added user-driven social media submission system allowing community members to submit post URLs for AI-powered incident extraction and database inclusion after approval review.

**Project Export Complete (August 29, 2025)**: Created comprehensive VS Code-ready export package with enhanced secrets management system. Finalized mobile navigation with Upload Video prominently featured and contact/privacy links properly positioned in footer only. Implemented unlimited duration video recording with live timer display and YouTube Shorts integration. Added JSON-based secrets configuration with environment variable fallbacks for secure development and production deployment. Complete export includes full documentation, setup guides, and GitHub deployment instructions for repository: https://github.com/shar27/Islamophobia--watch.git

**Deployment Guide Created (August 30, 2025)**: Generated comprehensive step-by-step deployment guide (`DEPLOYMENT_SETUP_GUIDE.md`) for setting up the platform on external hosting providers. Includes detailed instructions for database setup, environment configuration, production deployment options (VPS, Vercel, Railway), SSL configuration, and troubleshooting. Guide covers complete tech stack deployment with 29 verified incidents, real-time sentiment monitoring, and all security features intact.

**Privacy & GDPR Compliance Update (August 27, 2025)**: Implemented comprehensive privacy protection and GDPR compliance framework including full privacy policy documentation, cookie consent management, GDPR rights request handling (access, deletion, correction, restriction, objection), privacy banner with granular cookie controls, and complete data processing transparency. System now fully compliant with UK Data Protection Act 2018 and EU GDPR regulations.

**Domain Migration (August 27, 2025)**: Updated platform to operate under new primary domain islamophobiauk.co.uk with corresponding email address updates throughout all system components including contact forms, privacy notifications, daily reports, and shareable incident URLs. Production URLs now use the new domain while maintaining development environment compatibility.

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend Architecture
- **Web Framework**: React 18 with TypeScript
- **Mobile Framework**: React Native with Expo for iOS/Android apps
- **Routing**: Wouter for client-side routing (web), React Navigation for mobile
- **State Management**: TanStack Query (React Query) for server state
- **UI Components**: Radix UI primitives with shadcn/ui component system (web), native React Native components (mobile)
- **Styling**: Tailwind CSS with CSS variables for theming (web), StyleSheet API (mobile)
- **Maps**: React Leaflet for interactive mapping (web), React Native Maps (mobile)
- **Forms**: React Hook Form with Zod validation (both platforms)

### Backend Architecture
- **Runtime**: Node.js with Express.js
- **Language**: TypeScript with ES modules
- **API Pattern**: RESTful API design
- **Validation**: Zod schemas shared between frontend and backend
- **Error Handling**: Centralized error middleware

### Build System
- **Frontend**: Vite for fast development and optimized builds
- **Backend**: esbuild for production bundling
- **Development**: tsx for TypeScript execution in development

## Security Implementation

### Cybersecurity Measures
- **Security Headers**: Helmet.js with CSP, X-Frame-Options, and other protective headers
- **Rate Limiting**: 100 requests/15min general, 5 submissions/hour for incidents
- **Input Validation**: Multi-layer validation with Express-validator and Zod schemas
- **Attack Prevention**: XSS protection, SQL injection prevention, bot detection
- **Content Security**: Spam filtering, UK geographic boundaries validation
- **Privacy Protection**: Anonymous reporting, secure contact preferences, no public emails
- **Monitoring**: Security event logging and suspicious activity detection

## Key Components

### Mobile Application Structure
- **Native Apps**: iOS and Android apps built with React Native and Expo
- **Navigation**: Stack-based navigation with Map, Report, and Share screens
- **Camera Integration**: Native camera access for incident documentation
- **Location Services**: GPS location detection with UK boundary validation
- **Social Sharing**: Cross-platform sharing to Facebook, Twitter, WhatsApp, TikTok, YouTube
- **App Store Ready**: Configured for deployment to iOS App Store and Google Play Store
- **Permissions**: Camera, location, media library access with proper privacy descriptions

### Data Layer
- **Database**: PostgreSQL (active with seeded data)
- **ORM**: Drizzle ORM with type-safe queries
- **Schema**: Centralized in `shared/schema.ts` for frontend/backend consistency
- **Migrations**: Managed through Drizzle Kit
- **Storage**: DatabaseStorage implementation replacing in-memory storage

### Incident Management
- **Storage Interface**: Abstract `IStorage` interface with in-memory implementation
- **Validation**: Zod schemas for incident data validation
- **Approval System**: Three-state approval process (pending/approved/rejected)
- **Geographic Data**: Latitude/longitude coordinates for mapping

### API Endpoints
- `GET /api/incidents` - Fetch all approved incidents
- `GET /api/incidents/date-range` - Filter incidents by date range
- `GET /api/incidents/severity` - Filter incidents by severity levels
- `POST /api/incidents` - Create new incident report (implied from schema)

### UI Components
- **Map Visualization**: Interactive UK map with incident markers
- **Filtering System**: Date range, severity, and search functionality
- **Report Modal**: Form-based incident reporting interface
- **Responsive Design**: Mobile-first approach with Tailwind

## Data Flow

1. **Incident Reporting**: Users submit incidents through React Hook Form → Zod validation → API endpoint → Storage layer
2. **Data Retrieval**: Frontend queries incidents via TanStack Query → Express API → Storage layer → PostgreSQL
3. **Map Rendering**: Approved incidents displayed as colored markers based on severity
4. **Real-time Updates**: Query invalidation triggers UI updates after mutations

## External Dependencies

### Core Dependencies
- **@neondatabase/serverless**: Serverless PostgreSQL connection
- **@tanstack/react-query**: Server state management
- **react-leaflet**: Map component library (web)
- **react-native-maps**: Native map component (mobile)
- **@radix-ui/***: Unstyled UI primitives (web)
- **drizzle-orm**: Type-safe database ORM
- **expo**: React Native development platform for mobile apps
- **@react-navigation/native**: Navigation library for mobile apps
- **expo-camera**: Native camera access
- **expo-location**: GPS location services
- **react-hook-form**: Form management (both platforms)

### Development Tools
- **@replit/vite-plugin-***: Replit-specific development enhancements
- **tailwindcss**: Utility-first CSS framework
- **typescript**: Type safety across the stack

## Deployment Strategy

### Development
- **Frontend**: Vite dev server with HMR
- **Backend**: tsx with nodemon-like behavior
- **Database**: Environment-based PostgreSQL URL

### Production
- **Build Process**: 
  - Frontend: `vite build` → static assets in `dist/public`
  - Backend: `esbuild` → bundled Node.js application in `dist`
- **Static Serving**: Express serves built frontend assets
- **Environment**: Production mode with optimized builds

### Database Management
- **Schema Sync**: `drizzle-kit push` for schema deployment
- **Connection**: Environment variable `DATABASE_URL` required
- **Serverless Ready**: Configured for Neon PostgreSQL serverless

### Mobile App Deployment
- **iOS App Store**: Configured with bundle identifier, permissions, and app metadata
- **Google Play Store**: Android package configured with proper permissions
- **EAS Build**: Expo Application Services for cloud building and deployment
- **App Store Optimization**: Keywords, descriptions, and screenshots prepared
- **Beta Testing**: TestFlight and Internal Testing configurations available

### Configuration Notes
- Shared TypeScript configuration across client/server/shared/mobile
- Path aliases for clean imports (`@/`, `@shared/`)
- CSS variables for consistent theming (web)
- ESM modules throughout the stack
- React Native StyleSheet API for mobile styling
- Expo configuration for native device permissions
- Cross-platform API service for unified backend communication