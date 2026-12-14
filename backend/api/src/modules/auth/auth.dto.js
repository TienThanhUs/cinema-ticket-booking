function toIsoOrNull(val) {
  if (!val) return null;
  if (val instanceof Date) return val.toISOString();
  return String(val);
}

export function toUserDto(row) {
  if (!row) return null;
  return {
    id: row.id,
    email: row.email,
    fullName: row.full_name,
    phone: row.phone ?? null,
    role: row.role,
    cinemaId: row.cinema_id ?? null,
    emailVerifiedAt: toIsoOrNull(row.email_verified_at),
    isActive: Boolean(row.is_active),
    createdAt: toIsoOrNull(row.created_at),
    updatedAt: toIsoOrNull(row.updated_at),
  };
}
