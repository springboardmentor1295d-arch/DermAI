// Client-side checks are a USABILITY feature (fast feedback, no wasted upload).
// The backend repeats and enforces all of them: never rely on this file for security.
import { formatBytes } from "./format.js";

export const ALLOWED_TYPES = ["image/jpeg", "image/png"];
export const MAX_UPLOAD_MB = Number(import.meta.env?.VITE_MAX_UPLOAD_MB) || 10; // keep equal to the backend limit
export const MAX_SIZE_BYTES = MAX_UPLOAD_MB * 1024 * 1024;

export function validateImageFile(file, { maxBytes = MAX_SIZE_BYTES } = {}) {
  if (!file) {
    return { ok: false, code: "no_file", message: "Choose an image first." };
  }
  if (/^image\/hei[cf]/.test(file.type)) {
    return { ok: false, code: "heic", message: "HEIC/HEIF photos are not supported. Export the photo as JPEG or PNG." };
  }
  if (!ALLOWED_TYPES.includes(file.type)) {
    return { ok: false, code: "unsupported_type", message: "Only JPEG and PNG images are supported." };
  }
  if (file.size === 0) {
    return { ok: false, code: "empty_file", message: "This file is empty." };
  }
  if (file.size > maxBytes) {
    return {
      ok: false,
      code: "file_too_large",
      message: `This file is ${formatBytes(file.size)}. The limit is ${formatBytes(maxBytes)}.`,
    };
  }
  return { ok: true };
}
