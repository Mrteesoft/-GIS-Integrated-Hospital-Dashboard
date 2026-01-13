export type Hospital = {
  id: string;
  name: string;
  lat: number;
  lng: number;
};

export type Ambulance = {
  id: string;
  name: string;
  lat: number;
  lng: number;
  updatedAt: string;
};

export type NearestAmbulanceResponse = {
  hospitalId: string;
  ambulance: {
    id: string;
    name: string;
    lat: number;
    lng: number;
  };
  distanceMeters: number;
};
