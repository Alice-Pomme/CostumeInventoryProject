/** Short request number shown to the customer. Not a secret lookup key. */
export function demandeNumeroFromId(id: string, createdAt?: string | null): string {
  const day = (createdAt ?? new Date().toISOString()).slice(0, 10).replaceAll("-", "");
  const tail = id.replaceAll("-", "").slice(0, 6).toUpperCase();
  return `D-${day}-${tail}`;
}
