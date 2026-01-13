import { useEffect, useMemo, useState } from 'react';
import { CircleMarker, MapContainer, Marker, Popup, TileLayer, useMap } from 'react-leaflet';
import L from 'leaflet';
import axios from 'axios';

type Hospital = {
  id: string;
  name: string;
  lat: number;
  lng: number;
};

type Ambulance = {
  id: string;
  name: string;
  lat: number;
  lng: number;
  updatedAt: string;
};

type NearestResponse = {
  hospitalId: string;
  ambulance: { id: string; name: string; lat: number; lng: number };
  distanceMeters: number;
};

const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:4000';

const hospitalIcon = L.icon({
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  iconAnchor: [12, 41],
  iconSize: [25, 41],
});

const ambulanceIcon = L.icon({
  iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-red.png',
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
});

const highlightIcon = L.icon({
  iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-orange.png',
  iconSize: [30, 50],
  iconAnchor: [15, 50],
});

function FlyTo({ position }: { position: [number, number] }) {
  const map = useMap();
  useEffect(() => {
    map.flyTo(position, 13, { duration: 0.6 });
  }, [map, position]);
  return null;
}

function MapReady({ onReady }: { onReady: (map: L.Map) => void }) {
  const map = useMap();
  useEffect(() => {
    onReady(map);
  }, [map, onReady]);
  return null;
}

function haversineDistanceMeters(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
): number {
  const toRad = (value: number) => (value * Math.PI) / 180;
  const R = 6371000; // Earth radius in meters
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);

  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h =
    sinDLat * sinDLat +
    Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;

  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

function computeNearestMock(hospital: Hospital, ambulances: Ambulance[]): NearestResponse | null {
  if (!ambulances.length) return null;
  let best = ambulances[0];
  let bestDist = haversineDistanceMeters(hospital, ambulances[0]);
  ambulances.slice(1).forEach((amb) => {
    const dist = haversineDistanceMeters(hospital, amb);
    if (dist < bestDist) {
      best = amb;
      bestDist = dist;
    }
  });
  return {
    hospitalId: hospital.id,
    ambulance: { id: best.id, name: best.name, lat: best.lat, lng: best.lng },
    distanceMeters: bestDist,
  };
}

