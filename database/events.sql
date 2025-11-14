-- MySQL initialization script
-- This file is automatically executed when the MySQL container first starts
-- It creates the database, events table, and recommended indexes

-- Ensure database exists (MYSQL_DATABASE env var should handle this, but just in case)
CREATE DATABASE IF NOT EXISTS analytics;
USE analytics;

CREATE TABLE IF NOT EXISTS events (
    id CHAR(36) PRIMARY KEY DEFAULT (UUID()),
    site_id VARCHAR(255) NOT NULL,
    event_type VARCHAR(50) NOT NULL,
    path VARCHAR(1024),
    user_id VARCHAR(255),
    timestamp TIMESTAMP NOT NULL,
    received_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Create indexes for better query performance
CREATE INDEX IF NOT EXISTS idx_site_date_type ON events(site_id, event_type, timestamp);
CREATE INDEX IF NOT EXISTS idx_site_user ON events(site_id, user_id);
CREATE INDEX IF NOT EXISTS idx_site_path ON events(site_id, path(255));
