# Society Maintenance Portal

A comprehensive full-stack web application designed to manage residential societies efficiently. Built with modern web technologies, this portal streamlines communication, complaint management, and administration for both residents and society admins.

## Features

*   **Role-Based Access Control:** Secure authentication with distinct roles for Admins and Residents.
*   **Notice Board:** 
    *   Admins can post, edit, and pin important notices.
    *   Automated email notifications sent to residents for high-priority announcements.
*   **Complaint Management System:**
    *   Residents can easily log maintenance requests or complaints (Plumbing, Electrical, General, etc.) with image attachments.
    *   Admins can track, update statuses (Open, In Progress, Resolved), and manage all society complaints from a centralized dashboard.
*   **Resident Directory:** Admins can view and manage registered users, including their building and flat details.
*   **Dashboard Analytics:** Quick overview of complaint statistics and system status.

## Tech Stack

*   **Frontend:** React 19, TypeScript, Vite, Tailwind CSS, Lucide React (Icons), Recharts (Analytics)
*   **Backend:** Node.js, Express.js, TypeScript
*   **Database:** PostgreSQL (with `pg` driver)
*   **Authentication:** JSON Web Tokens (JWT), bcryptjs for password hashing
*   **Email Services:** Nodemailer (SMTP/Resend integration)
*   **Build Tool:** esbuild (for backend), Vite (for frontend)

## Environment Variables

To run this project, you will need to add the following environment variables to your `.env` file or environment:

```env
# Server Configuration
PORT=3000
SECRET_KEY="your_jwt_secret_key"
APP_URL="http://localhost:3000"

# PostgreSQL Database Configuration
DATABASE_URL="postgres://user:password@host:port/database"
# Alternatively, provide individual connection parameters:
SQL_HOST="your_db_host"
SQL_USER="your_db_user"
SQL_PASSWORD="your_db_password"
SQL_DB_NAME="your_db_name"

# Email Configuration (for Notices)
GMAIL_USER="your_email@gmail.com"
GMAIL_APP_PASSWORD="your_app_password"
```

## Setup & Installation

1.  **Install Dependencies:**
    ```bash
    npm install
    ```

2.  **Database Setup:**
    The application will automatically attempt to create the necessary tables (`users`, `complaints`, `notices`) upon the first successful connection to the configured PostgreSQL database.

3.  **Development Server:**
    Run the combined frontend (Vite) and backend (Express) server in development mode.
    ```bash
    npm run dev
    ```

4.  **Production Build:**
    Build the React frontend and compile the Express backend into a single executable file.
    ```bash
    npm run build
    ```

5.  **Start Production Server:**
    ```bash
    npm start
    ```

## Default Admin Registration

To create the first admin account, register a new user with the email address configured in the backend (e.g., `dhadiwalsanyam@gmail.com` or `sanyamdhadiwal@gmail.com`). The system will automatically assign the `admin` role to this user during registration.
