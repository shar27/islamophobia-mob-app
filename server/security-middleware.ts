// import rateLimit from 'express-rate-limit';
// import { Request, Response, NextFunction } from 'express';

// // Track failed login attempts per IP
// const loginAttempts = new Map<string, { count: number; lastAttempt: number; locked: boolean }>();
// const LOCKOUT_DURATION = 30 * 60 * 1000; // 30 minutes
// const MAX_ATTEMPTS = 3;
// const ATTEMPT_WINDOW = 15 * 60 * 1000; // 15 minutes

// // Suspicious patterns that indicate bot activity
// const BOT_PATTERNS = [
//   /bot/i,
//   /crawler/i,
//   /spider/i,
//   /scraper/i,
//   /headless/i,
//   /phantom/i,
//   /selenium/i,
//   /automated/i,
//   /python-requests/i,
//   /curl/i,
//   /wget/i,
//   /postman/i
// ];

// // Common attack patterns
// const ATTACK_PATTERNS = [
//   /(\.\.|\.\.\\)/,  // Path traversal
//   /(union|select|insert|delete|update|drop|create|alter)/i, // SQL injection
//   /(<script|javascript:|on\w+\s*=)/i, // XSS
//   /(exec|eval|system|cmd)/i, // Command injection
//   /(\$\{|<%|%7B)/i // Template injection
// ];

// // Rate limiting for admin endpoints
// export const adminRateLimit = rateLimit({
//   windowMs: 15 * 60 * 1000, // 15 minutes
//   max: 5, // Only 5 requests per window
//   message: {
//     error: 'Too many admin requests from this IP, please try again later.',
//     retryAfter: '15 minutes'
//   },
//   standardHeaders: true,
//   legacyHeaders: false,
//   skip: (req: Request) => {
//     // Skip rate limiting for local development
//     return req.ip === '127.0.0.1' || req.ip === '::1';
//   }
// });

// // Stricter rate limiting for login attempts
// export const loginRateLimit = rateLimit({
//   windowMs: 15 * 60 * 1000, // 15 minutes
//   max: 3, // Only 3 login attempts per window
//   message: {
//     error: 'Too many login attempts from this IP, please try again later.',
//     retryAfter: '15 minutes'
//   },
//   standardHeaders: true,
//   legacyHeaders: false,
//   skipSuccessfulRequests: true
// });

// // Bot detection middleware - only for admin routes
// export const botDetection = (req: Request, res: Response, next: NextFunction) => {
//   // Skip bot detection for development environment and certain IPs
//   const ip = req.ip || 'unknown';
//   if (ip === '127.0.0.1' || ip === '::1' || process.env.NODE_ENV === 'development') {
//     return next();
//   }
  
//   const userAgent = req.get('User-Agent') || '';
  
//   // Only apply to admin routes
//   if (!req.path.startsWith('/api/admin')) {
//     return next();
//   }
  
//   // Check for bot patterns in user agent (but allow development tools)
//   const isBot = BOT_PATTERNS.some(pattern => pattern.test(userAgent)) && 
//                 !userAgent.includes('HeadlessChrome') && 
//                 !userAgent.includes('Chrome');
  
//   if (isBot) {
//     console.log(`[SECURITY] Bot detected from IP ${ip}: ${userAgent}`);
//     return res.status(403).json({ 
//       error: 'Access denied',
//       message: 'Automated access is not permitted'
//     });
//   }
  
//   // Check for missing or suspicious user agent
//   if (!userAgent || userAgent.length < 10) {
//     console.log(`[SECURITY] Suspicious request from IP ${ip}: missing/short user agent`);
//     return res.status(403).json({ 
//       error: 'Access denied',
//       message: 'Invalid client'
//     });
//   }
  
//   next();
// };

// // Attack pattern detection - only for API routes and form submissions
// export const attackDetection = (req: Request, res: Response, next: NextFunction) => {
//   // Skip for development assets and non-API routes
//   if (req.path.startsWith('/src/') || 
//       req.path.startsWith('/node_modules/') || 
//       req.path.startsWith('/@vite/') ||
//       req.path.endsWith('.js') ||
//       req.path.endsWith('.ts') ||
//       req.path.endsWith('.tsx') ||
//       req.path.endsWith('.css') ||
//       req.path.startsWith('/api/auth/') || 
//       process.env.NODE_ENV === 'development') {
//     return next();
//   }
  
//   const ip = req.ip || 'unknown';
//   const url = req.originalUrl;
  
