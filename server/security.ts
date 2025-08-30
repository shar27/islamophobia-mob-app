import { Request, Response, NextFunction } from "express";

// Additional security utilities

// Sanitize user input to prevent XSS
export function sanitizeInput(input: string): string {
  return input
    .replace(/[<>]/g, '') // Remove angle brackets
    .replace(/javascript:/gi, '') // Remove javascript: protocols
    .replace(/on\w+=/gi, '') // Remove event handlers
    .trim();
}

// Check for suspicious activity patterns
export function detectSuspiciousActivity(req: Request): boolean {
  const userAgent = req.get('User-Agent') || '';
  const ip = req.ip || req.connection.remoteAddress || '';
  
  // Basic bot detection
  const botPatterns = [
    /curl/i,
    /wget/i,
    /python/i,
    /bot/i,
    /crawler/i,
    /spider/i
  ];
  
  // Allow legitimate requests but flag obvious automated tools
  if (botPatterns.some(pattern => pattern.test(userAgent))) {
    console.warn(`Suspicious user agent from ${ip}: ${userAgent}`);
    return true;
  }
  
  return false;
}

// Log security events
export function logSecurityEvent(event: string, details: any, req: Request) {
  const ip = req.ip || req.connection.remoteAddress || 'unknown';
  const userAgent = req.get('User-Agent') || 'unknown';
  
  console.log(`[SECURITY] ${event}`, {
    ip,
    userAgent,
    timestamp: new Date().toISOString(),
    details
  });
}

// Middleware to detect and handle suspicious requests
export function securityMiddleware(req: Request, res: Response, next: NextFunction) {
  // Check for common attack patterns in query parameters and body
  const checkForAttacks = (obj: any): boolean => {
    if (!obj || typeof obj !== 'object') return false;
    
    const attackPatterns = [
      /<script/i,
      /javascript:/i,
      /on\w+=/i,
      /union.*select/i,
      /drop.*table/i,
      /insert.*into/i,
      /delete.*from/i
    ];
    
    const stringified = JSON.stringify(obj).toLowerCase();
    return attackPatterns.some(pattern => pattern.test(stringified));
  };
  
  if (checkForAttacks(req.query) || checkForAttacks(req.body)) {
    logSecurityEvent('ATTACK_ATTEMPT', {
      query: req.query,
      body: req.body,
      path: req.path
    }, req);
    
    return res.status(400).json({ 
      message: "Request contains potentially malicious content" 
    });
  }
  
  next();
}

// Additional headers for security
export function setSecurityHeaders(req: Request, res: Response, next: NextFunction) {
  // Prevent caching of sensitive data
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  
  // Additional security headers
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  
  next();
}