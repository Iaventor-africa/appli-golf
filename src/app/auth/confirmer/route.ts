import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

// Lien de confirmation d'e-mail : Supabase renvoie ici avec un code à échanger contre une session.
export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const destination = request.nextUrl.clone();
  destination.search = "";

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      destination.pathname = "/compte";
      return NextResponse.redirect(destination);
    }
  }
  destination.pathname = "/connexion";
  return NextResponse.redirect(destination);
}
