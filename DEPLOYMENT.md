# Deployment Guide

This guide covers various deployment options for the VA Stack privacy layer application.

## Table of Contents

- [Prerequisites](#prerequisites)
- [Netlify Deployment](#netlify-deployment)
- [Docker Deployment](#docker-deployment)
- [Manual Deployment](#manual-deployment)
- [Environment Variables](#environment-variables)
- [Post-Deployment](#post-deployment)

## Prerequisites

- Node.js 20+
- npm or yarn
- Git

## Netlify Deployment

### Option 1: Netlify CLI

```bash
# Install Netlify CLI
npm install -g netlify-cli

# Login to Netlify
netlify login

# Deploy
cd privacy-layer
netlify deploy --prod
```

### Option 2: Git Integration

1. Push your code to GitHub/GitLab/Bitbucket
2. Go to [Netlify](https://app.netlify.com)
3. Click "New site from Git"
4. Connect your repository
5. Configure build settings:
   - **Build command:** `npm run build`
   - **Publish directory:** `dist`
   - **Node version:** 20
6. Click "Deploy site"

### Option 3: GitHub Actions (Automated)

The repository includes a GitHub Actions workflow (`.github/workflows/deploy.yml`) that automatically deploys to Netlify on every push to `main`.

**Setup:**
1. Get your Netlify Auth Token from [Netlify User Settings](https://app.netlify.com/user/applications#personal-access-tokens)
2. Get your Netlify Site ID from Site Settings → General → Site details
3. Add secrets to your GitHub repository:
   - `NETLIFY_AUTH_TOKEN`
   - `NETLIFY_SITE_ID`
4. Push to `main` branch

## Docker Deployment

### Build and Run Locally

```bash
# Build the Docker image
docker build -t privacy-layer .

# Run the container
docker run -p 3000:80 privacy-layer

# Access at http://localhost:3000
```

### Using Docker Compose

```bash
# Start the application
docker-compose up -d

# View logs
docker-compose logs -f

# Stop the application
docker-compose down
```

### Deploy to Docker Hub

```bash
# Tag the image
docker tag privacy-layer your-username/privacy-layer:latest

# Push to Docker Hub
docker push your-username/privacy-layer:latest
```

### Deploy to Cloud Platforms

#### AWS ECS
```bash
# Push to ECR
aws ecr get-login-password --region us-east-1 | docker login --username AWS --password-stdin <account-id>.dkr.ecr.us-east-1.amazonaws.com
docker tag privacy-layer:latest <account-id>.dkr.ecr.us-east-1.amazonaws.com/privacy-layer:latest
docker push <account-id>.dkr.ecr.us-east-1.amazonaws.com/privacy-layer:latest

# Create ECS task definition and service
# (Use AWS Console or CLI)
```

#### Google Cloud Run
```bash
# Build and push to GCR
gcloud builds submit --tag gcr.io/PROJECT-ID/privacy-layer

# Deploy to Cloud Run
gcloud run deploy privacy-layer \
  --image gcr.io/PROJECT-ID/privacy-layer \
  --platform managed \
  --region us-central1 \
  --allow-unauthenticated
```

#### Azure Container Instances
```bash
# Push to ACR
az acr build --registry <registry-name> --image privacy-layer:latest .

# Deploy to ACI
az container create \
  --resource-group myResourceGroup \
  --name privacy-layer \
  --image <registry-name>.azurecr.io/privacy-layer:latest \
  --dns-name-label privacy-layer \
  --ports 80
```

## Manual Deployment

### Build Locally

```bash
# Install dependencies
npm install

# Build for production
npm run build

# Output will be in ./dist directory
```

### Deploy to Static Hosting

#### Vercel
```bash
# Install Vercel CLI
npm install -g vercel

# Deploy
vercel --prod
```

#### GitHub Pages
```bash
# Build
npm run build

# Deploy to gh-pages branch
npx gh-pages -d dist
```

#### AWS S3 + CloudFront
```bash
# Build
npm run build

# Upload to S3
aws s3 sync dist/ s3://your-bucket-name --delete

# Invalidate CloudFront cache
aws cloudfront create-invalidation --distribution-id YOUR_DIST_ID --paths "/*"
```

#### Nginx
```bash
# Build
npm run build

# Copy files to nginx directory
sudo cp -r dist/* /var/www/html/

# Copy nginx configuration
sudo cp nginx.conf /etc/nginx/sites-available/privacy-layer
sudo ln -s /etc/nginx/sites-available/privacy-layer /etc/nginx/sites-enabled/

# Test and reload nginx
sudo nginx -t
sudo systemctl reload nginx
```

## Environment Variables

Create a `.env.local` file for local development:

```bash
# Copy example file
cp .env.example .env.local

# Edit with your values
nano .env.local
```

### Available Variables

```bash
# Analytics (optional)
NEXT_PUBLIC_ENABLE_ANALYTICS=false

# Feature Flags
NEXT_PUBLIC_ENABLE_WATERMARKING=true
NEXT_PUBLIC_ENABLE_SYNTHETIC_SUBSTITUTION=true

# Rate Limiting
NEXT_PUBLIC_RATE_LIMIT_RPM=10

# API Keys (for production integrations)
# OPENAI_API_KEY=your-key
# ANTHROPIC_API_KEY=your-key
```

### Setting Environment Variables

#### Netlify
1. Go to Site Settings → Build & deploy → Environment
2. Add environment variables
3. Redeploy

#### Docker
```bash
# Pass via command line
docker run -e NEXT_PUBLIC_ENABLE_ANALYTICS=true -p 3000:80 privacy-layer

# Or use .env file
docker run --env-file .env.local -p 3000:80 privacy-layer
```

#### Vercel
```bash
# Via CLI
vercel env add NEXT_PUBLIC_ENABLE_ANALYTICS

# Or in Vercel Dashboard
# Settings → Environment Variables
```

## Post-Deployment

### Verify Deployment

1. **Health Check**
   ```bash
   curl https://your-domain.com/health
   # Should return: healthy
   ```

2. **Test Main Page**
   ```bash
   curl https://your-domain.com/
   # Should return HTML
   ```

3. **Check Security Headers**
   ```bash
   curl -I https://your-domain.com/
   # Verify X-Frame-Options, CSP, etc.
   ```

### Performance Optimization

1. **Enable CDN** (if not using Netlify/Vercel)
   - CloudFlare
   - AWS CloudFront
   - Fastly

2. **Enable Compression**
   - Gzip/Brotli compression
   - Already configured in nginx.conf

3. **Monitor Performance**
   - Google PageSpeed Insights
   - WebPageTest
   - Lighthouse

### Security Checklist

- [ ] HTTPS enabled
- [ ] Security headers configured
- [ ] CSP policy in place
- [ ] Rate limiting enabled (if backend added)
- [ ] Environment variables secured
- [ ] No secrets in code
- [ ] Regular dependency updates

### Monitoring

#### Set up monitoring (optional)

1. **Uptime Monitoring**
   - UptimeRobot
   - Pingdom
   - StatusCake

2. **Error Tracking**
   - Sentry
   - Rollbar
   - Bugsnag

3. **Analytics**
   - Plausible (privacy-respecting)
   - Fathom
   - Simple Analytics

### Backup

```bash
# Backup build artifacts
tar -czf privacy-layer-backup-$(date +%Y%m%d).tar.gz dist/

# Backup source code (if not in Git)
tar -czf privacy-layer-source-$(date +%Y%m%d).tar.gz \
  --exclude=node_modules \
  --exclude=.next \
  --exclude=dist \
  .
```

### Rollback

#### Netlify
```bash
# List deployments
netlify deploy:list

# Restore previous deployment
netlify deploy:restore <deploy-id>
```

#### Docker
```bash
# Pull previous version
docker pull your-username/privacy-layer:previous-tag

# Run previous version
docker run -p 3000:80 your-username/privacy-layer:previous-tag
```

## Troubleshooting

### Build Fails

```bash
# Clear cache and rebuild
rm -rf node_modules .next dist
npm install
npm run build
```

### Port Already in Use

```bash
# Find process using port 3000
lsof -i :3000

# Kill process
kill -9 <PID>
```

### Docker Issues

```bash
# View logs
docker logs <container-id>

# Enter container
docker exec -it <container-id> sh

# Check nginx config
docker exec <container-id> nginx -t
```

### Deployment Fails

1. Check build logs
2. Verify environment variables
3. Check Node version (should be 20)
4. Verify build command and publish directory
5. Check for TypeScript errors

## Support

For deployment issues:
- Check [GitHub Issues](https://github.com/your-repo/issues)
- Review [Documentation](README.md)
- Contact support: [your-email@example.com]

---

**Last Updated:** May 2026
