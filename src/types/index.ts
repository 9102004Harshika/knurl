export type ProductCategory =
  | "Audio"
  | "Wearables"
  | "Workspace"
  | "Smart Home"
  | "Accessories";

export interface Product {
  id: string;
  sku: string;
  name: string;
  slug: string;
  description: string;
  price: number;
  compareAtPrice?: number;
  category: ProductCategory;
  imageUrl: string;
  rating: number;
  reviewCount: number;
  stock: number;
  tags: string[];
  specs: Record<string, string>;
  createdAt: string;
}

export interface CartItem {
  productId: string;
  sku: string;
  name: string;
  price: number;
  quantity: number;
  imageUrl: string;
  category: ProductCategory;
  stock: number;
}

export interface CustomerDetails {
  name: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  postalCode: string;
  notes?: string;
}

export type UserRole = "customer" | "admin";

export interface CustomerAccount {
  id: string;
  name: string;
  email: string;
  role: UserRole;
}

export type OrderStatus =
  | "confirmed"
  | "processing"
  | "shipped"
  | "delivered"
  | "cancelled";

export interface OrderNotificationSummary {
  web: {
    status: "sent" | "denied" | "unsupported" | "pending" | "skipped";
    timestamp: string;
  };
  fcm: {
    mode: "live" | "mock";
    status: "sent" | "failed" | "skipped";
    targetsCount: number;
    timestamp: string;
    messageId?: string;
    error?: string;
  };
}

export interface Order {
  orderId: string;
  userId?: string;
  items: Array<{
    productId: string;
    sku: string;
    name: string;
    price: number;
    quantity: number;
    imageUrl: string;
  }>;
  subtotal: number;
  tax: number;
  total: number;
  customer: CustomerDetails;
  status: OrderStatus;
  notifications: OrderNotificationSummary;
  createdAt: string;
}

export type DevicePlatform = "android" | "ios" | "web";

export interface DeviceToken {
  id: string;
  token: string;
  platform: DevicePlatform;
  deviceName: string;
  userEmail?: string;
  active: boolean;
  createdAt: string;
  lastSeenAt: string;
}

export interface NotificationLog {
  id: string;
  orderId: string;
  channel: "web" | "fcm";
  mode: "live" | "mock";
  title: string;
  message: string;
  payload: Record<string, unknown>;
  targetsCount: number;
  status: "sent" | "denied" | "failed" | "skipped";
  createdAt: string;
}

export interface ServiceHealth {
  mongodb: {
    mode: "live" | "fallback";
    connected: boolean;
    detail: string;
  };
  elasticsearch: {
    mode: "live" | "fallback";
    connected: boolean;
    index: string;
    latencyMs: number;
    detail: string;
  };
  fcm: {
    mode: "live" | "mock";
    configured: boolean;
    authMode?: "service_account" | "adc" | "none";
    webConfigured?: boolean;
    detail: string;
  };
  checkedAt: string;
}

export interface SearchResponse {
  products: Product[];
  total: number;
  source: "elasticsearch" | "fallback";
  latencyMs: number;
  query: string;
}
