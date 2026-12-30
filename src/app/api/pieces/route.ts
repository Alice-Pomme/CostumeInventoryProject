import { NextResponse } from "next/server";
import { requireManagerOrResponse } from "@/lib/auth/manager";
import {
  classifySupabaseError,
  messageForFailCode,
} from "@/lib/supabase/classify-error";
import { createServiceClient } from "@/lib/supabase/admin";
import { getSupabaseUrl, hasSupabaseEnv } from "@/lib/supabase/env";
import { storeInventoryPhoto } from "@/lib/supabase/store-photo";
import {
  PIECE_SELECT_DETAIL,
  PIECE_SELECT_DETAIL_BASE,
  PIECE_SELECT_LIST,
  PIECE_SELECT_LIST_BASE,
  couleurFromRow,
  isMissingCouleurError,
} from "@/lib/piece-columns";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "private, no-store" };

type PieceDto = {
  id: string;
  nom: string;
  categorie: string | null;
  couleur: string | null;
  stock_total: number;
  notes: string | null;
  photo_url?: string | null;
};

function hostLabel(): string | null {
  const url = getSupabaseUrl();
  if (!url) return null;
  try {
    return new URL(url).host;
  } catch {
    return null;
  }
}

function toPiece(row: Record<string, unknown>): PieceDto | null {
  const id = row.id == null ? "" : String(row.id);
  const nom = row.nom == null ? "" : String(row.nom);
  if (!id || !nom.trim()) return null;
  const stockRaw = row.stock_total;
  return {
    id,
    nom,
    categorie:
      typeof row.categorie === "string"
        ? row.categorie
        : row.categorie == null
          ? null
          : String(row.categorie),
    couleur: couleurFromRow(row),
    stock_total:
      typeof stockRaw === "number"
        ? stockRaw
        : stockRaw == null
          ? 0
          : Number(stockRaw) || 0,
    notes:
      typeof row.notes === "string"
        ? row.notes
        : row.notes == null
          ? null
          : String(row.notes),
    photo_url:
      typeof row.photo_url === "string"
        ? row.photo_url
        : row.photo_url == null
          ? null
          : String(row.photo_url),
  };
}

function emptyToNull(value: FormDataEntryValue | null): string | null {
  if (value == null) return null;
  const s = String(value).trim();
  return s.length ? s : null;
}

/** JSON list — identity comes from the web Request (gate-injected). */
export async function GET(request: Request) {
  const identity = await requireManagerOrResponse(request);
  if (identity instanceof Response) {
    return NextResponse.json(
      {
        ok: false,
        pieces: [] as PieceDto[],
        error: "unauthorized",
        message: "Connexion gestionnaire requise. Rouvrez l’app depuis Cursor.",
        host: hostLabel(),
      },
      { status: 401, headers: NO_STORE },
    );
  }

  if (!hasSupabaseEnv()) {
    return NextResponse.json(
      {
        ok: false,
        pieces: [] as PieceDto[],
        error: "not_configured",
        message: messageForFailCode("not_configured"),
        host: hostLabel(),
      },
      { status: 503, headers: NO_STORE },
    );
  }

  try {
    const supabase = createServiceClient();
    let { data, error } = await supabase
      .from("pieces")
      .select(PIECE_SELECT_LIST)
      .order("nom");
    if (error && isMissingCouleurError(error.message)) {
      const fallback = await supabase
        .from("pieces")
        .select(PIECE_SELECT_LIST_BASE)
        .order("nom");
      data = fallback.data as typeof data;
      error = fallback.error;
    }

    if (error) {
      const code = classifySupabaseError(error.message);
      console.error("GET /api/pieces:", code);
      return NextResponse.json(
        {
          ok: false,
          pieces: [] as PieceDto[],
          error: code,
          message: messageForFailCode(code),
          host: hostLabel(),
        },
        { status: 502, headers: NO_STORE },
      );
    }

    const pieces = (data ?? [])
      .map((row) => toPiece(row as Record<string, unknown>))
      .filter((p): p is PieceDto => p != null);

    const categories = [
      ...new Set(
        pieces
          .map((p) => (p.categorie ?? "").trim())
          .filter(Boolean),
      ),
    ].sort((a, b) => a.localeCompare(b, "fr", { sensitivity: "base" }));

    return NextResponse.json(
      {
        ok: true,
        pieces,
        categories,
        error: null,
        message: null,
        host: hostLabel(),
      },
      { headers: NO_STORE },
    );
  } catch (err) {
    console.error("GET /api/pieces threw:", err);
    return NextResponse.json(
      {
        ok: false,
        pieces: [] as PieceDto[],
        error: "unexpected",
        message: messageForFailCode("unexpected"),
        host: hostLabel(),
      },
      { status: 500, headers: NO_STORE },
    );
  }
}

