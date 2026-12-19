import { NextRequest, NextResponse } from "next/server";
import {
  authErrorResponse,
  getCurrentAccount,
  isSameOriginRequest,
} from "@/lib/auth";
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
  req: NextRequest,
  context: { params: Promise<{ orderId: string }> }
) {
  try {
    const account = await getCurrentAccount(req);
    if (!account) {
      return NextResponse.json({ error: "Sign in to view this order." }, { status: 401 });
    }

    const { orderId } = await context.params;
    const order = await getOrderById(
      orderId,
      account.role === "admin" ? undefined : account.id
    );
    if (!order) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }
    return NextResponse.json({ order });
  } catch (err) {
    return authErrorResponse(err, "Failed to fetch order.");
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ orderId: string }> }
) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Request origin was rejected." }, { status: 403 });
  }

  try {
    const account = await getCurrentAccount(req);
    if (!account) {
      return NextResponse.json({ error: "Sign in to manage this order." }, { status: 401 });
    }

    const { orderId } = await context.params;
    const raw = await req.json();
    const parsed = updateOrderSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid status", details: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const ownerId = account.role === "admin" ? undefined : account.id;
    const existing = await getOrderById(orderId, ownerId);
    if (!existing) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }
    if (account.role !== "admin" && parsed.data.status !== "cancelled") {
      return NextResponse.json(
        { error: "Customers can only cancel their own orders." },
        { status: 403 }
      );
    }
    if (
      account.role !== "admin" &&
      existing.status !== "confirmed" &&
      existing.status !== "processing"
    ) {
      return NextResponse.json(
        { error: "This order can no longer be cancelled." },
        { status: 409 }
      );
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

    const updated = await updateOrderStatus(orderId, parsed.data.status, ownerId);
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
    return authErrorResponse(err, "Failed to update order.");
  }
}
