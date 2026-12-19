export type Category = { id: number; name: string; active?: number; listing_count?: number };
export type User = {
  id: number; name: string; email: string; role: 'company' | 'admin';
  company: string | null; sector: string | null; city: string | null;
  description: string | null; contact: string | null; logo: string | null;
};
export type Condition = 'new' | 'excellent' | 'good' | 'fair';
export type Resource = {
  id: number; title: string; description: string; category_id: number; category: string;
  photos: string[]; owner_id: number; company: string; city: string; daily_price: number;
  quantity: number; equipment_condition: Condition; available_from: string | null; available_to: string | null;
  status: 'published' | 'archived' | 'suspended' | 'removed'; created_at: string;
};
export type Filters = {
  q?: string; city?: string; category_id?: number; condition?: Condition; min?: number; max?: number;
  start_date?: string; end_date?: string; quantity?: number; sort?: 'recent' | 'price_asc' | 'price_desc';
};
export type Rental = {
  id: number; resource_id: number; resource_title: string; owner_id: number; owner: string; renter_id: number; renter: string;
  offer_id: number | null; start_date: string; end_date: string; quantity: number; daily_price: number; total_price: number;
  status: 'pending' | 'confirmed' | 'in_progress' | 'returned' | 'completed' | 'refused' | 'cancelled';
  owner_collected: number; renter_collected: number; owner_returned: number; renter_returned: number; reviewed: number; has_contract?: number;
};
export type Offer = {
  id: number; need_id: number; need_title: string; resource_id: number; resource_title: string; company_id: number;
  company: string; requester_id: number; rating: string | null; total_price: number; note: string;
  status: 'pending' | 'accepted' | 'refused'; reservation_id?: number | null;
};
export type Need = {
  id: number; company_id: number; company: string; category_id: number; category: string; title: string; description: string;
  city: string; start_date: string; end_date: string; quantity: number; max_budget: number;
  status: 'open' | 'closed' | 'matched'; offers?: Offer[];
};
export type Notice = {
  id: number; message: string; target: 'reservations' | 'offers'; target_id: number; read_at: string | null; created_at: string;
};
export type Company = {
  id: number; name: string; sector: string; city: string; contact: string; description: string; logo: string | null;
  rating: string | null; review_count: number; reviews: { author: string; rating: number; comment: string; created_at: string }[];
};
export type Dashboard = { listings: number; active: number; pending: number; current: number; completed: number;
  received: number; revenue: string; rating: string | null };
export type Tab = 'home' | 'catalog' | 'publish' | 'activity' | 'profile';
export type Route =
  | { screen: 'auth'; next?: Route; register?: boolean }
  | { screen: 'resource'; id: number; initial?: Resource }
  | { screen: 'company' | 'reservation' | 'need' | 'offer' | 'conversation' | 'maintenance'; id: number }
  | { screen: 'resourceForm'; item?: Resource }
  | { screen: 'needForm'; item?: Need }
  | { screen: 'favorites' | 'recent' | 'notifications' | 'messages' | 'finances' | 'myResources' | 'profileEdit' | 'password' }
  | { screen: 'tab'; name: Tab };
