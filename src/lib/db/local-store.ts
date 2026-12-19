import fs from "fs";
import path from "path";
import type { DeviceToken, NotificationLog, Order, Product } from "@/types";
import { SEED_DEVICES, SEED_ORDERS, SEED_PRODUCTS } from "@/lib/seed-data";
import { formatCurrency } from "@/lib/format";

interface LocalStoreData {
  products: Product[];
  orders: Order[];
  devices: DeviceToken[];
  logs: NotificationLog[];
}

const DATA_DIR = path.join(process.cwd(), "data");
const STORE_PATH = path.join(DATA_DIR, "store.runtime.json");

function buildInitialData(): LocalStoreData {
  const seedLogs: NotificationLog[] = SEED_ORDERS.map((o, idx) => ({
    id: `log-seed-${idx + 1}`,
    orderId: o.orderId,
    channel: "fcm",
    mode: "mock",
    title: `Order Confirmed · ${o.orderId}`,
    message: `Thank you ${o.customer.name}! Your order totaling ${formatCurrency(o.total)} is confirmed.`,
    payload: {
      notification: {
        title: `Order Confirmed · ${o.orderId}`,
        body: `Your order totaling ${formatCurrency(o.total)} is confirmed.`,
      },
      data: { orderId: o.orderId, status: o.status },
    },
    targetsCount: o.notifications.fcm.targetsCount,
    status: "sent",
    createdAt: o.createdAt,
  }));

  return {
    products: structuredClone(SEED_PRODUCTS),
    orders: structuredClone(SEED_ORDERS),
    devices: structuredClone(SEED_DEVICES),
    logs: seedLogs,
  };
}

let memoryStore: LocalStoreData | null = null;

function ensureLoaded(): LocalStoreData {
  if (memoryStore) return memoryStore;
  try {
    if (fs.existsSync(STORE_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(STORE_PATH, "utf8")) as LocalStoreData;
      if (Array.isArray(parsed.products) && parsed.products.length > 0) {
        memoryStore = parsed;
        return memoryStore;
      }
    }
  } catch {
    // Re-seed if file was corrupted
  }
  memoryStore = buildInitialData();
  persist(memoryStore);
  return memoryStore;
}

function persist(store: LocalStoreData): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), "utf8");
  } catch {
    // Read-only FS fallback stays in memory
  }
}

export const localStore = {
  read(): LocalStoreData {
    return ensureLoaded();
  },
  write(store: LocalStoreData): void {
    memoryStore = store;
    persist(store);
  },
};
