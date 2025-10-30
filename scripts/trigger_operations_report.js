#!/usr/bin/env node
/**
 * Simple helper to trigger an operations analytics report via the API.
 * Requires the API server to be running and a valid admin JWT token.
 */

const BASE_URL = process.env.REPORT_API_URL || 'http://localhost:3002';
const TOKEN = process.env.REPORT_API_TOKEN;

if (!TOKEN) {
  console.error('REPORT_API_TOKEN environment variable is required to trigger a report.');
  process.exit(1);
}

const startDate = process.env.REPORT_START_DATE || null;
const endDate = process.env.REPORT_END_DATE || null;
const recipientsEnv = process.env.REPORT_OVERRIDE_RECIPIENTS || null;

const payload = {};
if (startDate) payload.startDate = startDate;
if (endDate) payload.endDate = endDate;
if (recipientsEnv) {
  payload.recipients = recipientsEnv.split(',').map((item) => item.trim()).filter(Boolean);
}

async function trigger() {
  const endpoint = `${BASE_URL.replace(/\/$/, '')}/reports/runs`;

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${TOKEN}`
    },
    body: JSON.stringify(payload)
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Report request failed with ${response.status}: ${text}`);
  }

  const body = await response.json();
  console.log('Report triggered successfully:', JSON.stringify(body, null, 2));
}

trigger().catch((error) => {
  console.error(error.message || error);
  process.exit(1);
});
