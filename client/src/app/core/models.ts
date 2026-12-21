export type Role = 'ADMIN' | 'PARENT' | 'DRIVER';

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  assignedBusIds: string[];
}

export interface AuthResponse {
  token: string;
  user: User;
}

export interface LatLng {
  lat: number;
  lng: number;
}

export interface Stop {
  id?: string | null;
  name: string;
  lat: number;
  lng: number;
  arrivalTime?: string | null;
}

export interface Bus {
  id: string;
  busNumber: string;
  driverId?: string | null;
  currentLocation?: LatLng | null;
  isActive: boolean;
  source?: string | null;
  destination?: string | null;
  stops: Stop[];
  routePolyline?: string | null;
  lastUpdated?: string | null;
}

export interface BusLocationMessage {
  busId: string;
  busNumber: string;
  lat: number | null;
  lng: number | null;
  heading?: number | null;
  speed?: number | null;
  isActive: boolean;
  timestamp: string | null;
}

export type BulletinType = 'GENERAL' | 'ARRIVAL' | 'DEPARTURE' | 'DELAY' | 'SCHEDULE_CHANGE';

export interface BulletinUpdate {
  id: string;
  title?: string | null;
  message: string;
  type: BulletinType;
  busId?: string | null;
  authorName?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface BulletinEvent {
  action: 'CREATED' | 'UPDATED' | 'DELETED';
  update: BulletinUpdate;
}

export interface Subscription {
  id: string;
  busId: string;
  busNumber: string | null;
  targetStopId: string | null;
  targetStopName: string | null;
  alertStopName: string | null;
}

export interface AlertMessage {
  message: string;
  busId: string;
  busNumber: string;
  stopId: string;
  stopName: string;
  targetStopId: string;
  targetStopName: string | null;
  timestamp: string;
}

export type UsersByRole = Record<Role, User[]>;

export interface ApiError {
  status: number;
  message: string;
  fieldErrors?: Record<string, string> | null;
}
