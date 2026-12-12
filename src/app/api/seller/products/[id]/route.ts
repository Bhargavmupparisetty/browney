import { NextResponse } from "next/server";
import { SAFEGUARD_LIMITS } from "@/config/constants";
import { enforceRateLimit } from "@/lib/cache/ratelimit";
import { toErrorResponse } from "@/lib/errors";
import { requireSellerSession } from "@/lib/firebase/session";
import {
  deleteProduct,
  toggleProductStock,
  updateProduct,
} from "@/modules/products/product.service";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireSellerSession();
    await enforceRateLimit(request, SAFEGUARD_LIMITS.SELLER_MUTATION, session.uid);

    const { id } = await context.params;
    const body = (await request.json()) as Record<string, unknown>;

    const product =
      body.action === "toggle_stock"
        ? await toggleProductStock(session.uid, id)
        : await updateProduct(session.uid, id, body);

    return NextResponse.json({ ok: true, data: { product } });
  } catch (err) {
    return toErrorResponse(err, "API_SELLER_PRODUCT_PATCH");
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireSellerSession();
    await enforceRateLimit(request, SAFEGUARD_LIMITS.SELLER_MUTATION, session.uid);

    const { id } = await context.params;
    await deleteProduct(session.uid, id);

    return NextResponse.json({ ok: true });
  } catch (err) {
    return toErrorResponse(err, "API_SELLER_PRODUCT_DELETE");
  }
}
