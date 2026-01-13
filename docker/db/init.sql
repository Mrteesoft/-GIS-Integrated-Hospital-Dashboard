CREATE EXTENSION IF NOT EXISTS postgis;

CREATE TABLE IF NOT EXISTS hospitals (
  id UUID PRIMARY KEY,
  name TEXT NOT NULL,
  location GEOGRAPHY(Point, 4326) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ambulances (
  id UUID PRIMARY KEY,
  name TEXT NOT NULL,
  location GEOGRAPHY(Point, 4326) NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_hospitals_location ON hospitals USING GIST (location);
CREATE INDEX IF NOT EXISTS idx_ambulances_location ON ambulances USING GIST (location);

INSERT INTO hospitals (id, name, location)
VALUES
  ('11111111-1111-1111-1111-111111111111', 'Mercy General', ST_SetSRID(ST_MakePoint(-121.4944, 38.5816), 4326)::geography),
  ('11111111-1111-1111-1111-111111111112', 'Sacramento City Hospital', ST_SetSRID(ST_MakePoint(-121.4770, 38.5667), 4326)::geography),
  ('11111111-1111-1111-1111-111111111113', 'Riverbank Medical', ST_SetSRID(ST_MakePoint(-121.5120, 38.5750), 4326)::geography),
  ('11111111-1111-1111-1111-111111111114', 'Capital Heights Clinic', ST_SetSRID(ST_MakePoint(-121.4700, 38.5900), 4326)::geography),
  ('11111111-1111-1111-1111-111111111115', 'Midtown Health', ST_SetSRID(ST_MakePoint(-121.4630, 38.5710), 4326)::geography),
  ('11111111-1111-1111-1111-111111111116', 'Fremont Community', ST_SetSRID(ST_MakePoint(-121.4300, 38.5600), 4326)::geography),
  ('11111111-1111-1111-1111-111111111117', 'Sunset Valley Medical', ST_SetSRID(ST_MakePoint(-121.5000, 38.6000), 4326)::geography),
  ('11111111-1111-1111-1111-111111111118', 'American River Hospital', ST_SetSRID(ST_MakePoint(-121.5200, 38.6400), 4326)::geography),
  ('11111111-1111-1111-1111-111111111119', 'Southside Health Center', ST_SetSRID(ST_MakePoint(-121.4700, 38.5400), 4326)::geography),
  ('11111111-1111-1111-1111-111111111120', 'East Park Hospital', ST_SetSRID(ST_MakePoint(-121.4400, 38.5800), 4326)::geography)
ON CONFLICT (id) DO NOTHING;

INSERT INTO ambulances (id, name, location)
VALUES
  ('22222222-2222-2222-2222-222222222221', 'Ambulance A', ST_SetSRID(ST_MakePoint(-121.4800, 38.5750), 4326)::geography),
  ('22222222-2222-2222-2222-222222222222', 'Ambulance B', ST_SetSRID(ST_MakePoint(-121.4500, 38.5850), 4326)::geography),
  ('22222222-2222-2222-2222-222222222223', 'Ambulance C', ST_SetSRID(ST_MakePoint(-121.5000, 38.5650), 4326)::geography),
  ('22222222-2222-2222-2222-222222222224', 'Ambulance D', ST_SetSRID(ST_MakePoint(-121.4700, 38.5550), 4326)::geography),
  ('22222222-2222-2222-2222-222222222225', 'Ambulance E', ST_SetSRID(ST_MakePoint(-121.4600, 38.5950), 4326)::geography)
ON CONFLICT (id) DO NOTHING;