export default function App() {
  const [hospitals, setHospitals] = useState<Hospital[]>([]);
  const [ambulances, setAmbulances] = useState<Ambulance[]>([]);
  const [selectedHospital, setSelectedHospital] = useState<Hospital | null>(null);
  const [nearest, setNearest] = useState<NearestResponse | null>(null);
  const [cacheStatus, setCacheStatus] = useState<string | null>(null);
  const [selectedAmbulanceId, setSelectedAmbulanceId] = useState<string>('');
  const [loadingNearest, setLoadingNearest] = useState(false);
  const [moving, setMoving] = useState(false);
  const [mapInstance, setMapInstance] = useState<L.Map | null>(null);
  const [activeTab, setActiveTab] = useState<'all' | 'hospitals' | 'ambulances' | 'nearest'>('all');

  useEffect(() => {
    fetchHospitals();
    fetchAmbulances();
  }, []);

  useEffect(() => {
    if (!mapInstance) return;
    const resize = () => mapInstance.invalidateSize();
    resize();
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, [mapInstance]);

  const updateAmbulanceInState = (updated: Ambulance) => {
    setAmbulances((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
  };

  const fetchHospitals = async () => {
    try {
      const res = await axios.get<Hospital[]>(`${API_BASE}/api/hospitals`);
      setHospitals(res.data);
    } catch (err) {
      console.error('Error fetching hospitals', err);
    }
  };

  const fetchAmbulances = async () => {
    try {
      const res = await axios.get<Ambulance[]>(`${API_BASE}/api/ambulances`);
      setAmbulances(res.data);
    } catch (err) {
      console.error('Error fetching ambulances', err);
    }
  };

  const handleHospitalClick = async (hospital: Hospital) => {
    setSelectedHospital(hospital);
    setLoadingNearest(true);
    try {
      const res = await axios.get<NearestResponse>(`${API_BASE}/api/hospitals/${hospital.id}/nearest-ambulance`);
      setNearest(res.data);
      setCacheStatus(res.headers['x-cache'] ?? 'MISS');
    } catch (error) {
      console.error(error);
      setNearest(null);
      setCacheStatus('ERROR');
    } finally {
      setLoadingNearest(false);
    }
  };

  const handleMove = async () => {
    if (!selectedAmbulanceId) return;
    const ambulance = ambulances.find((a) => a.id === selectedAmbulanceId);
    if (!ambulance) return;
    setMoving(true);

    const steps = 10;
    const stepMs = 320;
    let currentLat = ambulance.lat;
    let currentLng = ambulance.lng;

    const moveOnce = async () => {
      const bearing = Math.random() * Math.PI * 2;
      const meters = 50 + Math.random() * 120; // 50–170m
      const latRad = (currentLat * Math.PI) / 180;
      const dLat = (meters * Math.cos(bearing)) / 111111;
      const dLng = (meters * Math.sin(bearing)) / (111111 * Math.cos(latRad));
      currentLat += dLat;
      currentLng += dLng;

      const res = await axios.post<Ambulance>(`${API_BASE}/api/ambulances/${ambulance.id}/move`, {
        lat: currentLat,
        lng: currentLng,
      });
      updateAmbulanceInState(res.data);
    };

    try {
      for (let i = 0; i < steps; i += 1) {
        await moveOnce();
        await new Promise((resolve) => setTimeout(resolve, stepMs));
      }
      if (selectedHospital) {
        await handleHospitalClick(selectedHospital);
      }
    } catch (error) {
      console.error(error);
    } finally {
      setMoving(false);
    }
  };

  const nearestAmbulanceId = nearest?.ambulance.id;
  const selectedHospitalId = selectedHospital?.id;

  const center = useMemo<[number, number]>(() => [38.5816, -121.4944], []);

  return (
    <div className="page">
      <div className="hero">
        <div>
          <p className="eyebrow">Live operations</p>
          <h1>GIS Hospital Dashboard</h1>
          <p className="lead">
            Monitor coverage, surface the nearest ambulances instantly, and simulate movement to keep response times sharp.
          </p>
        </div>
        <div className="hero-stats">
          <div className="stat">
            <span className="label">Hospitals</span>
            <span className="value">{hospitals.length}</span>
          </div>
          <div className="stat">
            <span className="label">Ambulances</span>
            <span className="value">{ambulances.length}</span>
          </div>
          <div className="stat accent">
            <span className="label">Cache</span>
            <span className="value">{cacheStatus ?? 'N/A'}</span>
          </div>
        </div>
      </div>

      <div className="content">
        <div className="map-card">
          <div className="map-header">
            <div>
              <p className="eyebrow">Coverage map</p>
              <h2>Hospitals & ambulances</h2>
            </div>
            <div className="segments">
              {[
                { id: 'all', label: 'All' },
                { id: 'hospitals', label: 'Hospitals' },
                { id: 'ambulances', label: 'Ambulances' },
                { id: 'nearest', label: 'Nearest' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  className={`segment ${activeTab === tab.id ? 'segment-active' : ''}`}
                  onClick={() => setActiveTab(tab.id as typeof activeTab)}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="map-frame">
            <div className="map-glow" />
            <MapContainer center={center} zoom={12} className="leaflet-map">
              <MapReady onReady={setMapInstance} />
              <TileLayer
                url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
                attribution="&copy; OpenStreetMap contributors &copy; CARTO"
              />
              {selectedHospital && <FlyTo position={[selectedHospital.lat, selectedHospital.lng]} />}
              {(activeTab === 'all' || activeTab === 'hospitals' || activeTab === 'nearest') &&
                hospitals.map((hospital) => (
                  <Marker
                    key={hospital.id}
                    position={[hospital.lat, hospital.lng]}
                    icon={hospitalIcon}
                    eventHandlers={{ click: () => handleHospitalClick(hospital) }}
                  >
                    <Popup>
                      <strong>{hospital.name}</strong>
                      <br />
                      Click to find nearest ambulance
                    </Popup>
                  </Marker>
                ))}
              {(activeTab === 'all' || activeTab === 'ambulances' || activeTab === 'nearest') &&
                ambulances.map((ambulance) => (
                  <Marker
                    key={ambulance.id}
                    position={[ambulance.lat, ambulance.lng]}
                    icon={ambulance.id === nearestAmbulanceId ? highlightIcon : ambulanceIcon}
                  >
                    <Popup>
                      <strong>{ambulance.name}</strong>
                      <br />
                      Updated: {new Date(ambulance.updatedAt).toLocaleTimeString()}
                    </Popup>
                  </Marker>
                ))}
              {nearest?.ambulance && (activeTab === 'all' || activeTab === 'nearest') && (
                <CircleMarker
                  center={[nearest.ambulance.lat, nearest.ambulance.lng]}
                  radius={18}
                  color="#fbbf24"
                  opacity={0.9}
                  fillOpacity={0.25}
                />
              )}
            </MapContainer>
          </div>
        </div>

        <div className="sidebar">
          <div className="panel">
            <div className="panel-header">
              <div>
                <p className="eyebrow">Response insight</p>
                <h3>Nearest ambulance</h3>
              </div>
              <span className={`pill ${cacheStatus === 'HIT' ? 'pill-success' : 'pill-muted'}`}>
                Cache {cacheStatus ?? 'N/A'}
              </span>
            </div>
            {loadingNearest ? (
              <div className="info">Calculating...</div>
            ) : nearest ? (
              <div className="metric">
                <div className="metric-row">
                  <span>Hospital</span>
                  <span className="highlight">{selectedHospital?.name}</span>
                </div>
                <div className="metric-row">
                  <span>Ambulance</span>
                  <span className="highlight">{nearest.ambulance.name}</span>
                </div>
                <div className="metric-row">
                  <span>Distance</span>
                  <span className="value">{nearest.distanceMeters.toFixed(0)} m</span>
                </div>
              </div>
            ) : (
              <div className="info">Select a hospital to compute the nearest ambulance.</div>
            )}
            <div className="row space-top">
              <select
                className="input select"
                value={selectedAmbulanceId}
                onChange={(e) => setSelectedAmbulanceId(e.target.value)}
              >
                <option value="">Pick ambulance</option>
                {ambulances.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
              <button className="button" disabled={!selectedAmbulanceId || moving} onClick={handleMove}>
                {moving ? 'Moving...' : 'Random move nearby'}
              </button>
            </div>
            <div className="info">Moves ambulance within ~1km and invalidates cache.</div>
          </div>

          <div className="mini-grid">
            <div className="panel">
              <div className="panel-header">
                <div>
                  <p className="eyebrow">Facilities</p>
                  <h3>Hospitals</h3>
                </div>
              </div>
              <div className="list">
                {hospitals.map((h) => (
                  <button
                    key={h.id}
                    className={`card ${selectedHospitalId === h.id ? 'card-active' : ''}`}
                    onClick={() => handleHospitalClick(h)}
                  >
                    <div className="card-top">
                      <span className="card-title">{h.name}</span>
                      <span className="pill pill-ghost">View</span>
                    </div>
                    <span className="info">
                      {h.lat.toFixed(4)}, {h.lng.toFixed(4)}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div className="panel">
              <div className="panel-header">
                <div>
                  <p className="eyebrow">Fleet</p>
                  <h3>Ambulances</h3>
                </div>
              </div>
              <div className="list">
                {ambulances.map((a) => (
                  <div key={a.id} className="card slim">
                    <div className="card-top">
                      <span className="card-title">{a.name}</span>
                      <span className={`pill ${nearestAmbulanceId === a.id ? 'pill-success' : 'pill-ghost'}`}>
                        {new Date(a.updatedAt).toLocaleTimeString()}
                      </span>
                    </div>
                    <span className="info">
                      {a.lat.toFixed(4)}, {a.lng.toFixed(4)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
