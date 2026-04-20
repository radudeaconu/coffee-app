export interface User {
  id: string;
  email: string;
  full_name: string;
  role: "customer" | "staff" | "owner";
  is_active: boolean;
  created_at: string;
}

export interface Product {
  id: string;
  name: string;
  description: string | null;
  price: string;
  category: string;
  image_url: string | null;
  is_available: boolean;
  created_at: string;
}

export interface OrderItem {
  id: string;
  product_id: string;
  product_name: string | null;
  quantity: number;
  unit_price: string;
  customizations: Record<string, unknown> | null;
}

export type PaymentStatus = "pending" | "paid" | "failed" | "refunded";

export interface Order {
  id: string;
  user_id: string;
  location_id: string;
  status: "awaiting_payment" | "pending" | "preparing" | "ready" | "completed" | "cancelled";
  total_amount: string;
  payment_status: PaymentStatus;
  payment_intent_id: string | null;
  amount_paid: string;
  credit_applied: string;
  items: OrderItem[];
  created_at: string;
}

export interface Location {
  id: string;
  name: string;
  address: string;
  latitude: number | null;
  longitude: number | null;
  is_active: boolean;
  opening_hours: Record<string, string> | null;
  created_at: string;
}

export interface StaffAvailability {
  id: string;
  user_id: string;
  day_of_week: number;
  start_time: string;
  end_time: string;
  week_start_date: string;
  created_at: string;
}

export interface GeneratedShift {
  id: string;
  user_id: string;
  location_id: string;
  week_start_date: string;
  day_of_week: number;
  start_time: string;
  end_time: string;
  is_cross_location: boolean;
  staff_name: string;
  location_name?: string;
  created_at: string;
}

export interface WeekSchedule {
  location_id: string;
  location_name: string;
  week_start_date: string;
  shifts: GeneratedShift[];
  generated_at: string | null;
}
