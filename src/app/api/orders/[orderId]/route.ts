import { NextRequest, NextResponse } from "next/server";
import {
  getOrderById,
  reserveProductStock,
  restoreProductStock,
  updateOrderStatus,
} from "@/lib/db/repository";
import { notifyOrderStatusChanged } from "@/lib/notifications/fcm";
import { syncProductsInIndex } from "@/lib/search/elasticsearch";
import { updateOrderSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ orderId: string }> }
) {
  try {
    const { orderId } = await context.params;
    const order = await getOrderById(orderId);
    if (!order) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }
    return NextResponse.json({ order });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to fetch order" },
      { status: 500 }
    );
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ orderId: string }> }
) {
  try {
    const { orderId } = await context.params;
    const raw = await req.json();
    const parsed = updateOrderSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid status", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const existing = await getOrderById(orderId);
    if (!existing) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }

    const itemDeltas = existing.items.map((i) => ({
      productId: i.productId,
      quantity: i.quantity,
    }));

    // Re-reserve stock if reopening a previously cancelled order
    if (existing.status === "cancelled" && parsed.data.status !== "cancelled") {
      const reReserve = await reserveProductStock(itemDeltas);
      if (!reReserve.ok) {
        return NextResponse.json(
          { error: reReserve.error },
          { status: reReserve.status }
        );
      }
      void syncProductsInIndex(reReserve.updatedProducts);
    }

    const updated = await updateOrderStatus(orderId, parsed.data.status);
    if (!updated) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }

    // Restore inventory and sync search index when transitioning to cancelled
    if (existing.status !== "cancelled" && updated.status === "cancelled") {
      const restocked = await restoreProductStock(itemDeltas);
      void syncProductsInIndex(restocked);
    }

    // Dispatch backend push notification on real status transitions
    if (existing.status !== updated.status) {
      void notifyOrderStatusChanged(updated);
    }

    return NextResponse.json({ order: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update order" },
      { status: 500 }
    );
  }
}