/** Create a piece — same Request identity path as GET. */
export async function POST(request: Request) {
  const identity = await requireManagerOrResponse(request);
  if (identity instanceof Response) {
    return NextResponse.json(
      { ok: false, error: "unauthorized", message: "Connexion gestionnaire requise." },
      { status: 401, headers: NO_STORE },
    );
  }

  if (!hasSupabaseEnv()) {
    return NextResponse.json(
      {
        ok: false,
        error: "not_configured",
        message: messageForFailCode("not_configured"),
      },
      { status: 503, headers: NO_STORE },
    );
  }

  try {
    const formData = await request.formData();
    const nom = String(formData.get("nom") ?? "").trim();
    if (!nom) {
      return NextResponse.json(
        { ok: false, error: "validation", message: "Le nom est obligatoire." },
        { status: 400, headers: NO_STORE },
      );
    }

    const supabase = createServiceClient();
    const couleur = emptyToNull(formData.get("couleur"));
    const baseInsert = {
      nom,
      categorie: emptyToNull(formData.get("categorie")),
      stock_total: Number(formData.get("stock_total") || 0),
      notes: emptyToNull(formData.get("notes")),
      photo_url: null as string | null,
    };
    let { data, error } = await supabase
      .from("pieces")
      .insert({ ...baseInsert, couleur })
      .select(PIECE_SELECT_DETAIL)
      .single();
    if (error && isMissingCouleurError(error.message)) {
      const fallback = await supabase
        .from("pieces")
        .insert(baseInsert)
        .select(PIECE_SELECT_DETAIL_BASE)
        .single();
      data = fallback.data as typeof data;
      error = fallback.error;
    }

    if (error || !data) {
      const code = classifySupabaseError(error?.message);
      return NextResponse.json(
        {
          ok: false,
          error: code,
          message: messageForFailCode(code),
          host: hostLabel(),
        },
        { status: 502, headers: NO_STORE },
      );
    }

    const pieceId = String(data.id);
    const photo = formData.get("photo");
    if (photo instanceof File && photo.size > 0) {
      try {
        const photoPath = await storeInventoryPhoto(pieceId, photo);
        await supabase
          .from("pieces")
          .update({ photo_url: photoPath })
          .eq("id", pieceId);
        (data as { photo_url: string | null }).photo_url = photoPath;
      } catch (err) {
        return NextResponse.json(
          {
            ok: true,
            piece: toPiece(data as Record<string, unknown>),
            warning:
              err instanceof Error
                ? err.message
                : "Pièce créée, mais la photo a échoué.",
            host: hostLabel(),
          },
          { status: 201, headers: NO_STORE },
        );
      }
    }

    const piece = toPiece(data as Record<string, unknown>);
    return NextResponse.json(
      { ok: true, piece, host: hostLabel() },
      { status: 201, headers: NO_STORE },
    );
  } catch (err) {
    console.error("POST /api/pieces threw:", err);
    return NextResponse.json(
      {
        ok: false,
        error: "unexpected",
        message: messageForFailCode("unexpected"),
      },
      { status: 500, headers: NO_STORE },
    );
  }
}
