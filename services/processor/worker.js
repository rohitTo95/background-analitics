import dotenv from 'dotenv';
dotenv.config();
import { Worker } from 'bullmq';
import { mysql_writer } from '../../utils/sqldb_connector.js';
import { v4 as uuidv4 } from 'uuid';

async function handleJob(job) {
    const e = job.data;
    let timestamp;
    // Convert timestamp to MySQL datetime format
    // From: 2025-11-12T19:30:01Z
    // To: 2025-11-12 19:30:01
    if (e.timestamp) {
    timestamp = new Date(e.timestamp).toISOString().slice(0, 19).replace('T', ' ');
    } else {
    // If no timestamp provided, use current time
    timestamp = new Date().toISOString().slice(0, 19).replace('T', ' ');
    }
    
    const q = `INSERT INTO events (id, site_id, event_type, path, user_id, timestamp) VALUES (?,?,?,?,?,?)`;
    const vals = [uuidv4(), e.site_id, e.event_type, e.path || null, e.user_id || null, timestamp];
    await mysql_writer(q, vals);
}

const worker = new Worker('eventQueue', async (job) => {
    try{
        await handleJob(job);
        return { status: "ok" };
    }
    catch(err){
        console.error('Error processing job:', err);
        throw err;
    }
}, {
    connection: {
        host: process.env.DRAGONFLY_HOST || 'localhost',
        port: process.env.DRAGONFLY_PORT || 6379
    },
    removeOnComplete: {
        age: 3600, // Remove completed jobs after 1 hour (in seconds)
        count: 100  // Keep max 100 completed jobs
    },
    removeOnFail: {
        age: 86400, // Remove failed jobs after 24 hours
        count: 1000 // Keep max 1000 failed jobs for debugging
    }
});
worker.on('completed', (job) => {
    console.log(`Job ${job.id} completed successfully`);
});

worker.on('failed', (job, err) => {
    console.error(`Job ${job.id} failed with error:`, err);
});

console.log("Worker running...");

// Graceful shutdown
const shutdown = async () => {
    console.log('Shutting down worker gracefully...');
    await worker.close();
    process.exit(0);
};

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
