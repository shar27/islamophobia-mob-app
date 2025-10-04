import 'dotenv/config'
import express, { type Request, Response, NextFunction } from "express";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { registerRoutes } from "./routes";
import { setupVite, serveStatic, log } from "./vite";
// import { securityMiddleware, setSecurityHeaders } from "./security";
import { scheduler } from "./scheduler";
// import { securityHeaders, botDetection, attackDetection } from "./security-middleware";
import { adminRoutes } from "./admin-routes";
import { geocodeRouter } from "./routes";
import session from "express-session";
import MemoryStore from "memorystore";


const app = express();
app.set('trust proxy', 1);
const MemoryStoreFactory = MemoryStore(session);

app.use(
  session({
    secret: process.env.SESSION_SECRET!, // already defined in your .env
    resave: false,
    saveUninitialized: false,
    store: new MemoryStoreFactory({ checkPeriod: 86400000 }), // clean expired every 24h
    cookie: {
      secure: process.env.NODE_ENV === "production", // true on Azure HTTPS
      httpOnly: true,
      sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
      maxAge: 1000 * 60 * 60 * 24, // 1 day
    },
  })
);

// Trust proxy for rate limiting (needed for azure deployment)


// Security middleware - adjusted for development
app.use(
  helmet({
    contentSecurityPolicy:
      process.env.NODE_ENV === "production"
        ? false
        : {
            directives: {
              defaultSrc: ["'self'"],
              styleSrc: ["'self'", "'unsafe-inline'", "https://unpkg.com"],
              scriptSrc: ["'self'", "'unsafe-inline'", "'unsafe-eval'"],
              imgSrc: [
                "'self'",
                "data:",
                "https://*.tile.openstreetmap.org",
                "https://nominatim.openstreetmap.org",
                "https://*.blob.core.windows.net",
              ],
              connectSrc: [
                "'self'",
                "https://nominatim.openstreetmap.org",
                "https://atlas.microsoft.com",
                 "https://*.blob.core.windows.net",
                "ws:",
                "wss:",
              ],
              fontSrc: ["'self'"],
              objectSrc: ["'none'"],
              mediaSrc: [
                "'self'",
                "blob:",
                "https://*.blob.core.windows.net", // ✅ Azure videos now allowed
              ],
              frameSrc: [
                "'self'",
                 "https://*.blob.core.windows.net",
                "https://www.youtube.com",
                "https://youtube.com",
              ],
            },
          },
    crossOriginEmbedderPolicy: false,
  })
);


// Rate limiting - more permissive for development
const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 1000, // Increased limit for development
  message: "Too many requests from this IP, please try again later.",
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => {
    // Skip rate limiting for static assets and API calls during development
    return req.path.includes('/api/incidents') ||
      req.path.includes('/api/social/status') ||
      req.path.startsWith('/@') ||
      req.path.includes('.css') ||
      req.path.includes('.js');
  }
});

app.use(generalLimiter);

// Additional security middleware
// app.use(setSecurityHeaders);
// app.use(securityMiddleware);
// app.use(securityHeaders);
// Apply attack detection globally but bot detection only for admin routes
// app.use(attackDetection);

app.use(express.json({ limit: '50mb' })); // Reduced limit for security
app.use(express.urlencoded({ extended: false, limit: '50mb' }));

// Serve uploaded files
app.use('/uploads', express.static('uploads'));

app.use((req, res, next) => {
  const start = Date.now();
  const path = req.path;
  let capturedJsonResponse: Record<string, any> | undefined = undefined;

  const originalResJson = res.json;
  res.json = function (bodyJson, ...args) {
    capturedJsonResponse = bodyJson;
    return originalResJson.apply(res, [bodyJson, ...args]);
  };

  res.on("finish", () => {
    const duration = Date.now() - start;
    if (path.startsWith("/api")) {
      let logLine = `${req.method} ${path} ${res.statusCode} in ${duration}ms`;
      if (capturedJsonResponse) {
        logLine += ` :: ${JSON.stringify(capturedJsonResponse)}`;
      }

      if (logLine.length > 80) {
        logLine = logLine.slice(0, 79) + "…";
      }

      log(logLine);
    }
  });

  next();
});

(async () => {
  // Register admin routes with enhanced security
  app.use('/api/admin', adminRoutes);



  const server = await registerRoutes(app);

  app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
    const status = err.status || err.statusCode || 500;
    const message = err.message || "Internal Server Error";

    res.status(status).json({ message });
    throw err;
  });

  // importantly only setup vite in development and after
  // setting up all the other routes so the catch-all route
  // doesn't interfere with the other routes
  if (process.env.NODE_ENV === "development") {
    log("Starting development mode with Vite");
    await setupVite(app, server);
  } else {
    log("Starting production mode with static files");
    log(`API routes registered, serving static files from dist/public`);
    serveStatic(app);
  }

  // ALWAYS serve the app on the port specified in the environment variable PORT
  // Other ports are firewalled. Default to 5000 if not specified.
  // this serves both the API and the client.
  // It is the only port that is not firewalled.
  const port = parseInt(process.env.PORT || '5000', 10);
  // Start social media scraping scheduler
  scheduler.start();

  server.listen({
    port,
    host: "0.0.0.0",
    reusePort: true,
  }, () => {
    log(`serving on port ${port}`);
    log(`Sentiment monitoring enabled - automatic collection every 5 minutes`);
  });

  // Graceful shutdown
  process.on('SIGTERM', () => {
    console.log('SIGTERM received, shutting down gracefully');
    scheduler.stop();
    server.close(() => {
      console.log('Server closed');
      process.exit(0);
    });
  });
})();
