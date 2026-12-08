/** CU41 — contratos de la API de vehículos y plazas de estacionamiento (paquete 9). */

export type SpotState = 'AVAILABLE' | 'ASSIGNED' | 'OCCUPIED' | 'INACTIVE';
export type VehicleType = 'CAR' | 'SUV' | 'MOTORCYCLE' | 'OTHER';
export type SpotAction = 'assign' | 'unassign' | 'occupy' | 'release';

export interface Ref { id: number; name: string }
export interface UnitRef { id: number; code: string }

export interface ParkingOptions {
  units: UnitRef[];
  residents: (Ref & { unit_ids: number[] })[];
  vehicle_types: { value: VehicleType; label: string }[];
  permissions: { manage_parking: boolean; manage_vehicles: boolean; operate: boolean; resident: boolean; history: boolean };
}

export interface ParkingSummary {
  spots: { total: number; available: number; assigned_free: number; occupied: number; inactive: number };
  vehicles: { active: number; parked: number };
}

export interface Vehicle {
  id: number;
  plate: string;
  vehicle_type: VehicleType;
  vehicle_type_label: string;
  brand: string;
  model: string;
  color: string;
  description: string;
  is_active: boolean;
  resident: Ref | null;
  unit: UnitRef | null;
  authorized_spots: { id: number; code: string }[];
  current_spot: { id: number; code: string; entered_at: string } | null;
  created_at: string;
  updated_at: string;
  deactivated_at: string | null;
}

export interface VehicleInput {
  plate: string;
  resident_id: number;
  unit_id: number;
  vehicle_type: VehicleType;
  brand: string;
  model: string;
  color: string;
  description: string;
}

export interface Spot {
  id: number;
  code: string;
  location: string;
  is_active: boolean;
  state: SpotState;
  state_label: string;
  assignment: { id: number; unit: UnitRef; started_at: string; notes: string } | null;
  occupancy: { id: number; entered_at: string; vehicle: { id: number; plate: string }; registered_by: Ref | null } | null;
  authorized_vehicles: { id: number; plate: string; label: string }[];
}

export interface SpotDetail extends Spot {
  assignment_history: { id: number; unit: UnitRef; started_at: string; ended_at: string | null;
    assigned_by: Ref | null; ended_by: Ref | null; notes: string }[];
  occupancy_history: { id: number; vehicle: { id: number; plate: string }; unit_code: string; entered_at: string;
    released_at: string | null; registered_by: Ref | null; released_by: Ref | null }[];
}

export interface PlateAuthorization {
  plate: string;
  authorized: boolean;
  reason: string;
  vehicle: Vehicle | null;
  spots: Spot[];
}

export interface HistoryEvent {
  id: number;
  action: string;
  action_label: string;
  resource: 'parking_vehicle' | 'parking_spot';
  resource_id: string;
  description: string;
  actor: Ref | null;
  occurred_at: string;
}

export const CU41_PERMISSIONS = ['manage_units', 'manage_residents', 'validate_visits', 'register_entry_exit', 'view_own_data'];
