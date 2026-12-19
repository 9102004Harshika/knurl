import { z } from "zod";

export const registerAccountSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(100),
  email: z.string().trim().email("Enter a valid email address").max(160),
  password: z.string().min(12, "Password must be at least 12 characters").max(128),
});

export const loginAccountSchema = z.object({
  email: z.string().trim().email("Enter a valid email address").max(160),
  password: z.string().min(1, "Enter your password").max(128),
});

export const customerSchema = z.object({
  name: z.string().trim().min(2, "Full name is required (min 2 chars)").max(100),
  email: z.string().trim().email("Enter a valid email address").max(160),
  phone: z
    .string()
    .trim()
    .min(7, "Enter a valid phone number")
    .max(24)
    .regex(/^[+\d\s().-]+$/, "Phone number contains invalid characters"),
  address: z.string().trim().min(5, "Shipping address is required").max(220),
  city: z.string().trim().min(2, "City is required").max(80),
  postalCode: z.string().trim().min(3, "Postal code is required").max(20),
  notes: z.string().trim().max(300).optional(),
});

export const createOrderSchema = z.object({
  items: z
    .array(
      z.object({
        productId: z.string().trim().min(1),
        quantity: z.number().int().min(1).max(20),
      })
    )
    .min(1, "At least one item is required"),
  customer: customerSchema,
  webNotificationStatus: z
    .enum(["sent", "denied", "unsupported", "pending", "skipped"])
    .optional(),
});

export const updateOrderSchema = z.object({
  status: z.enum([
    "confirmed",
    "processing",
    "shipped",
    "delivered",
    "cancelled",
  ]),
});

export const registerDeviceSchema = z.object({
  token: z.string().trim().min(12, "Device token must be at least 12 characters").max(512),
  platform: z.enum(["android", "ios", "web"]),
  deviceName: z.string().trim().min(2, "Device name is required").max(80),
  userEmail: z.string().trim().email("Invalid email").optional().or(z.literal("")),
});

export const sendFcmSchema = z.object({
  title: z.string().trim().min(2, "Notification title is required").max(120),
  message: z.string().trim().min(2, "Notification message is required").max(400),
  orderId: z.string().trim().min(2, "Order ID is required").max(60),
  platformFilter: z.enum(["all", "android", "ios", "web"]).optional(),
});
