import { NextRequest, NextResponse } from "next/server";
import { createOrderSchema } from "@/lib/validation";
import {
  appendNotificationLog,
  createOrderRecord,
  listOrders,
  orderIdExists,
  reserveProductStock,
  restoreProductStock,
} from "@/lib/db/repository";
import { notifyOrderPlaced } from "@/lib/notifications/fcm";
import { syncProductsInIndex } from "@/lib/search/elasticsearch";
import { generateOrderId } from "@/lib/format";
import type { Order } from "@/types";

export const dynamic = "force-dynamic";

const TAX_RATE = 0.08;

async function generateUniqueOrderId(): Promise<string> {
  for (let i = 0; i < 6; i++) {
    const candidate = generateOrderId();
    if (!(await orderIdExists(candidate))) return candidate;
  }
  return `KNL-${Date.now()}`;
}

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const status = sp.get("status") ?? undefined;
    const search = sp.get("q") ?? undefined;
    const { orders } = await listOrders({ status, search });
    return NextResponse.json({
      orders,
      total: orders.length,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to fetch orders" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const raw = await req.json();
    const parsed = createOrderSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Invalid order input",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    // Aggregate duplicate productId lines before atomic stock reservation
    const qtyByProduct = new Map<string, number>();
    for (const reqItem of parsed.data.items) {
      qtyByProduct.set(
        reqItem.productId,
        (qtyByProduct.get(reqItem.productId) ?? 0) + reqItem.quantity
      );
    }
    const aggregatedItems = Array.from(qtyByProduct.entries()).map(
      ([productId, quantity]) => ({ productId, quantity })
    );

    const reservation = await reserveProductStock(aggregatedItems);
    if (!reservation.ok) {
      return NextResponse.json(
        { error: reservation.error },
        { status: reservation.status }
      );
    }

    const productMap = new Map(reservation.updatedProducts.map((p) => [p.id, p]));
    const lineItems: Order["items"] = aggregatedItems.map(({ productId, quantity }) => {
      const product = productMap.get(productId)!;
      return {
        productId: product.id,
        sku: product.sku,
        name: product.name,
        price: product.price,
        quantity,
        imageUrl: product.imageUrl,
      };
    });

    const subtotal = Number(
      lineItems.reduce((sum, i) => sum + i.price * i.quantity, 0).toFixed(2)
    );
    const tax = Number((subtotal * TAX_RATE).toFixed(2));
    const total = Number((subtotal + tax).toFixed(2));
    const orderId = await generateUniqueOrderId();
    const now = new Date().toISOString();

    const fcmResult = await notifyOrderPlaced({
      orderId,
      total,
      customerName: parsed.data.customer.name,
      customerEmail: parsed.data.customer.email,
    });

    const webStatus = parsed.data.webNotificationStatus ?? "pending";
    if (webStatus === "sent" || webStatus === "denied") {
      await appendNotificationLog({
        orderId,
        channel: "web",
        mode: "live",
        title: `Order Confirmed · ${orderId}`,
        message: `Browser notification ${webStatus} for order totaling $${total.toFixed(2)}.`,
        payload: { orderId, status: webStatus },
        targetsCount: webStatus === "sent" ? 1 : 0,
        status: webStatus === "sent" ? "sent" : "denied",
      });
    }

    const order: Order = {
      orderId,
      items: lineItems,
      subtotal,
      tax,
      total,
      customer: parsed.data.customer,
      status: "confirmed",
      notifications: {
        web: {
          status: webStatus,
          timestamp: now,
        },
        fcm: {
          mode: fcmResult.mode,
          status: fcmResult.status,
          targetsCount: fcmResult.targetsCount,
          timestamp: now,
          messageId: fcmResult.messageId,
          error: fcmResult.error,
        },
      },
      createdAt: now,
    };

    let saved: Order;
    try {
      saved = await createOrderRecord(order);
    } catch (createErr) {
      await restoreProductStock(aggregatedItems);
      throw createErr;
    }

    // Keep search index synchronized with updated inventory (non-blocking)
    void syncProductsInIndex(reservation.updatedProducts);

    return NextResponse.json({ order: saved }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to process order" },
      { status: 500 }
    );
  }
}
