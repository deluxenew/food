import type { ID, ISODateTime } from '../common';

export type CourierStatus = 'free' | 'busy' | 'offline';

export interface Courier {
  id: ID;
  tenantSlug: ID;
  name: string;
  phone: string | null;
  status: CourierStatus;
  activeOrders: number;
  rating: number;
}

export type DeliveryAssignmentStatus = 'assigned' | 'picked_up' | 'delivered' | 'failed';

export interface DeliveryAssignment {
  id: ID;
  orderId: ID;
  orderNumber: number;
  courierId: ID;
  courierName: string;
  address: string;
  status: DeliveryAssignmentStatus;
  etaMinutes: number | null;
  updatedAt: ISODateTime;
}