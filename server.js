import dotenv from 'dotenv';
dotenv.config();
import express from 'express';
import bodyParser from 'body-parser';   
import {Queue} from 'bullmq';
import { v4 as uuidv4 } from 'uuid';

import createReport  from './services/reporting/index.js';
const app = express();
app.use(bodyParser.json());

const eventQueue = new Queue('eventQueue', process.env.DRAGONFLY_URL);

function validateEvent(body) {
if (!body) return 'empty body';
if (!body.site_id) return 'site_id required';
if (!body.event_type) return 'event_type required';
return false;
}

app.get("/", (req, res) => {
res.send("Ingestion API is running");
});

app.post('/event', (req, res) => {
const err = validateEvent(req.body);
if (err) return res.status(400).json({ error: err });

try {
    res.status(200).json({ status: 'success' });
    const job_id = uuidv4();
    eventQueue.add(job_id, req.body).catch(err => {
    console.error("Failed to enqueue:", err);
    });
} catch (err) {
    res.status(500).json({ error: 'failed to enqueue' });
    console.error('Error enqueuing event to Dragonfly:', err);
}
});

app.get('/stats', async (req, res) => {
    try {
        // Validate query parameters
        if (!req.query.site_id) {
            return res.status(400).json({ error: 'site_id is required' });
        }
        
        const report = await createReport(req.query);
        res.status(200).json(report);
    } catch (err) {
        res.status(500).json({ error: 'failed to generate report', message: err.message });
        console.error('Error generating report:', err);
    }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Ingestion API listening ${PORT}`));