function lowerMessage(message: string | null | undefined): string {
  return (message ?? "").toLowerCase();
}

function isUndefinedColumn(message: string): boolean {
  return (
    message.includes("does not exist") ||
    message.includes("could not find the") ||
    message.includes("42703") ||
    (message.includes("column") && message.includes("schema cache"))
  );
}

function mentionsColumn(message: string, column: string): boolean {
  return message.includes(column.toLowerCase());
}

/** True when the failure is only the optional `client_ville` column (live DB before migration). */
export function shouldRetryInsertWithoutClientVille(
  message: string | null | undefined,
): boolean {
  const lower = lowerMessage(message);
  if (!isUndefinedColumn(lower)) return false;
  if (!mentionsColumn(lower, "client_ville")) return false;
  if (
    mentionsColumn(lower, "client_adresse") ||
    mentionsColumn(lower, "client_email") ||
    mentionsColumn(lower, "client_telephone") ||
    mentionsColumn(lower, "numero_demande")
  ) {
    return false;
  }
  return true;
}

/**
 * Legacy insert without contact columns / numero — only when those columns are
 * actually missing, not when ville alone is absent.
 */
export function shouldRetryInsertWithoutContactFields(
  message: string | null | undefined,
): boolean {
  if (shouldRetryInsertWithoutClientVille(message)) return false;
  const lower = lowerMessage(message);
  if (!lower) return false;
  if (isUndefinedColumn(lower)) return true;
  if (lower.includes("numero_demande")) return true;
  if (lower.includes("client_")) return true;
  return false;
}