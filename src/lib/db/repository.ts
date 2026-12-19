import crypto from "crypto";
import type {
  DevicePlatform,
  DeviceToken,
  NotificationLog,
  Order,
  OrderStatus,
  Product,
} from "@/types";
import { SEED_DEVICES, SEED_ORDERS, SEED_PRODUCTS } from "@/lib/seed-data";
import { connectMongo } from "./mongodb";
import { localStore } from "./local-store";
import {
  DeviceTokenModel,
  NotificationLogModel,
  OrderModel,
  ProductModel,
} from "./models";

export interface ProductQuery {
  category?: string;
  sort?: string;
  minPrice?: number;
  maxPrice?: number;
  inStockOnly?: boolean;
}

function stripMongoId<T>(doc: any): T {
  if (!doc) return doc;
  const { _id, ...rest } = typeof doc.toObject === "function" ? doc.toObject() : doc;
  return rest as T;
}

async function ensureMongoSeeded(): Promise<void> {
  const count = await ProductModel.countDocuments();
  if (count === 0) {
    await ProductModel.insertMany(SEED_PRODUCTS);
  }
  const orderCount = await OrderModel.countDocuments();
  if (orderCount === 0) {
    await OrderModel.insertMany(SEED_ORDERS);
  }
  const deviceCount = await DeviceTokenModel.countDocuments();
  if (deviceCount === 0) {
    await DeviceTokenModel.insertMany(SEED_DEVICES);
  }
}

function applyProductFilters(items: Product[], q: ProductQuery): Product[] {
  let out = [...items];
  if (q.category && q.category !== "All") {
    out = out.filter((p) => p.category.toLowerCase() === q.category!.toLowerCase());
  }
  if (typeof q.minPrice === "number" && !Number.isNaN(q.minPrice)) {
    out = out.filter((p) => p.price >= q.minPrice!);
  }
  if (typeof q.maxPrice === "number" && !Number.isNaN(q.maxPrice)) {
    out = out.filter((p) => p.price <= q.maxPrice!);
  }
  if (q.inStockOnly) {
    out = out.filter((p) => p.stock > 0);
  }
  switch (q.sort) {
    case "price_asc":
      out.sort((a, b) => a.price - b.price);
      break;
    case "price_desc":
      out.sort((a, b) => b.price - a.price);
      break;
    case "rating_desc":
      out.sort((a, b) => b.rating - a.rating);
      break;
    case "newest":
      out.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      break;
    default:
      break;
  }
  return out;
}

export async function getDbStatus() {
  const status = await connectMongo();
  return {
    mode: status.connected ? ("live" as const) : ("fallback" as const),
    connected: status.connected,
    detail: status.detail,
  };
}

export async function listProducts(query: ProductQuery = {}): Promise<{
  products: Product[];
  mode: "live" | "fallback";
}> {
  const mongo = await connectMongo();
  if (mongo.connected) {
    await ensureMongoSeeded();
    const docs = await ProductModel.find({}).lean();
    return {
      products: applyProductFilters(docs.map((d) => stripMongoId<Product>(d)), query),
      mode: "live",
    };
  }
  const store = localStore.read();
  return {
    products: applyProductFilters(store.products, query),
    mode: "fallback",
  };
}

export async function getProductById(id: string): Promise<{
  product: Product | null;
  mode: "live" | "fallback";
}> {
  const mongo = await connectMongo();
  if (mongo.connected) {
    await ensureMongoSeeded();
    const doc = await ProductModel.findOne({ $or: [{ id }, { slug: id }] }).lean();
    return {
      product: doc ? stripMongoId<Product>(doc) : null,
      mode: "live",
    };
  }
  const store = localStore.read();
  return {
    product: store.products.find((p) => p.id === id || p.slug === id) ?? null,
    mode: "fallback",
  };
}

export async function reserveProductStock(
  items: Array<{ productId: string; quantity: number }>
): Promise<
  | { ok: true; updatedProducts: Product[] }
  | { ok: false; status: number; error: string }
