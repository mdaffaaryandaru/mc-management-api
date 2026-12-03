import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, unlinkSync } from 'node:fs';
import { extname, resolve } from 'node:path';
import { BadRequestException } from '@nestjs/common';
import { diskStorage } from 'multer';

/** Folder dokumen penghuni (KTP & berkas pendukung) di dalam UPLOAD_DIR. */
export const RESIDENT_DOCS_FOLDER = 'residents_docs';
export const MAX_DOC_BYTES = 5 * 1024 * 1024;

const ALLOWED_DOC = /^(image\/(jpeg|png|webp)|application\/pdf)$/;
const SAFE_FILENAME = /^[A-Za-z0-9_-]+\.[A-Za-z0-9]+$/;

export const uploadRoot = () => resolve(process.env.UPLOAD_DIR ?? './uploads');
export const residentDocsDir = () =>
  resolve(uploadRoot(), RESIDENT_DOCS_FOLDER);

/** Nama file unik per unggahan; disimpan di database sebagai `idFile`. */
export const residentDocFilename = (originalname: string) =>
  `${randomUUID()}${extname(originalname).toLowerCase() || '.jpg'}`;

/** URL publik (relatif) untuk dokumen penghuni. */
export const residentDocUrl = (file?: string | null) =>
  file ? `/uploads/${RESIDENT_DOCS_FOLDER}/${file}` : null;

/** Konfigurasi multer: simpan ke uploads/residents_docs, gambar/PDF ≤ 5 MB. */
export const residentDocUploadOptions = {
  storage: diskStorage({
    destination: (
      _req: unknown,
      _file: unknown,
      cb: (e: null, dir: string) => void,
    ) => {
      const dir = residentDocsDir();
      mkdirSync(dir, { recursive: true });
      cb(null, dir);
    },
    filename: (
      _req: unknown,
      file: { originalname: string },
      cb: (e: null, name: string) => void,
    ) => cb(null, residentDocFilename(file.originalname)),
  }),
  limits: { fileSize: MAX_DOC_BYTES },
  fileFilter: (
    _req: unknown,
    file: { mimetype: string },
    cb: (e: Error | null, accept: boolean) => void,
  ) =>
    ALLOWED_DOC.test(file.mimetype)
      ? cb(null, true)
      : cb(
          new BadRequestException('Dokumen harus JPG, PNG, WEBP, atau PDF.'),
          false,
        ),
};

/** Hapus file dokumen agar folder tidak menumpuk sampah. */
export const removeResidentDocFile = (file?: string | null) => {
  if (!file || !SAFE_FILENAME.test(file)) return;
  const path = resolve(residentDocsDir(), file);
  try {
    if (existsSync(path)) unlinkSync(path);
  } catch {
    /* file sudah hilang — abaikan */
  }
};
