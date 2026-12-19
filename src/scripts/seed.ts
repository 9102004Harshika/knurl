import { connectMongo } from "@/lib/db/mongodb";
import {
  DeviceTokenModel,
  OrderModel,
  ProductModel,
} from "@/lib/db/models";
import { SEED_DEVICES, SEED_ORDERS, SEED_PRODUCTS } from "@/lib/seed-data";
import { reindexProducts } from "@/lib/search/elasticsearch";

async function main() {
  const status = await connectMongo();
  console.log("DB status:", status);
  if (status.connected) {
    for (const p of SEED_PRODUCTS) {
      await ProductModel.updateOne({ id: p.id }, { $set: p }, { upsert: true });
    }
    for (const o of SEED_ORDERS) {
      await OrderModel.updateOne({ orderId: o.orderId }, { $set: o }, { upsert: true });
    }
    for (const d of SEED_DEVICES) {
      await DeviceTokenModel.updateOne({ id: d.id }, { $set: d }, { upsert: true });
    }
    console.log("Seeded MongoDB collections.");
  } else {
    console.log("MongoDB unavailable; local fallback auto-seeds on startup.");
  }

  const reindex = await reindexProducts();
  console.log("Search index:", reindex);
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
