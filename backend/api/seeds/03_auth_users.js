import bcrypt from 'bcrypt';
import { seedCatalogIds } from './02_catalog.js';

const DEMO_CINEMA_ID = seedCatalogIds.cinemas.dongKhoi;

export async function seed(knex) {
  const passwordHash = await bcrypt.hash('Password123', 10);
  const verifiedAt = new Date();

  const demoUsers = [
    {
      id: '10000000-0000-4000-8000-000000000001',
      email: 'admin@cinema.vn',
      password_hash: passwordHash,
      full_name: 'Quản Trị Viên Hệ Thống',
      phone: '0901234567',
      role: 'admin',
      cinema_id: null,
      email_verified_at: verifiedAt,
      is_active: true,
    },
    {
      id: '10000000-0000-4000-8000-000000000002',
      email: 'manager@cinema.vn',
      password_hash: passwordHash,
      full_name: 'Quản Lý Rạp Vincom Đồng Khởi',
      phone: '0902222222',
      role: 'manager',
      cinema_id: DEMO_CINEMA_ID,
      email_verified_at: verifiedAt,
      is_active: true,
    },
    {
      id: '10000000-0000-4000-8000-000000000003',
      email: 'staff@cinema.vn',
      password_hash: passwordHash,
      full_name: 'Nhân Viên Soát Vé',
      phone: '0903333333',
      role: 'staff',
      cinema_id: DEMO_CINEMA_ID,
      email_verified_at: verifiedAt,
      is_active: true,
    },
    {
      id: '10000000-0000-4000-8000-000000000004',
      email: 'customer@cinema.vn',
      password_hash: passwordHash,
      full_name: 'Khách Hàng Demo',
      phone: '0904444444',
      role: 'customer',
      cinema_id: null,
      email_verified_at: verifiedAt,
      is_active: true,
    },
  ];

  await knex('users')
    .insert(demoUsers)
    .onConflict('email')
    .merge(['cinema_id', 'full_name', 'role', 'is_active']);
}
