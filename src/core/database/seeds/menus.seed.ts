import { Logger } from '@nestjs/common';
import { Model } from 'mongoose';
import { MenuDocument } from '../../../modules/menus/entities/menu.entity';

export const DEFAULT_MENUS = [
  {
    key: 'dashboard',
    title: 'Dashboard',
    subtitle: 'Ringkasan kalender acara, grafik keuangan, dan tugas H-1/H+1',
    path: '/dashboard',
    icon: 'gauge',
    group: 'main',
    order: 1,
    isActive: true,
  },
  {
    key: 'events_invoices',
    title: 'Event & Invoice',
    subtitle: 'Kelola jadwal acara MC, penawaran, dan tagihan klien',
    path: '/events-invoices',
    icon: 'receipt-text',
    group: 'main',
    order: 10,
    isActive: true,
  },
  {
    key: 'finance',
    title: 'Keuangan',
    subtitle: 'Arus kas pemasukan, pengeluaran, dan rekap transaksi',
    path: '/finance',
    icon: 'wallet',
    group: 'main',
    order: 20,
    isActive: true,
  },
  {
    key: 'whatsapp',
    title: 'Koneksi WhatsApp',
    subtitle:
      'Tautkan akun WhatsApp via QR Code untuk kirim PDF invoice langsung',
    path: '/whatsapp',
    icon: 'message-square',
    group: 'main',
    order: 40,
    isActive: true,
  },
  // Modul Master Data
  {
    key: 'event_categories',
    title: 'Kategori Acara',
    subtitle: 'Daftar jenis acara MC (Wedding, Corporate, Gathering, dll.)',
    path: '/event-categories',
    icon: 'calendar',
    group: 'master_data',
    order: 10,
    isActive: true,
  },
  {
    key: 'service_catalogs',
    title: 'Katalog Layanan',
    subtitle: 'Paket jasa MC dan layanan tambahan beserta tarif standar',
    path: '/service-catalogs',
    icon: 'clipboard-list',
    group: 'master_data',
    order: 20,
    isActive: true,
  },
  {
    key: 'income_categories',
    title: 'Kategori Pemasukan',
    subtitle: 'Klasifikasi sumber pemasukan bisnis MC',
    path: '/income-categories',
    icon: 'banknote',
    group: 'master_data',
    order: 30,
    isActive: true,
  },
  {
    key: 'expense_categories',
    title: 'Kategori Pengeluaran',
    subtitle: 'Klasifikasi pos pengeluaran operasional',
    path: '/expense-categories',
    icon: 'receipt',
    group: 'master_data',
    order: 40,
    isActive: true,
  },
  {
    key: 'bank_accounts',
    title: 'Rekening Bank',
    subtitle: 'Daftar rekening tujuan pembayaran pada invoice',
    path: '/bank-accounts',
    icon: 'credit-card',
    group: 'master_data',
    order: 50,
    isActive: true,
  },
  {
    key: 'message_templates',
    title: 'Template Pesan',
    subtitle: 'Template pesan WhatsApp untuk follow-up, invoice, dan pengingat',
    path: '/message-templates',
    icon: 'file-text',
    group: 'master_data',
    order: 60,
    isActive: true,
  },
  // Modul Administrator
  {
    key: 'a_users',
    title: 'User',
    subtitle: 'Kelola akun, hak akses peran, dan reset sandi',
    path: '/a_users',
    icon: 'person',
    group: 'administrator',
    order: 10,
    isActive: true,
  },
  {
    key: 'a_roles',
    title: 'Role & Akses',
    subtitle: 'Pengaturan peran sistem dan permission default',
    path: '/a_roles',
    icon: 'shield-lock',
    group: 'administrator',
    order: 20,
    isActive: true,
  },
  {
    key: 'a_permissions',
    title: 'Matriks Permission',
    subtitle: 'Matriks konfigurasi hak akses dinamis berbasis menu',
    path: '/a_permissions',
    icon: 'gear',
    group: 'administrator',
    order: 30,
    isActive: true,
  },
  {
    key: 'a_menus',
    title: 'Menu Navigasi',
    subtitle: 'Daftar dan konfigurasi menu sistem dari database',
    path: '/a_menus',
    icon: 'list-ul',
    group: 'administrator',
    order: 35,
    isActive: true,
  },
  {
    key: 'a_audit',
    title: 'Log Audit',
    subtitle: 'Rekam jejak aktivitas sistem',
    path: '/a_audit',
    icon: 'journal-text',
    group: 'administrator',
    order: 40,
    isActive: true,
  },
  {
    key: 'a_branding',
    title: 'Branding & Tampilan',
    subtitle: 'Kustomisasi identitas dan tema aplikasi',
    path: '/a_branding',
    icon: 'palette',
    group: 'administrator',
    order: 50,
    isActive: true,
  },
];

/**
 * Seeder menu navigasi:
 * HANYA berjalan sekali saat pertama kali start backend DAN koleksi menu masih kosong (count === 0).
 * Jika di database sudah ada menu (atau menu telah dihapus oleh administrator),
 * fungsi ini TIDAK AKAN meng-upsert atau mengembalikan menu yang dihapus.
 */
export async function seedMenus(
  menuModel: Model<MenuDocument>,
  logger?: Logger,
): Promise<boolean> {
  const count = await menuModel.countDocuments();
  if (count > 0) {
    return false;
  }

  await menuModel.insertMany(DEFAULT_MENUS, { ordered: false });
  logger?.log(
    `Seed ${DEFAULT_MENUS.length} menu navigasi awal berhasil dijalankan.`,
  );
  return true;
}