> {
  const mongo = await connectMongo();
  if (mongo.connected) {
    const decremented: Array<{ productId: string; quantity: number }> = [];
    const updatedProducts: Product[] = [];

    for (const item of items) {
      const updated = await ProductModel.findOneAndUpdate(
        { id: item.productId, stock: { $gte: item.quantity } },
        { $inc: { stock: -item.quantity } },
        { new: true }
      ).lean();

      if (!updated) {
        // Roll back previously decremented items so inventory stays consistent
        for (const prev of decremented) {
          await ProductModel.updateOne(
            { id: prev.productId },
            { $inc: { stock: prev.quantity } }
          );
        }
        const existing = await ProductModel.findOne({ id: item.productId }).lean();
        if (!existing) {
          return {
            ok: false,
            status: 404,
            error: `Product not found: ${item.productId}`,
          };
        }
        const prod = stripMongoId<Product>(existing);
        return {
          ok: false,
          status: 409,
          error: `Insufficient stock for ${prod.name} (${prod.stock} available)`,
        };
      }

      decremented.push(item);
      updatedProducts.push(stripMongoId<Product>(updated));
    }

    return { ok: true, updatedProducts };
  }

  const store = localStore.read();
  for (const item of items) {
    const p = store.products.find((x) => x.id === item.productId);
    if (!p) {
      return {
        ok: false,
        status: 404,
        error: `Product not found: ${item.productId}`,
      };
    }
    if (p.stock < item.quantity) {
      return {
        ok: false,
        status: 409,
        error: `Insufficient stock for ${p.name} (${p.stock} available)`,
      };
    }
  }

  const updatedProducts: Product[] = [];
  for (const item of items) {
    const p = store.products.find((x) => x.id === item.productId)!;
    p.stock = Math.max(0, p.stock - item.quantity);
    updatedProducts.push({ ...p });
  }
  localStore.write(store);
  return { ok: true, updatedProducts };
}

export async function restoreProductStock(
  items: Array<{ productId: string; quantity: number }>
): Promise<Product[]> {
  const mongo = await connectMongo();
  if (mongo.connected) {
    const updatedProducts: Product[] = [];
    for (const item of items) {
      const updated = await ProductModel.findOneAndUpdate(
        { id: item.productId },
        { $inc: { stock: item.quantity } },
        { new: true }
      ).lean();
      if (updated) {
        updatedProducts.push(stripMongoId<Product>(updated));
      }
    }
    return updatedProducts;
  }

  const store = localStore.read();
  const updatedProducts: Product[] = [];
  for (const item of items) {
    const p = store.products.find((x) => x.id === item.productId);
    if (p) {
      p.stock += item.quantity;
      updatedProducts.push({ ...p });
    }
  }
  localStore.write(store);
  return updatedProducts;
}

export async function orderIdExists(orderId: string): Promise<boolean> {
  const mongo = await connectMongo();
  if (mongo.connected) {
    const exists = await OrderModel.exists({ orderId });
    return Boolean(exists);
  }
  return localStore.read().orders.some((o) => o.orderId === orderId);
}

export async function createOrderRecord(order: Order): Promise<Order> {
  const mongo = await connectMongo();
  if (mongo.connected) {
    await ensureMongoSeeded();
    const created = await OrderModel.create(order);
    return stripMongoId<Order>(created);
  }
  const store = localStore.read();
  store.orders.unshift(order);
  localStore.write(store);
  return order;
}

export async function listOrders(filter?: {
  status?: string;
  search?: string;
  userId?: string;
}): Promise<{ orders: Order[]; mode: "live" | "fallback" }> {
  const mongo = await connectMongo();
  let orders: Order[];
  if (mongo.connected) {
    await ensureMongoSeeded();
    const docs = await OrderModel.find(
      filter?.userId ? { userId: filter.userId } : {}
    )
      .sort({ createdAt: -1 })
      .lean();
    orders = docs.map((d) => stripMongoId<Order>(d));
  } else {
    orders = [...localStore.read().orders].sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );
  }

  if (filter?.userId) {
    orders = orders.filter((order) => order.userId === filter.userId);
  }
  if (filter?.status && filter.status !== "all") {
    orders = orders.filter((o) => o.status === filter.status);
  }
  if (filter?.search?.trim()) {
    const needle = filter.search.trim().toLowerCase();
    orders = orders.filter(
      (o) =>
        o.orderId.toLowerCase().includes(needle) ||
        o.customer.email.toLowerCase().includes(needle) ||
        o.customer.name.toLowerCase().includes(needle)
    );
  }
  return { orders, mode: mongo.connected ? "live" : "fallback" };
}

export async function getOrderById(
  orderId: string,
  userId?: string
): Promise<Order | null> {
  const mongo = await connectMongo();
  if (mongo.connected) {
    await ensureMongoSeeded();
    const doc = await OrderModel.findOne({
      orderId,
      ...(userId ? { userId } : {}),
    }).lean();
    return doc ? stripMongoId<Order>(doc) : null;
  }
  return (
    localStore
      .read()
      .orders.find(
        (order) => order.orderId === orderId && (!userId || order.userId === userId)
      ) ?? null
  );
}

export async function updateOrderStatus(
  orderId: string,
  status: OrderStatus,
  userId?: string
): Promise<Order | null> {
  const mongo = await connectMongo();
  if (mongo.connected) {
    await ensureMongoSeeded();
    const doc = await OrderModel.findOneAndUpdate(
      { orderId, ...(userId ? { userId } : {}) },
      { $set: { status } },
      { new: true }
    ).lean();
    return doc ? stripMongoId<Order>(doc) : null;
  }
  const store = localStore.read();
  const order = store.orders.find(
    (item) => item.orderId === orderId && (!userId || item.userId === userId)
  );
  if (!order) return null;
  order.status = status;
  localStore.write(store);
  return order;
}

