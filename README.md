# API Layanan Konsultasi Psikologis Guru PAUD dan PNF

Backend REST API menggunakan NestJS + MongoDB (Mongoose) untuk sistem layanan
konsultasi psikologis bagi guru PAUD dan pendidik PNF — Direktorat Guru PAUD
dan PNF, Kemendikdasmen RI bekerjasama dengan HIMPSI.

## Menjalankan

```bash
# Install dependencies
npm install

# Development
npm run start:dev

# Seed role & super admin
npm run seed

# Build production
npm run build
npm run start:prod
```

## Environment

Salin `.env-example` ke `.env` dan sesuaikan nilai MongoDB URI, JWT secret, dsb.

## PM2

```bash
pm2 start pm2.json           # development
pm2 start pm2.json --env staging
pm2 start pm2.json --env prod
```
