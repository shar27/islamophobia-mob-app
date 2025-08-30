# Islamophobia Tracker - Deployment Setup Guide

## Quick Overview
This is a comprehensive UK-based platform for documenting and combating Islamophobia through incident reporting, interactive mapping, and real-time sentiment monitoring.

## Tech Stack
- **Frontend**: React + TypeScript + Tailwind CSS
- **Backend**: Node.js + Express
- **Database**: PostgreSQL (Neon serverless)
- **Build**: Vite + esbuild
- **Features**: Real-time sentiment monitoring, interactive maps, admin approval workflow

---

## Step 1: Prerequisites

### Required Software
1. **Node.js 20+** - Download from nodejs.org
2. **Git** - For cloning the repository
3. **Code Editor** - VS Code recommended

### Required Accounts
1. **Database**: Neon PostgreSQL account (neon.tech) - Free tier available
2. **Optional**: SendGrid account for email notifications
3. **Optional**: Anthropic/OpenAI account for AI features

---

## Step 2: Download and Setup

### Clone Repository
```bash
git clone https://github.com/shar27/Islamophobia--watch.git
cd Islamophobia--watch
```

### Install Dependencies
```bash
npm install
```

---

## Step 3: Database Setup

### Create Neon Database
1. Go to neon.tech and create free account
2. Create new project called "islamophobia-tracker"
3. Copy the connection string (looks like: postgresql://username:password@host/database)

### Environment Configuration
Create `.env` file in project root:
```env
DATABASE_URL=your_neon_connection_string_here
NODE_ENV=development
```

### Initialize Database Schema
```bash
npm run db:push
```

---

## Step 4: Populate Database with Real Data

### Add Verified Incidents
The database needs to be populated with verified incident data. Run this SQL in your database:

1. Connect to your Neon database via their web console
2. Copy and paste the contents of `production-data-sync.sql`
3. Execute the SQL script
4. Verify data: `SELECT COUNT(*) FROM incidents;` should return 29

---

## Step 5: Development Testing

### Start Development Server
```bash
npm run dev
```

### Verify Setup
1. Open http://localhost:5000
2. Check "Local Reports" shows 29 (not 0)
3. Test incident map displays markers
4. Verify API endpoints work: http://localhost:5000/api/incidents

---

## Step 6: Production Build

### Build Application
```bash
npm run build
```

### Test Production Build
```bash
npm run start
```
- Application should run on production mode
- All features should work identically to development

---

## Step 7: Deploy to Your Platform

### Option A: Traditional Hosting (VPS/DigitalOcean/AWS)

1. **Upload Files**:
   - Copy entire project to server
   - Install Node.js 20+ on server
   - Run `npm install --production`

2. **Environment Variables**:
   ```bash
   export DATABASE_URL="your_neon_connection_string"
   export NODE_ENV="production"
   export PORT="80"
   ```

3. **Start Application**:
   ```bash
   npm run build
   npm run start
   ```

4. **Process Manager** (recommended):
   ```bash
   npm install -g pm2
   pm2 start dist/index.js --name islamophobia-tracker
   pm2 startup
   pm2 save
   ```

### Option B: Vercel Deployment

1. **Install Vercel CLI**:
   ```bash
   npm install -g vercel
   ```

2. **Configure vercel.json**:
   ```json
   {
     "version": 2,
     "builds": [
       { "src": "dist/index.js", "use": "@vercel/node" }
     ],
     "routes": [
       { "src": "/(.*)", "dest": "/dist/index.js" }
     ]
   }
   ```

3. **Deploy**:
   ```bash
   npm run build
   vercel --prod
   ```

### Option C: Railway Deployment

1. **Connect GitHub**: Link your repository to Railway
2. **Add Environment Variables** in Railway dashboard:
   - `DATABASE_URL`: Your Neon connection string
   - `NODE_ENV`: production
3. **Deploy**: Railway auto-deploys from GitHub

---

## Step 8: Optional Features Setup

### Email Notifications (SendGrid)
1. Create SendGrid account
2. Add to `.env`:
   ```env
   SENDGRID_API_KEY=your_sendgrid_key
   FROM_EMAIL=noreply@yourdomain.com
   ```

### AI Features (Anthropic/OpenAI)
1. Get API key from Anthropic or OpenAI
2. Add to `.env`:
   ```env
   ANTHROPIC_API_KEY=your_anthropic_key
   # OR
   OPENAI_API_KEY=your_openai_key
   ```

---

## Step 9: Domain and SSL

### Custom Domain
1. Point your domain to your server IP
2. Update environment variable:
   ```env
   DOMAIN=yourdomain.com
   ```

### SSL Certificate (if using VPS)
```bash
# Install certbot
sudo apt install certbot python3-certbot-nginx

# Get certificate
sudo certbot --nginx -d yourdomain.com
```

---

## Step 10: Verify Deployment

### Check Application
- Visit your domain
- Verify "Local Reports: 29" displays
- Test incident reporting form
- Check interactive map loads
- Verify sentiment monitoring panel

### Monitor Logs
```bash
# If using pm2
pm2 logs islamophobia-tracker

# If using manual deployment
tail -f /var/log/your-app.log
```

---

## Troubleshooting

### Database Connection Issues
- Verify DATABASE_URL is correct
- Check Neon database is active
- Ensure firewall allows database connections

### Application Won't Start
- Check Node.js version (needs 20+)
- Verify all dependencies installed: `npm install`
- Check port availability: `netstat -tulpn | grep :80`

### Missing Data
- Verify incidents loaded: Connect to database and run `SELECT COUNT(*) FROM incidents;`
- Should return 29 incidents
- If 0, re-run the SQL script from `production-data-sync.sql`

### Performance Issues
- Enable caching in production
- Optimize database queries
- Use CDN for static assets

---

## Security Checklist

- [ ] Database connection uses SSL in production
- [ ] Environment variables secured (not in code)
- [ ] Rate limiting enabled (included by default)
- [ ] CORS configured properly
- [ ] Input validation active
- [ ] Regular security updates

---

## Support and Maintenance

### Regular Tasks
1. **Database Backup**: Export data weekly from Neon dashboard
2. **Updates**: Keep dependencies updated with `npm update`
3. **Monitoring**: Check application logs for errors
4. **Performance**: Monitor response times and database usage

### Contact
- Repository: https://github.com/shar27/Islamophobia--watch
- Issues: Report on GitHub Issues page
- Documentation: See README.md for additional details

---

## Architecture Summary

```
Frontend (React) → API Routes (Express) → Database (PostgreSQL)
                                      ↓
                           Sentiment Monitoring (Background)
                                      ↓
                              Real-time Data Collection
```

The application automatically:
- Collects sentiment data every 5 minutes
- Sends daily summary emails
- Monitors for new incidents
- Provides admin approval workflow
- Maintains GDPR compliance

Your platform will be ready for production use with all incident tracking, mapping, and monitoring features fully operational.