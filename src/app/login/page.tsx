import { redirect } from "next/navigation";
import { GoogleLoginClient } from "@/components/dashboard/GoogleLoginClient";
import { getOptionalSellerSession } from "@/lib/firebase/session";

export default async function LoginPage() {
  const session = await getOptionalSellerSession();
  if (session) {
    redirect("/dashboard");
  }

  return <GoogleLoginClient />;
}
