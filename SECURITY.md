# Security Implementation

## Overview
This application implements comprehensive cybersecurity measures to protect user data and prevent malicious activities.

## Security Measures Implemented

### 1. HTTP Security Headers
- **Helmet.js**: Comprehensive security headers including CSP, HSTS, X-Frame-Options
- **Content Security Policy**: Strict CSP preventing XSS attacks
- **X-Content-Type-Options**: Prevents MIME type sniffing
- **X-Frame-Options**: Prevents clickjacking attacks

### 2. Rate Limiting
- **General API**: 100 requests per 15 minutes per IP
- **Incident Submissions**: 5 submissions per hour per IP
- **Trust Proxy**: Properly configured for deployment environments

### 3. Input Validation & Sanitization
- **Multi-layer validation**: Express-validator + Zod schema validation
- **Input sanitization**: HTML entity encoding, script tag removal
- **Geographic validation**: Coordinates must be within UK boundaries
- **Content filtering**: Automatic spam/abuse detection patterns

### 4. Data Protection
- **Email validation**: Proper email format and normalization
- **Contact preferences**: User-controlled opt-in for communication
- **Data minimization**: Only essential incident data is stored
- **Secure database**: PostgreSQL with parameterized queries (via Drizzle ORM)

### 5. Attack Prevention
- **SQL Injection**: Prevented via ORM and parameterized queries
- **XSS Prevention**: Input sanitization and CSP headers
- **CSRF Protection**: State validation and secure headers
- **Bot Detection**: User-agent analysis and suspicious activity logging

### 6. Logging & Monitoring
- **Security event logging**: All suspicious activities are logged
- **IP tracking**: Source IP monitoring for rate limiting
- **Error handling**: Secure error messages without information disclosure

### 7. Content Security
- **Spam detection**: Pattern matching for common spam content
- **Geographic boundaries**: UK-only coordinate validation
- **File size limits**: Restricted request body sizes
- **Content moderation**: All submissions require approval before publication

## Environment Security
- **Database**: Secure PostgreSQL connection with environment variables
- **API Keys**: Secure storage of sensitive configuration
- **Trust Proxy**: Properly configured for reverse proxy deployment

## Privacy Protection
- **Anonymous reporting**: Users can choose to remain anonymous
- **Email protection**: Contact emails are never displayed publicly
- **Data retention**: Only approved incidents are publicly visible
- **Geographic privacy**: General areas only, no specific addresses required

## Compliance Features
- **Data minimization**: Collects only necessary information
- **User consent**: Clear opt-in for contact preferences
- **Transparency**: Clear privacy notices in the reporting form
- **Right to anonymity**: Full anonymous reporting capability