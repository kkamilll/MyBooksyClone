export interface Service {
  id: number;
  salon_id: number;
  category_name: string;
  name: string;
  description: string;
  duration_min: number;
  price_pln: number;
}

export interface StaffMember {
  id: number;
  salon_id: number;
  name: string;
  role: string;
  avatar_url: string;
  bio: string;
  rating: number;
}

export interface Review {
  id: number;
  salon_id: number;
  author_name: string;
  rating: number;
  comment: string;
  service_name: string;
  created_at: string;
}

export interface SalonSummary {
  id: number;
  slug: string;
  name: string;
  category: string;
  city: string;
  district: string;
  address: string;
  phone: string;
  description: string;
  image_url: string;
  rating: number;
  review_count: number;
  open_hours: string;
  is_promoted: boolean;
  is_favorite: boolean;
  staff_count: number;
  services_preview: Service[];
  min_price: number;
}

export interface SalonDetail extends Omit<SalonSummary, 'staff_count' | 'services_preview' | 'min_price'> {
  staff: StaffMember[];
  services: Service[];
  reviews: Review[];
}

export interface TimeSlot {
  time: string;
  end_time: string;
  available: boolean;
  available_staff_ids: number[];
}

export interface Booking {
  id: number;
  salon_id: number;
  service_id: number;
  staff_id: number;
  client_name: string;
  client_phone: string;
  client_email: string;
  date: string;
  start_time: string;
  end_time: string;
  total_price: number;
  status: 'confirmed' | 'completed' | 'cancelled';
  notes: string;
  created_at: string;
  salon_name: string;
  salon_city?: string;
  salon_address: string;
  salon_image: string;
  salon_category?: string;
  service_name: string;
  service_duration: number;
  staff_name: string;
  staff_avatar: string;
  staff_role?: string;
}

export interface SalonStats {
  today_bookings: number;
  upcoming_bookings: number;
  total_revenue: number;
  total_bookings: number;
  rating: number;
  review_count: number;
  top_services: {
    name: string;
    bookings_count: number;
    revenue: number;
  }[];
}

export type Salon = Omit<SalonSummary, 'is_favorite' | 'staff_count' | 'services_preview' | 'min_price'>;

export interface SalonProfileInput {
  name: string;
  category: string;
  city: string;
  district: string;
  address: string;
  phone: string;
  description: string;
  image_url: string;
  open_hours: string;
}

export interface OwnerUser {
  id: number;
  name: string;
  email: string;
  salon_id: number;
  salon_name: string;
}

export interface AuthResponse {
  token: string;
  user: OwnerUser;
}

export interface AppMeta {
  categories: string[];
  demo_login: { email: string; password: string } | null;
}
