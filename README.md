## GIS Hospital Dashboard

GIS-integrated hospital dashboard with React + Leaflet, Node/Express + TypeScript, PostgreSQL + PostGIS, and in-memory caching for nearest-ambulance lookups.

- Backend: Express/TypeScript + pg, PostGIS spatial queries for distance.
- Frontend: Vite/React/TypeScript + Leaflet map.
- Database: PostgreSQL + PostGIS via Docker (seeded with Sacramento mock data).
- Caching: In-memory TTL cache for nearest ambulance; invalidated on ambulance moves.

### Architecture
- **frontend** (Vite/React/TS): Map UI, hospital/ambulance markers, nearest-ambulance info, movement simulator.
- **backend** (Express/TS): REST API, validation, PostGIS distance queries, cache layer.
- **db** (PostgreSQL + PostGIS): `hospitals` + `ambulances` tables with geography(Point, 4326) and GiST indexes.
- **docker-compose**: Spins up PostGIS, runs `docker/db/init.sql` for schema + seed.

### Project checklist
- Spatial DB: PostGIS with 10 hospitals + 5 ambulances, GiST indexes, seeded via `docker/db/init.sql`.
- Frontend map: React + Leaflet shows hospitals/ambulances; hospital click triggers nearest-ambulance lookup.
- Proximity logic: Uses PostGIS geography + `<->` (no Euclidean JS distance) to rank and return meters.
- Caching layer: In-memory TTL cache with `X-Cache` HIT/MISS; invalidated on ambulance moves.
- Extras/initiative: UI polish with stats/segments/highlighting; movement simulator for ambulances.
- Docs: This README covers architecture, setup, run, API, caching, and a 1-page learning log.

### Prerequisites
- Node.js 18+
- Docker + Docker Compose

### Setup & Run
1) `docker-compose up -d` (starts PostGIS, runs migrations + seed)
2) `npm install` (installs root + frontend + backend deps)
3) `npm run dev` (runs backend on `4000`, frontend on `5173`)
- Backend env: copy `backend/.env.example` to `backend/.env` if customizing connection/CORS/TTL.

### API (base `http://localhost:4000`)
- `GET /health` → `{status:"ok"}`
- `GET /api/hospitals` → `[{id,name,lat,lng}]`
- `GET /api/ambulances` → `[{id,name,lat,lng,updatedAt}]`
- `POST /api/ambulances/:id/move` body `{lat,lng}` → updates location, returns updated row; 400 invalid coords, 404 missing.
- `GET /api/hospitals/:id/nearest-ambulance` → `{hospitalId, ambulance:{...}, distanceMeters}` with header `X-Cache: HIT|MISS`; 404 if hospital missing or no ambulances.

### Caching Policy
- Endpoint `/api/hospitals/:id/nearest-ambulance` caches results by hospital id for `CACHE_TTL_MS` (default 60s).
- Response header `X-Cache` indicates HIT or MISS.
- Cache invalidation: **clears all entries whenever any ambulance moves** (`POST /api/ambulances/:id/move`). Simpler and safe; avoids stale distances after moves.
- Distance is always computed in PostGIS using `ORDER BY location <-> ST_SetSRID(ST_MakePoint(lng,lat),4326)::geography` (no JS distance math).

### Frontend Usage (http://localhost:5173)
- Map shows hospitals (blue) and ambulances (red).
- Click a hospital marker or "View" button to fetch nearest ambulance; nearest marker turns orange, a circle highlights it, and the info panel shows name, distance, and cache status.
- **Simulate Movement**: choose an ambulance, click "Random move nearby" to nudge coordinates and invalidate the cache; panel and markers refresh.

### Data Model
- `hospitals`: `id uuid PK`, `name text`, `location geography(Point,4326)`, `created_at timestamptz`
- `ambulances`: `id uuid PK`, `name text`, `location geography(Point,4326)`, `updated_at timestamptz`
- GiST indexes on geography columns. Seeded with 10 hospitals + 5 ambulances around Sacramento, CA.

### Development Notes
- Backend lint: `npm --prefix backend run lint`
- Frontend lint: `npm --prefix frontend run lint`
- Build frontend: `npm --prefix frontend run build`; backend: `npm --prefix backend run build`
- CORS defaults to `http://localhost:5173`; adjust via env.

### Learning Log (PostGIS geography vs geometry bug)
I originally stored hospital and ambulance points as `geometry(Point, 4326)` and called `ST_Distance` directly. The distances were in degrees, not meters, so the “nearest” ambulance was sometimes wrong and the UI highlighted the wrong marker. On top of that, GiST indexes weren’t being used for ordering.

I went back to the PostGIS docs (geography vs geometry) and confirmed that with WGS84 you either cast to geography or use `ST_DistanceSphere/ST_DistanceSpheroid` to get meters. The recommended pattern is to store points as `geography`, add GiST indexes, and use the `<->` operator for fast nearest-neighbor with the right units. I verified this with `EXPLAIN ANALYZE` in psql.

The fix was to migrate both tables to `geography(Point, 4326)`, wrap inserts/updates with `ST_SetSRID(ST_MakePoint(lng, lat), 4326)::geography`, and change the nearest query to `ORDER BY location <-> ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography LIMIT 1`. I also added GiST indexes and kept all distance math on the server (no client-side haversine for the real path).

To be sure, I compared degree vs meter distances on known points, used `ST_AsText` and `ST_SRID(location)` to confirm SRID, and reran nearest-ambulance calls with `EXPLAIN` to see index scans instead of seq scans. I also checked that cache invalidation after ambulance moves wasn’t serving stale geography rows.

Takeaway: with SRID 4326, use geography for meter-based proximity, pair it with GiST and `<->`, and sanity-check units early. Small unit mistakes silently reorder your results.

### How to Test Caching
1) Click a hospital; response header `X-Cache: MISS`.
2) Click the same hospital again within 60s; header `X-Cache: HIT` and no extra PostGIS query (per cache).
3) Move any ambulance via Simulate Movement, then click again; cache is cleared so first request after movement is a MISS.

### How to run
- `docker-compose up -d`
- `npm install`
- `npm run dev`
