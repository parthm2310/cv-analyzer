# Authentication Setup Guide

This guide will help you set up Google OAuth authentication for the CV Analyzer application.

## Prerequisites

- Google Cloud Console account
- MongoDB running locally or connection string
- Node.js and npm installed

## Backend Setup

### 1. Install Dependencies

```bash
cd backend
npm install
```

### 2. Configure Google OAuth

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Create a new project or select an existing one
3. Enable the Google+ API
4. Go to "Credentials" → "Create Credentials" → "OAuth client ID"
5. Choose "Web application"
6. Add authorized redirect URIs:
   - `http://localhost:5000/api/auth/google/callback` (for development)
   - `https://yourdomain.com/api/auth/google/callback` (for production)
7. Copy the Client ID and Client Secret

### 3. Create Environment File

Create a `.env` file in the `backend` directory:

```env
# Server Configuration
PORT=5000

# MongoDB Configuration
MONGODB_URI=mongodb://localhost:27017/cv-analyzer

# JWT Configuration
JWT_SECRET=your-secret-key-change-in-production-use-random-string
JWT_EXPIRES_IN=7d

# Google OAuth Configuration
GOOGLE_CLIENT_ID=your-google-client-id-here
GOOGLE_CLIENT_SECRET=your-google-client-secret-here
GOOGLE_CALLBACK_URL=http://localhost:5000/api/auth/google/callback

# Frontend URL
FRONTEND_URL=http://localhost:5173

# ML Service (Optional)
ML_SERVICE_URL=http://localhost:8000
```

### 4. Generate JWT Secret

You can generate a secure random string for `JWT_SECRET`:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

## Frontend Setup

### 1. Install Dependencies

```bash
npm install
```

No additional configuration needed for the frontend - it will automatically use the backend API.

## Features

### User Roles

- **User**: Standard user with access to their own resumes and analyses
- **Admin**: Full access to all users, resumes, and analyses

### Authentication Methods

1. **Email/Password Registration**: Users can create accounts with email and password
2. **Google OAuth**: Users can sign in with their Google account
3. **Email/Password Login**: Users can log in with email and password

### Protected Routes

All resume and analysis routes require authentication. Users can only access their own data unless they are admins.

### Admin Features

- View all users in the system
- Update user roles (User ↔ Admin)
- Access all resumes and analyses

## Creating the First Admin User

To create an admin user, you can either:

1. **Via MongoDB directly**:
   ```javascript
   db.users.updateOne(
     { email: "admin@example.com" },
     { $set: { role: "admin" } }
   )
   ```

2. **Via API** (if you already have an admin):
   - Use the admin dashboard at `/admin`
   - Select a user and change their role to "Admin"

## Testing

1. Start the backend:
   ```bash
   cd backend
   npm run dev
   ```

2. Start the frontend:
   ```bash
   npm run dev
   ```

3. Visit `http://localhost:5173`
4. Try registering a new account or signing in with Google

## Troubleshooting

### Google OAuth Not Working

- Ensure the callback URL in Google Cloud Console matches exactly
- Check that `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are set correctly
- Verify the Google+ API is enabled

### JWT Token Errors

- Ensure `JWT_SECRET` is set in the `.env` file
- Check that the token is being sent in the Authorization header
- Verify token expiration settings

### MongoDB Connection Issues

- Ensure MongoDB is running
- Check the `MONGODB_URI` in `.env`
- Verify MongoDB is accessible from your application

## Security Notes

- **Never commit `.env` files to version control**
- Use strong, random strings for `JWT_SECRET`
- In production, use HTTPS for all OAuth callbacks
- Regularly rotate your JWT secret
- Use environment-specific configurations

