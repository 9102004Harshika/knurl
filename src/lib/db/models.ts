import mongoose, { Schema, type Model } from "mongoose";

const ProductSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    sku: { type: String, required: true, unique: true },
    name: { type: String, required: true, index: true },
    slug: { type: String, required: true },
    description: { type: String, required: true },
    price: { type: Number, required: true },
    compareAtPrice: { type: Number },
    category: { type: String, required: true, index: true },
    imageUrl: { type: String, required: true },
    rating: { type: Number, default: 4.5 },
    reviewCount: { type: Number, default: 0 },
    stock: { type: Number, default: 0 },
    tags: [{ type: String }],
    specs: { type: Schema.Types.Mixed, default: {} },
    createdAt: { type: String, required: true },
  },
  { versionKey: false }
);

const OrderSchema = new Schema(
  {
    orderId: { type: String, required: true, unique: true, index: true },
    userId: { type: String, index: true },
    items: [
      {
        productId: String,
        sku: String,
        name: String,
        price: Number,
        quantity: Number,
        imageUrl: String,
      },
    ],
    subtotal: { type: Number, required: true },
    tax: { type: Number, required: true },
    total: { type: Number, required: true },
    customer: {
      name: String,
      email: String,
      phone: String,
      address: String,
      city: String,
      postalCode: String,
      notes: String,
    },
    status: {
      type: String,
      enum: ["confirmed", "processing", "shipped", "delivered", "cancelled"],
      default: "confirmed",
      index: true,
    },
    notifications: {
      web: { status: String, timestamp: String },
      fcm: {
        mode: String,
        status: String,
        targetsCount: Number,
        timestamp: String,
        messageId: String,
        error: String,
      },
    },
    createdAt: { type: String, required: true, index: true },
  },
  { versionKey: false }
);

const UserSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    email: {
      type: String,
      required: true,
      unique: true,
      index: true,
      lowercase: true,
      trim: true,
      maxlength: 160,
    },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ["customer", "admin"], default: "customer" },
    createdAt: { type: String, required: true },
  },
  { versionKey: false }
);

const DeviceTokenSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    token: { type: String, required: true, unique: true },
    platform: { type: String, enum: ["android", "ios", "web"], required: true },
    deviceName: { type: String, required: true },
    userEmail: { type: String },
    active: { type: Boolean, default: true },
    createdAt: { type: String, required: true },
    lastSeenAt: { type: String, required: true },
  },
  { versionKey: false }
);

const NotificationLogSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    orderId: { type: String, required: true, index: true },
    channel: { type: String, enum: ["web", "fcm"], required: true },
    mode: { type: String, enum: ["live", "mock"], required: true },
    title: { type: String, required: true },
    message: { type: String, required: true },
    payload: { type: Schema.Types.Mixed, default: {} },
    targetsCount: { type: Number, default: 0 },
    status: {
      type: String,
      enum: ["sent", "denied", "failed", "skipped"],
      required: true,
    },
    createdAt: { type: String, required: true, index: true },
  },
  { versionKey: false }
);

export const ProductModel: Model<any> =
  mongoose.models.Product || mongoose.model("Product", ProductSchema);
export const OrderModel: Model<any> =
  mongoose.models.Order || mongoose.model("Order", OrderSchema);
export const UserModel: Model<any> =
  mongoose.models.User || mongoose.model("User", UserSchema);
export const DeviceTokenModel: Model<any> =
  mongoose.models.DeviceToken || mongoose.model("DeviceToken", DeviceTokenSchema);
export const NotificationLogModel: Model<any> =
  mongoose.models.NotificationLog ||
  mongoose.model("NotificationLog", NotificationLogSchema);