//   // Only check body content for POST/PUT/PATCH requests
//   let content = url;
//   if (req.method === 'POST' || req.method === 'PUT' || req.method === 'PATCH') {
//     const body = JSON.stringify(req.body);
//     const query = JSON.stringify(req.query);
//     content = `${url} ${body} ${query}`;
//   }
  
//   // Check for attack patterns
//   const hasAttackPattern = ATTACK_PATTERNS.some(pattern => pattern.test(content));
  
//   if (hasAttackPattern) {
//     console.log(`[SECURITY] Attack pattern detected from IP ${ip}: ${content}`);
//     return res.status(403).json({ 
//       error: 'Access denied',
//       message: 'Malicious request detected'
//     });
//   }
  
//   next();
// };

// // Brute force protection for login
// export const bruteForceProtection = (req: Request, res: Response, next: NextFunction) => {
//   const ip = req.ip || 'unknown';
//   const now = Date.now();
  
//   // Get or create attempt record for this IP
//   let attempts = loginAttempts.get(ip) || { count: 0, lastAttempt: 0, locked: false };
  
//   // Check if IP is currently locked out
//   if (attempts.locked && (now - attempts.lastAttempt) < LOCKOUT_DURATION) {
//     const remainingTime = Math.ceil((LOCKOUT_DURATION - (now - attempts.lastAttempt)) / 1000 / 60);
//     console.log(`[SECURITY] IP ${ip} is locked out for ${remainingTime} more minutes`);
//     return res.status(429).json({
//       error: 'Account temporarily locked',
//       message: `Too many failed attempts. Try again in ${remainingTime} minutes.`,
//       retryAfter: remainingTime * 60
//     });
//   }
  
//   // Reset if lockout period has expired
//   if (attempts.locked && (now - attempts.lastAttempt) >= LOCKOUT_DURATION) {
//     attempts = { count: 0, lastAttempt: 0, locked: false };
//   }
  
//   // Reset attempts if outside the attempt window
//   if ((now - attempts.lastAttempt) > ATTEMPT_WINDOW) {
//     attempts.count = 0;
//   }
  
//   // Store the middleware check result for post-login processing
//   (req as any).attemptRecord = attempts;
  
//   next();
// };

// // Helper function to record failed login attempt
// export const recordFailedLogin = (ip: string) => {
//   const now = Date.now();
//   let attempts = loginAttempts.get(ip) || { count: 0, lastAttempt: 0, locked: false };
  
//   attempts.count++;
//   attempts.lastAttempt = now;
  
//   // Lock account if max attempts reached
//   if (attempts.count >= MAX_ATTEMPTS) {
//     attempts.locked = true;
//     console.log(`[SECURITY] IP ${ip} locked out after ${attempts.count} failed attempts`);
//   }
  
//   loginAttempts.set(ip, attempts);
// };

// // Helper function to record successful login
// export const recordSuccessfulLogin = (ip: string) => {
//   // Clear failed attempts on successful login
//   loginAttempts.delete(ip);
//   console.log(`[SECURITY] Successful login from IP ${ip}`);
// };

// // Security headers middleware
// // Security headers middleware
// // Security headers middleware
// export const securityHeaders = (req: Request, res: Response, next: NextFunction) => {
//   res.setHeader("X-Frame-Options", "DENY");
//   res.setHeader("X-Content-Type-Options", "nosniff");
//   res.setHeader("X-XSS-Protection", "1; mode=block");
//   res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");

//  const csp = [
//   "default-src 'self'",
//   "script-src 'self' 'unsafe-inline'",
//   "style-src 'self' 'unsafe-inline'",
//   "img-src 'self' data: blob: https:",
//   "media-src 'self' blob: https://*.blob.core.windows.net",
//   "connect-src 'self' https: ws:",
//   "font-src 'self' data:",
//   "frame-src 'self' https://www.youtube.com https://youtube.com https://*.blob.core.windows.net",
//   "frame-ancestors 'none'"
// ].join("; ");


//   res.setHeader("Content-Security-Policy", csp);
//   next();
// };




// // Cleanup old login attempts periodically
// setInterval(() => {
//   const now = Date.now();
//   const entriesToDelete: string[] = [];
  
//   loginAttempts.forEach((attempts, ip) => {
//     // Remove entries older than 24 hours
//     if (now - attempts.lastAttempt > 24 * 60 * 60 * 1000) {
//       entriesToDelete.push(ip);
//     }
//   });
  
//   entriesToDelete.forEach(ip => loginAttempts.delete(ip));
// }, 60 * 60 * 1000); // Run every hour