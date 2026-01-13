import cors from 'cors';
import dotenv from 'dotenv';
import express, { Request, Response } from 'express';
import helmet from 'helmet';

import { query } from './db.js';
import { logger } from './logger.js';
import { InMemoryCache } from './services/cache.js';
import { Ambulance, Hospital, NearestAmbulanceResponse } from './types/api.js';

dotenv.config();

const app = express();
const port = process.env.PORT || 4000;
const cacheTtlMs = Number(process.env.CACHE_TTL_MS || 60000);
const nearestCache = new InMemoryCache<NearestAmbulanceResponse>(cacheTtlMs);

app.use(helmet({ crossOriginResourcePolicy: false }));
app.use(
  cors({
    origin: process.env.CORS_ORIGIN || 'http://localhost:5173',
  })
);
app.use(express.json());

app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    const duration = Date.now() - start;
    logger.info(`${req.method} ${req.originalUrl}`, {
      method: req.method,
      path: req.originalUrl,
      status: res.statusCode,
      durationMs: duration,
      ip: req.ip,
      userAgent: req.get('user-agent'),
    });
  });
  next();
});

app.get('/health', (_req, res) => {
  res.json({ status: 'ok' });
});

app.get('/api/hospitals', async (_req, res) => {
  try {
    const result = await query(
      'SELECT id, name, ST_Y(location::geometry) AS lat, ST_X(location::geometry) AS lng FROM hospitals ORDER BY name'
    );
    const hospitals: Hospital[] = result.rows.map((row) => ({
      id: row.id,
      name: row.name,
      lat: Number(row.lat),
      lng: Number(row.lng),
    }));
    res.json(hospitals);
  } catch (error) {
    console.error('Error fetching hospitals', error);
    res.status(500).json({ error: 'Failed to fetch hospitals' });
  }
});

app.get('/api/ambulances', async (_req, res) => {
  try {
    const result = await query(
      'SELECT id, name, ST_Y(location::geometry) AS lat, ST_X(location::geometry) AS lng, updated_at FROM ambulances ORDER BY name'
    );
    const ambulances: Ambulance[] = result.rows.map((row) => ({
      id: row.id,
      name: row.name,
      lat: Number(row.lat),
      lng: Number(row.lng),
      updatedAt: row.updated_at,
    }));
    res.json(ambulances);
  } catch (error) {
    console.error('Error fetching ambulances', error);
    res.status(500).json({ error: 'Failed to fetch ambulances' });
  }
});

app.post('/api/ambulances/:id/move', async (req: Request, res: Response) => {
  const { id } = req.params;
  const { lat, lng } = req.body ?? {};

  if (
    typeof lat !== 'number' ||
    typeof lng !== 'number' ||
    Number.isNaN(lat) ||
    Number.isNaN(lng) ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180
  ) {
    return res.status(400).json({ error: 'Invalid coordinates' });
  }

  try {
    const result = await query(
      'UPDATE ambulances SET location = ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography, updated_at = NOW() WHERE id = $3 RETURNING id, name, ST_Y(location::geometry) AS lat, ST_X(location::geometry) AS lng, updated_at',
      [lng, lat, id]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'Ambulance not found' });
    }

    nearestCache.clear();

    const row = result.rows[0];
    const ambulance: Ambulance = {
      id: row.id,
      name: row.name,
      lat: Number(row.lat),
      lng: Number(row.lng),
      updatedAt: row.updated_at,
    };

    res.json(ambulance);
  } catch (error) {
    console.error('Error updating ambulance location', error);
    res.status(500).json({ error: 'Failed to update ambulance location' });
  }
});

app.get('/api/hospitals/:id/nearest-ambulance', async (req, res) => {
  const { id } = req.params;

  const cached = nearestCache.get(id);
  if (cached) {
    res.setHeader('X-Cache', 'HIT');
    return res.json(cached);
  }

  try {
    const hospitalResult = await query(
      'SELECT id, ST_Y(location::geometry) AS lat, ST_X(location::geometry) AS lng FROM hospitals WHERE id = $1',
      [id]
    );

    if (hospitalResult.rowCount === 0) {
      return res.status(404).json({ error: 'Hospital not found' });
    }

    const hospital = hospitalResult.rows[0];
    const lat = Number(hospital.lat);
    const lng = Number(hospital.lng);

    const nearestResult = await query(
      `SELECT id, name,
        ST_Y(location::geometry) AS lat,
        ST_X(location::geometry) AS lng,
        ST_Distance(location, ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography) AS distance
      FROM ambulances
      ORDER BY location <-> ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography
      LIMIT 1`,
      [lng, lat]
    );

    if (nearestResult.rowCount === 0) {
      return res.status(404).json({ error: 'No ambulances available' });
    }

    const row = nearestResult.rows[0];
    const payload: NearestAmbulanceResponse = {
      hospitalId: id,
      ambulance: {
        id: row.id,
        name: row.name,
        lat: Number(row.lat),
        lng: Number(row.lng),
      },
      distanceMeters: Number(row.distance),
    };

    nearestCache.set(id, payload);
    res.setHeader('X-Cache', 'MISS');
    res.json(payload);
  } catch (error) {
    console.error('Error finding nearest ambulance', error);
    res.status(500).json({ error: 'Failed to find nearest ambulance' });
  }
});

app.use((_req, res) => {
  res.status(404).json({ error: 'Not found' });
});

app.listen(port, () => {
  logger.info(`API listening on port ${port}`);
});
