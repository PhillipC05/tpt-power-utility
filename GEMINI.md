# Project Overview

This is a full-stack power utility management system designed for managing and monitoring power infrastructure.

**Main Technologies:**

*   **Backend:** Node.js, Express, TypeScript
*   **Frontend:** React, TypeScript, Material-UI
*   **Database:** PostgreSQL
*   **Real-time Communication:** Socket.IO
*   **Containerization:** Docker

**Architecture:**

The project is a monorepo with a `backend` and a `frontend` directory.

*   The backend is a Node.js/Express application written in TypeScript that serves a REST API and communicates with the frontend using Socket.IO for real-time updates.
*   The frontend is a React application written in TypeScript that consumes the backend API and provides a user interface for interacting with the system.
*   The database is PostgreSQL, and the schema is defined in `backend/database/schema.sql`.
*   The entire application can be run using Docker Compose for a streamlined development and deployment experience.

# Building and Running

## Docker (Recommended)

1.  **Build and run the application:**
    ```bash
    docker-compose up --build
    ```

2.  **Access the application:**
    *   Frontend: `http://localhost:3000`
    *   Backend API: `http://localhost:5000`

## Local Development (Without Docker)

### Backend

1.  **Navigate to the backend directory:**
    ```bash
    cd backend
    ```

2.  **Install dependencies:**
    ```bash
    npm install
    ```

3.  **Set up the PostgreSQL database** and update the `.env` file with your database credentials.

4.  **Run database migrations:**
    ```bash
    psql -U your_username -d your_database_name -f database/schema.sql
    ```

5.  **Start the development server:**
    ```bash
    npm run dev
    ```

### Frontend

1.  **Navigate to the frontend directory:**
    ```bash
    cd frontend
    ```

2.  **Install dependencies:**
    ```bash
    npm install
    ```

3.  **Start the development server:**
    ```bash
    npm run dev
    ```

# Development Conventions

*   **Code Style:** The project uses Prettier for code formatting. It is recommended to set up your editor to format on save.
*   **Testing:**
    *   The frontend uses `vitest` for testing. Run tests with `npm test`.
    *   The backend currently does not have a test suite configured.
*   **Commits:** Conventional Commits are recommended for commit messages.
