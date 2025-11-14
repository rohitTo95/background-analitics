# Background Analytics System

A high-performance, scalable web analytics system built with Node.js, Express, MySQL, and DragonflyDB. This system captures user events asynchronously and provides real-time analytics reporting.

## 📋 Table of Contents

- [Architecture Overview](#architecture-overview)
- [Architecture Decisions](#architecture-decisions)
- [Database Schema](#database-schema)
- [Project Structure](#project-structure)
- [Prerequisites](#prerequisites)
- [Setup Instructions](#setup-instructions)
- [API Documentation](#api-documentation)
- [Testing](#testing)
- [Technology Stack](#technology-stack)
- [Troubleshooting](#troubleshooting)
- [Quick Start](#quick-start)
- [Database Management](#database-management)

---

## 🏗️ Architecture Overview

The system follows a **queue-based asynchronous processing architecture** with three main components:

```
┌─────────────┐      ┌──────────────┐      ┌─────────────┐      ┌──────────┐
│   Client    │─────▶│  Express API │─────▶│  DragonflyDB│─────▶│  Worker  │
│             │      │   (Ingestion)│      │   (Queue)   │      │ Processor│
└─────────────┘      └──────────────┘      └─────────────┘      └─────┬────┘
                              │                                         │
                              │                                         ▼
                              │                                  ┌──────────┐
                              └─────────────────────────────────▶│  MySQL   │
                                         (Reporting)             │ Database │
                                                                 └──────────┘
```

### Component Flow:

1. **Express API (Ingestion)**: Receives events via POST /event and immediately responds to client
2. **DragonflyDB Queue**: Stores events temporarily in a high-performance queue
3. **Worker Processor**: Asynchronously processes events from the queue and writes to MySQL
4. **MySQL Database**: Stores processed events for analytics queries
5. **Express API (Reporting)**: Serves analytics data via GET /stats

---

## 🎯 Architecture Decisions

### Why Asynchronous Queue Processing?

#### Problem Statement
Web analytics systems receive high volumes of events (page views, clicks, etc.). Processing each event synchronously would:
- Increase API response time
- Block the server during database writes
- Risk losing events if the database is temporarily unavailable
- Poor scalability under high load

#### Solution: Queue-Based Architecture

We implemented **BullMQ** with **DragonflyDB** as the message queue backend for the following reasons:

#### 1. **Fast Response Times**
- The API immediately enqueues events and responds to clients (< 5ms typical)
- Client doesn't wait for database writes
- Better user experience, especially under load

#### 2. **Reliability & Fault Tolerance**
- Events are persisted in the queue before processing
- If the worker crashes, events remain in the queue
- Automatic retry mechanisms for failed jobs
- No data loss during temporary database outages

#### 3. **Scalability**
- Decouple event ingestion from processing
- Can scale workers independently based on queue depth
- Handle traffic spikes without impacting API performance
- Multiple workers can process jobs in parallel

#### 4. **DragonflyDB vs Redis**
We chose DragonflyDB over Redis because:
- **25x faster** than Redis for queue operations
- **Lower memory footprint** (more cost-effective)
- **100% Redis API compatible** (drop-in replacement)
- Better performance under high concurrency
- Modern, efficient architecture

#### 5. **Job Management**
BullMQ provides:
- Job persistence and recovery
- Configurable retry policies
- Job completion/failure tracking
- Automatic cleanup of old jobs
- Priority queues (if needed in future)

### Alternative Approaches Considered

| Approach | Pros | Cons | Why Not Chosen |
|----------|------|------|----------------|
| **Synchronous DB Write** | Simple, immediate consistency | Slow responses, blocks threads | Poor performance under load |
| **Event Streaming (Kafka)** | High throughput, distributed | Complex setup, overkill for this scale | Over-engineered for current needs |
| **Direct Redis Pub/Sub** | Fast, simple | No persistence, can lose messages | Not reliable enough |
| **Database Queue Table** | No extra dependencies | Polling overhead, slower | DragonflyDB is much faster |

---

## 🗄️ Database Schema

### Events Table

The core table storing all user events:

```sql
CREATE TABLE IF NOT EXISTS events (
    id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
    site_id VARCHAR(255) NOT NULL,
    event_type VARCHAR(50) NOT NULL,
    path VARCHAR(1024),
    user_id VARCHAR(255),
    timestamp TIMESTAMP NOT NULL,
    received_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
```

#### Field Descriptions:

| Field | Type | Description | Required |
|-------|------|-------------|----------|
| `id` | CHAR(36) | Unique event identifier (UUID v4) | Auto-generated |
| `site_id` | VARCHAR(255) | Identifier for the website/application | ✅ Yes |
| `event_type` | VARCHAR(50) | Type of event (e.g., 'page_view', 'click') | ✅ Yes |
| `path` | VARCHAR(1024) | URL path where event occurred | Optional |
| `user_id` | VARCHAR(255) | Anonymous or authenticated user identifier | Optional |
| `timestamp` | TIMESTAMP | When the event occurred (client time) | ✅ Yes |
| `received_at` | TIMESTAMP | When the event was received by the system | Auto-generated |

#### Indexing Strategy (Recommended):

```sql
-- For faster queries on /stats endpoint
CREATE INDEX idx_site_date_type ON events(site_id, DATE(timestamp), event_type);

-- For unique user counting
CREATE INDEX idx_site_user ON events(site_id, user_id);

-- For path analysis
CREATE INDEX idx_site_path ON events(site_id, path);
```

### Database Schema Diagram:

```
┌─────────────────────────────────────────────────────┐
│                    EVENTS TABLE                      │
├──────────────┬────────────────┬────────────────────┤
│ Field        │ Type           │ Constraints        │
├──────────────┼────────────────┼────────────────────┤
│ id           │ CHAR(36)       │ PRIMARY KEY        │
│ site_id      │ VARCHAR(255)   │ NOT NULL, INDEXED  │
│ event_type   │ VARCHAR(50)    │ NOT NULL, INDEXED  │
│ path         │ VARCHAR(1024)  │ NULLABLE, INDEXED  │
│ user_id      │ VARCHAR(255)   │ NULLABLE, INDEXED  │
│ timestamp    │ TIMESTAMP      │ NOT NULL, INDEXED  │
│ received_at  │ TIMESTAMP      │ DEFAULT NOW()      │
└──────────────┴────────────────┴────────────────────┘
```

---

## 📁 Project Structure

```
background-analitics/
├── server.js                    # Express API server (ingestion & reporting)
├── package.json                 # Node.js dependencies and scripts
├── docker-compose.yml           # MySQL & DragonflyDB containers
├── .env                         # Environment configuration
├── README.md                    # This file
│
├── database/
│   └── events.sql              # Database schema definition
│
├── services/
│   ├── processor/
│   │   └── worker.js           # BullMQ worker for event processing
│   │
│   └── reporting/
│       └── index.js            # Analytics report generation logic
│
└── utils/
    └── sqldb_connector.js      # MySQL connection utilities
```

---

## ✅ Prerequisites

Before setting up the project, ensure you have:

- **Node.js** >= 18.x ([Download](https://nodejs.org/))
- **npm** >= 9.x (comes with Node.js)
- **Docker** >= 20.x ([Download](https://www.docker.com/))
- **Docker Compose** >= 2.x (comes with Docker Desktop)

Verify installations:
```bash
node --version
npm --version
docker --version
docker-compose --version
```

---

## 🚀 Setup Instructions

Follow these step-by-step instructions to set up and run the entire system:

### Step 1: Clone and Navigate to Project

```bash
cd /home/zxeon/Documents/Project/background-analitics
```

### Step 2: Install Node.js Dependencies

```bash
npm install
```

This installs:
- `express` - Web framework
- `bullmq` - Queue management
- `mysql2` - MySQL driver
- `dotenv` - Environment variables
- `uuid` - Unique ID generation
- `concurrently` - Run multiple processes

### Step 3: Configure Environment Variables

Create or verify your `.env` file:

```bash
cat > .env << 'EOF'
# Database Configuration
DB_HOST=localhost
DB_USER=analytics_user
DB_PASSWORD=analytics_pass
DB_NAME=analytics
DB_PORT=3306

# DragonflyDB Configuration
DRAGONFLY_HOST=localhost
DRAGONFLY_PORT=6379
DRAGONFLY_URL=redis://localhost:6379

# API Configuration
PORT=3000
EOF
```

> **Note**: The credentials above match the `docker-compose.yml` configuration.

### Step 4: Start MySQL and DragonflyDB (with Auto-Initialization)

Start the database and queue services using Docker Compose. **The MySQL database and tables will be created automatically!**

```bash
docker compose up -d
```

This single command:
- Starts **MySQL** on port `3306`
- Starts **DragonflyDB** on port `6379`
- **Automatically creates** the `analytics` database
- **Automatically creates** the `events` table with indexes
- Runs the initialization script from `database/events.sql`

> **Note**: The database initialization only happens on the **first run**. If you need to reset the database, see the "Database Reset" section below.

Verify services are running and healthy:

```bash
docker compose ps
```

Expected output:
```
NAME                 IMAGE                                      STATUS
dragonfly-instance   docker.dragonflydb.io/dragonflydb/...     Up (healthy)
mysql-instance       mysql:8.0                                  Up (healthy)
```

Wait for both services to show `(healthy)` status (usually takes 10-20 seconds).

### Step 5: Verify Database Setup (Optional)

Check that the database and table were created automatically:

```bash
# Connect to MySQL
docker compose exec mysql mysql -u analytics_user -panalytics_pass analytics

# Inside MySQL, run:
SHOW TABLES;
DESCRIBE events;
```

You should see the `events` table with all columns and indexes.

Type `exit` to leave the MySQL shell.

### Step 6: Start the Application

Start both the Express API server and the BullMQ worker:

```bash
npm start
```

This runs both processes concurrently:
- **Express API** on `http://localhost:3000`
- **Worker Processor** (background processing)

You should see output similar to:
```
[server] Ingestion API listening 3000
[worker] Job abc-123 completed successfully
```

### Step 7: Verify System is Running

Test the health endpoint:

```bash
curl http://localhost:3000/
```

Expected response:
```
Ingestion API is running
```

---

## 📖 API Documentation

### Base URL
```
http://localhost:3000
```

---

### 1. POST /event - Ingest Analytics Event

Captures user events (page views, clicks, etc.) and enqueues them for processing.

#### Request

**Endpoint**: `POST /event`

**Headers**:
```
Content-Type: application/json
```

**Body** (JSON):
```json
{
  "site_id": "site-abc",           // Required: Site identifier
  "event_type": "page_view",       // Required: Event type
  "path": "/",                     // Optional: URL path
  "user_id": "user79-xyz-789",     // Optional: User identifier
  "timestamp": "2025-11-15T10:30:00Z"  // Optional: Event timestamp (ISO 8601)
}
```

#### Field Specifications

| Field | Type | Required | Description | Example |
|-------|------|----------|-------------|---------|
| `site_id` | string | ✅ Yes | Unique identifier for your website/app | `"site-abc"`, `"myapp-prod"` |
| `event_type` | string | ✅ Yes | Type of event being tracked | `"page_view"`, `"click"`, `"signup"` |
| `path` | string | No | URL path where event occurred | `"/"`, `"/pricing"`, `"/blog/post-1"` |
| `user_id` | string | No | Anonymous or authenticated user ID | `"user123"`, `"anonymous-xyz"` |
| `timestamp` | string | No | When event occurred (ISO 8601) | `"2025-11-15T10:30:00Z"` |

> **Note**: If `timestamp` is not provided, the server will use the current time.

#### Response

**Success** (200 OK):
```json
{
  "status": "success"
}
```

**Error** (400 Bad Request):
```json
{
  "error": "site_id required"
}
```
or
```json
{
  "error": "event_type required"
}
```

**Error** (500 Internal Server Error):
```json
{
  "error": "failed to enqueue"
}
```

#### Example cURL Commands

**Basic page view**:
```bash
curl -X POST http://localhost:3000/event \
  -H "Content-Type: application/json" \
  -d '{
    "site_id": "site-abc",
    "event_type": "page_view",
    "path": "/"
  }'
```

**Page view with user tracking**:
```bash
curl -X POST http://localhost:3000/event \
  -H "Content-Type: application/json" \
  -d '{
    "site_id": "site-abc",
    "event_type": "page_view",
    "path": "/pricing",
    "user_id": "user79-xyz-789",
    "timestamp": "2025-11-15T10:30:00Z"
  }'
```

**Button click event**:
```bash
curl -X POST http://localhost:3000/event \
  -H "Content-Type: application/json" \
  -d '{
    "site_id": "my-saas-app",
    "event_type": "button_click",
    "path": "/dashboard",
    "user_id": "user-456"
  }'
```

---

### 2. GET /stats - Retrieve Analytics Report

Generates analytics reports for a specific site, optionally filtered by date.

#### Request

**Endpoint**: `GET /stats`

**Query Parameters**:

| Parameter | Type | Required | Description | Example |
|-----------|------|----------|-------------|---------|
| `site_id` | string | ✅ Yes | Site identifier to get stats for | `site-abc` |
| `date` | string | No | Specific date (YYYY-MM-DD) | `2025-11-15` |

#### Response

**Success** (200 OK):

**With date filter** (specific day analytics):
```json
{
  "site_id": "site-abc",
  "date": "2025-11-15",
  "total_views": 8,
  "unique_users": 2,
  "top_paths": [
    {
      "path": "/pricing",
      "views": 6
    },
    {
      "path": "/",
      "views": 2
    }
  ]
}
```

**Without date filter** (lifetime analytics):
```json
{
  "site_id": "site-abc",
  "date": null,
  "total_views": 1543,
  "unique_users": 287,
  "top_paths": [
    {
      "path": "/",
      "views": 523
    },
    {
      "path": "/pricing",
      "views": 412
    },
    {
      "path": "/blog",
      "views": 301
    }
  ]
}
```

#### Response Fields

| Field | Type | Description |
|-------|------|-------------|
| `site_id` | string | The requested site identifier |
| `date` | string \| null | Date filter applied (null = lifetime stats) |
| `total_views` | number | Total page view events |
| `unique_users` | number | Count of distinct user IDs |
| `top_paths` | array | Top 3 most visited paths with view counts |

**Error** (400 Bad Request):
```json
{
  "error": "site_id is required"
}
```

**Error** (500 Internal Server Error):
```json
{
  "error": "failed to generate report",
  "message": "Connection to database failed"
}
```

#### Example cURL Commands

**Get lifetime analytics**:
```bash
curl "http://localhost:3000/stats?site_id=site-abc"
```

**Get analytics for specific date**:
```bash
curl "http://localhost:3000/stats?site_id=site-abc&date=2025-11-15"
```

**Get analytics for different site**:
```bash
curl "http://localhost:3000/stats?site_id=my-saas-app&date=2025-11-14"
```

---

## 🧪 Testing

### Complete Test Workflow

Here's a complete workflow to test the entire system:

#### 1. Send Test Events

```bash
# Event 1: Home page view
curl -X POST http://localhost:3000/event \
  -H "Content-Type: application/json" \
  -d '{
    "site_id": "site-abc",
    "event_type": "page_view",
    "path": "/",
    "user_id": "user-123",
    "timestamp": "2025-11-15T10:00:00Z"
  }'

# Event 2: Pricing page view (same user)
curl -X POST http://localhost:3000/event \
  -H "Content-Type: application/json" \
  -d '{
    "site_id": "site-abc",
    "event_type": "page_view",
    "path": "/pricing",
    "user_id": "user-123",
    "timestamp": "2025-11-15T10:05:00Z"
  }'

# Event 3: Pricing page view (different user)
curl -X POST http://localhost:3000/event \
  -H "Content-Type: application/json" \
  -d '{
    "site_id": "site-abc",
    "event_type": "page_view",
    "path": "/pricing",
    "user_id": "user-456",
    "timestamp": "2025-11-15T10:10:00Z"
  }'

# Event 4: Another pricing view (different user)
curl -X POST http://localhost:3000/event \
  -H "Content-Type: application/json" \
  -d '{
    "site_id": "site-abc",
    "event_type": "page_view",
    "path": "/pricing",
    "user_id": "user-789",
    "timestamp": "2025-11-15T10:15:00Z"
  }'
```

#### 2. Wait for Processing

Wait a few seconds for the worker to process the events (check worker logs).

#### 3. Query Analytics

```bash
# Get stats for today
curl "http://localhost:3000/stats?site_id=site-abc&date=2025-11-15"

# Get lifetime stats
curl "http://localhost:3000/stats?site_id=site-abc"
```

Expected results:
- **total_views**: 4
- **unique_users**: 3 (user-123, user-456, user-789)
- **top_paths**: `/pricing` (3 views), `/` (1 view)

#### 4. Verify in Database

```bash
# Connect to MySQL
docker-compose exec -it mysql mysql -u analytics_user -panalytics_pass analytics

# Query events
SELECT * FROM events WHERE site_id = 'site-abc' ORDER BY timestamp DESC;

# Count total views
SELECT COUNT(*) FROM events WHERE site_id = 'site-abc' AND event_type = 'page_view';

# Count unique users
SELECT COUNT(DISTINCT user_id) FROM events WHERE site_id = 'site-abc';

# Top paths
SELECT path, COUNT(*) as views FROM events 
WHERE site_id = 'site-abc' AND event_type = 'page_view' 
GROUP BY path ORDER BY views DESC LIMIT 3;
```

### Load Testing (Optional)

Generate 1000 events quickly:

```bash
# Simple bash loop
for i in {1..1000}; do
  curl -X POST http://localhost:3000/event \
    -H "Content-Type: application/json" \
    -d "{\"site_id\":\"site-abc\",\"event_type\":\"page_view\",\"path\":\"/page$i\",\"user_id\":\"user-$i\"}" \
    -w "\n" -s > /dev/null
  echo "Sent event $i"
done
```

Monitor the worker processing jobs in real-time.

---

## 🛠️ Troubleshooting

### Common Issues

#### 1. "Connection refused" errors

**Problem**: Cannot connect to MySQL or DragonflyDB

**Solution**:
```bash
# Check if containers are running
docker-compose ps

# Restart containers
docker-compose restart

# Check logs
docker-compose logs mysql
docker-compose logs dragonfly
```

#### 2. Worker not processing jobs

**Problem**: Events are queued but not being processed

**Solution**:
- Check worker logs in the terminal
- Verify DragonflyDB connection
- Restart the worker process

#### 3. Database errors

**Problem**: MySQL errors in worker logs

**Solution**:
```bash
# Verify database exists
docker compose exec mysql mysql -u analytics_user -panalytics_pass -e "SHOW DATABASES;"

# Verify table exists
docker compose exec mysql mysql -u analytics_user -panalytics_pass analytics -e "SHOW TABLES;"
```

#### 4. Need to reset the database

**Problem**: Want to start fresh or database is corrupted

**Solution**:
```bash
# Stop and remove containers with volumes
docker compose down -v

# Start fresh (will auto-initialize database again)
docker compose up -d

# Wait for healthy status
docker compose ps
```

---

## ⚡ Quick Start (TL;DR)

For experienced developers, here's the complete setup in just a few commands:

```bash
# 1. Install dependencies
npm install

# 2. Start infrastructure (database + queue with auto-initialization)
docker compose up -d

# 3. Wait for services to be healthy (~10-20 seconds)
docker compose ps

# 4. Start the application (API + Worker)
npm start

# 5. Test it
curl http://localhost:3000/
```

**That's it!** Your entire analytics system is running with:
- MySQL database (auto-created with schema)
- DragonflyDB queue
- Express API server
- Background worker processor

---

## 🔄 Database Management

### Complete System Reset

Remove everything and start fresh:

```bash
# Stop and remove all containers and data volumes
docker compose down -v

# Start fresh (database will auto-initialize)
docker compose up -d

# Start application
npm start
```

### Reset Only Event Data (Keep Schema)

Clear all events but keep the table structure:

```bash
docker compose exec mysql mysql -u analytics_user -panalytics_pass analytics -e "TRUNCATE TABLE events;"
```

### View Initialization Logs

Check if the database was created successfully:

```bash
# Watch MySQL initialization logs
docker compose logs mysql | grep -i "init"

# Verify schema was created
docker compose exec mysql mysql -u analytics_user -panalytics_pass analytics -e "SHOW TABLES; DESCRIBE events;"
```

### Manual Schema Updates

If you need to modify the schema after initialization:

```bash
# Method 1: Execute SQL directly
docker compose exec mysql mysql -u analytics_user -panalytics_pass analytics -e "ALTER TABLE events ADD COLUMN new_field VARCHAR(255);"

# Method 2: Connect interactively
docker compose exec -it mysql mysql -u analytics_user -panalytics_pass analytics
```

### Backup and Restore

**Backup your data:**
```bash
# Backup all data
docker compose exec mysql mysqldump -u analytics_user -panalytics_pass analytics > backup.sql

# Backup with timestamp
docker compose exec mysql mysqldump -u analytics_user -panalytics_pass analytics > backup_$(date +%Y%m%d_%H%M%S).sql
```

**Restore from backup:**
```bash
# Restore data
docker compose exec -i mysql mysql -u analytics_user -panalytics_pass analytics < backup.sql
```

---

## 📊 Performance Considerations
