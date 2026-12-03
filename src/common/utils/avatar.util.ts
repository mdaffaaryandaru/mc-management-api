import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, unlinkSync } from 'node:fs';
import { extname, resolve } from 'node:path';
import { BadRequestException } from '@nestjs/common';
import { diskStorage } from 'multer';

/** Folder foto profil di dalam UPLOAD_DIR (default `./uploads`). */
export const AVATAR_FOLDER = 'user-profile';
export const MAX_AVATAR_BYTES = 2 * 1024 * 1024;

const ALLOWED_IMAGE = /^image\/(jpeg|png|webp|gif)$/;
const SAFE_FILENAME = /^[A-Za-z0-9_-]+\.[A-Za-z0-9]+$/;

export const uploadRoot = () => resolve(process.env.UPLOAD_DIR ?? './uploads');
export const avatarDir = () => resolve(uploadRoot(), AVATAR_FOLDER);

/** URL publik (relatif) untuk file avatar; disimpan apa adanya di database. */
export const avatarUrl = (file?: string | null) =>
  file ? `/uploads/${AVATAR_FOLDER}/${file}` : null;

/** Konfigurasi multer: simpan ke uploads/user-profile, hanya gambar ≤ 2 MB. */
export const avatarUploadOptions = {
  storage: diskStorage({
    destination: (_req: unknown, _file: unknown, cb: (e: null, dir: string) => void) => {
      const dir = avatarDir();
      mkdirSync(dir, { recursive: true });
      cb(null, dir);
    },
    filename: (
      _req: unknown,
      file: { originalname: string },
      cb: (e: null, name: string) => void,
    ) =>
      cb(
        null,
        `${randomUUID()}${extname(file.originalname).toLowerCase() || '.jpg'}`,
      ),
  }),
  limits: { fileSize: MAX_AVATAR_BYTES },
  fileFilter: (
    _req: unknown,
    file: { mimetype: string },
    cb: (e: Error | null, accept: boolean) => void,
  ) =>
    ALLOWED_IMAGE.test(file.mimetype)
      ? cb(null, true)
      : cb(new BadRequestException('Foto harus JPG, PNG, WEBP, atau GIF.'), false),
};

/** Hapus file avatar lama supaya folder tidak menumpuk sampah. */
export const removeAvatarFile = (file?: string | null) => {
  if (!file || !SAFE_FILENAME.test(file)) return;
  const path = resolve(avatarDir(), file);
  try {
    if (existsSync(path)) unlinkSync(path);
  } catch {
    /* file lama sudah hilang — tidak perlu mengganggu request */
  }
};