export async function listDeviceTokens(): Promise<DeviceToken[]> {
  const mongo = await connectMongo();
  if (mongo.connected) {
    await ensureMongoSeeded();
    const docs = await DeviceTokenModel.find({}).sort({ createdAt: -1 }).lean();
    return docs.map((d) => stripMongoId<DeviceToken>(d));
  }
  return [...localStore.read().devices].sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt)
  );
}

export async function registerDeviceToken(input: {
  token: string;
  platform: DevicePlatform;
  deviceName: string;
  userEmail?: string;
}): Promise<{ device: DeviceToken; duplicate: boolean }> {
  const now = new Date().toISOString();
  const mongo = await connectMongo();
  if (mongo.connected) {
    await ensureMongoSeeded();
    const existing = await DeviceTokenModel.findOne({ token: input.token }).lean();
    if (existing) {
      const updated = await DeviceTokenModel.findOneAndUpdate(
        { token: input.token },
        {
          $set: {
            deviceName: input.deviceName,
            platform: input.platform,
            userEmail: input.userEmail || undefined,
            active: true,
            lastSeenAt: now,
          },
        },
        { new: true }
      ).lean();
      return { device: stripMongoId<DeviceToken>(updated), duplicate: true };
    }
    const created = await DeviceTokenModel.create({
      id: `dev-${crypto.randomUUID().slice(0, 8)}`,
      token: input.token,
      platform: input.platform,
      deviceName: input.deviceName,
      userEmail: input.userEmail || undefined,
      active: true,
      createdAt: now,
      lastSeenAt: now,
    });
    return { device: stripMongoId<DeviceToken>(created), duplicate: false };
  }

  const store = localStore.read();
  const existing = store.devices.find((d) => d.token === input.token);
  if (existing) {
    existing.deviceName = input.deviceName;
    existing.platform = input.platform;
    existing.userEmail = input.userEmail || undefined;
    existing.active = true;
    existing.lastSeenAt = now;
    localStore.write(store);
    return { device: existing, duplicate: true };
  }
  const device: DeviceToken = {
    id: `dev-${crypto.randomUUID().slice(0, 8)}`,
    token: input.token,
    platform: input.platform,
    deviceName: input.deviceName,
    userEmail: input.userEmail || undefined,
    active: true,
    createdAt: now,
    lastSeenAt: now,
  };
  store.devices.unshift(device);
  localStore.write(store);
  return { device, duplicate: false };
}

export async function deleteDeviceToken(id: string): Promise<boolean> {
  const mongo = await connectMongo();
  if (mongo.connected) {
    const res = await DeviceTokenModel.deleteOne({ id });
    return (res.deletedCount ?? 0) > 0;
  }
  const store = localStore.read();
  const before = store.devices.length;
  store.devices = store.devices.filter((d) => d.id !== id);
  if (store.devices.length === before) return false;
  localStore.write(store);
  return true;
}

export async function pruneInvalidDeviceTokens(tokens: string[]): Promise<number> {
  if (tokens.length === 0) return 0;
  const mongo = await connectMongo();
  if (mongo.connected) {
    const res = await DeviceTokenModel.deleteMany({ token: { $in: tokens } });
    return res.deletedCount ?? 0;
  }
  const store = localStore.read();
  const tokenSet = new Set(tokens);
  const before = store.devices.length;
  store.devices = store.devices.filter((d) => !tokenSet.has(d.token));
  const removed = before - store.devices.length;
  if (removed > 0) {
    localStore.write(store);
  }
  return removed;
}

export async function appendNotificationLog(
  entry: Omit<NotificationLog, "id" | "createdAt">
): Promise<NotificationLog> {
  const log: NotificationLog = {
    ...entry,
    id: `log-${crypto.randomUUID().slice(0, 8)}`,
    createdAt: new Date().toISOString(),
  };
  const mongo = await connectMongo();
  if (mongo.connected) {
    await NotificationLogModel.create(log);
    return log;
  }
  const store = localStore.read();
  store.logs.unshift(log);
  store.logs = store.logs.slice(0, 100);
  localStore.write(store);
  return log;
}

export async function listNotificationLogs(): Promise<NotificationLog[]> {
  const mongo = await connectMongo();
  if (mongo.connected) {
    const docs = await NotificationLogModel.find({})
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();
    return docs.map((d) => stripMongoId<NotificationLog>(d));
  }
  return [...localStore.read().logs].sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt)
  );
}
