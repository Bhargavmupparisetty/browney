import { NextResponse } from "next/server";
import { SAFEGUARD_LIMITS } from "@/config/constants";
import { enforceRateLimit } from "@/lib/cache/ratelimit";
import { toErrorResponse } from "@/lib/errors";
import { requireSellerSession } from "@/lib/firebase/session";
import {
  createProduct,
  listSellerProducts,
} from "@/modules/products/product.service";

export async function GET() {
  try {
    const session = await requireSellerSession();
    const products = await listSellerProducts(session.uid, {
      bypassCache: true,
    });
    return NextResponse.json({ ok: true, data: { products } });
  } catch (err) {
    return toErrorResponse(err, "API_SELLER_PRODUCTS_LIST");
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireSellerSession();
    await enforceRateLimit(request, SAFEGUARD_LIMITS.SELLER_MUTATION, session.uid);

    const body = await request.json();
    const product = await createProduct(session.uid, body);
    return NextResponse.json({ ok: true, data: { product } }, { status: 201 });
  } catch (err) {
    return toErrorResponse(err, "API_SELLER_PRODUCTS_CREATE");
  }
}
