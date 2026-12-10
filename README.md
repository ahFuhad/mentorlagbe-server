# MentorLagbe — Backend

**Smart Tuition & Mentorship Platform**

MentorLagbe is a full-stack tuition and mentorship platform that connects students with tutors. The backend provides RESTful APIs for authentication, user management, tuition management, applications, bookmarks, and subscription payments.

## Live API

- **Backend API:** To be added after deployment.
- **Frontend Website:** To be added after deployment.

## Technologies Used

- Node.js
- Express.js
- MongoDB
- Better Auth
- Better Auth MongoDB Adapter
- JWT Authentication (jsonwebtoken)
- Google OAuth
- Stripe Checkout
- ImgBB Image Hosting
- dotenv
- CORS

## Core Features

### Authentication and Authorization
- User registration and login.
- Better Auth integration with MongoDB.
- Google OAuth authentication.
- JWT generation and verification.
- Role-based authorization.
- Three user roles: Student, Tutor, and Admin.
- Protected API endpoints.

### User Management
- Retrieve authenticated user profiles.
- Update user information.
- Manage user roles.
- Admin user management.
- Profile image URL storage.

### Tuition Management
- Create tuition posts.
- Retrieve approved and active tuition posts.
- Search tuition posts by title and subject.
- Filter by subject, class, and teaching mode.
- Update and delete tuition posts.
- Approve or reject tuition posts as an administrator.
- Manage tuition availability.

### Application Management
- Students can apply for tuition opportunities.
- Prevent duplicate applications.
- Students can view and cancel pending applications.
- Tutors can view applications for their tuition posts.
- Tutors can accept or reject applications.

### Bookmark Management
- Add and remove bookmarked tuition posts.
- Retrieve student bookmarks.
- Enforce bookmark limits based on subscription plans.

### Payment Integration
- Stripe Checkout integration.
- Student Pro subscription: $10.
- Tutor Pro subscription: $15.
- Payment verification and fulfillment.
- Store successful payment transactions.
- Update user subscription plans.
- Admin transaction management.

## Database Structure

The application uses MongoDB with four main application collections:

| Collection | Purpose |
|---|---|
| `users` | User profiles, roles, and subscription information |
| `tuitions` | Tuition posts and their details |
| `applications` | Student applications and tutor decisions |
| `payments` | Subscription payment records |

Better Auth maintains its authentication data separately from the four application collections.

## Installation and Setup

### 1. Clone the Repository

```bash
git clone https://github.com/ahFuhad/mentorlagbe-server.git
```

### 2. Navigate to the Project

```bash
cd mentorlagbe-server
```

### 3. Install Dependencies

```bash
npm install
```

### 4. Configure Environment Variables

Create a `.env` file in the project root:

```env
PORT=5000
CLIENT_URL=http://localhost:3000
API_BASE_URL=http://127.0.0.1:5000

MONGODB_URI=your_mongodb_connection_string
APP_DB_NAME=mentorlagbe
AUTH_DB_NAME=mentorlagbe_auth

BETTER_AUTH_URL=http://localhost:5000
BETTER_AUTH_SECRET=your_better_auth_secret

JWT_SECRET=your_jwt_secret
JWT_EXPIRES_IN=your_jwt_expiration

GOOGLE_CLIENT_ID=your_google_client_id
GOOGLE_CLIENT_SECRET=your_google_client_secret

STRIPE_SECRET_KEY=your_stripe_secret_key
STRIPE_WEBHOOK_SECRET=your_stripe_webhook_secret
STRIPE_CURRENCY=usd

IMGBB_API_KEY=your_imgbb_api_key
```

Replace the example values with your actual credentials. Never commit your `.env` file or expose secret keys publicly.

### 5. Start the Development Server

```bash
npm run dev
```

The API will run at:

`http://localhost:5000`

### 6. Seed Demo Tuition Data

```bash
npm run seed
```

### 7. Run API Tests

```bash
npm run test:api
```

## Available Scripts

| Command | Description |
|---|---|
| `npm run dev` | Start the development server |
| `npm start` | Start the production server |
| `npm run seed` | Insert demo tuition data |
| `npm run promote-admin` | Promote an existing user to admin |
| `npm run test:api` | Run API smoke tests |

## API Overview

The backend provides API endpoints for:

- Authentication and user profiles.
- Tuition creation, browsing, updating, and moderation.
- Student applications and tutor applicant management.
- Student bookmarks.
- Dashboard statistics.
- Stripe checkout and payment verification.
- Admin user and transaction management.

## Project Purpose

MentorLagbe provides a centralized platform for students and tutors to connect, manage tuition opportunities, and access subscription-based features through a secure, role-based system.