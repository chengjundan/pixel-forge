const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_SIZE = 10 * 1024 * 1024; // 10MB

export interface ValidationResult {
  valid: boolean;
  error?: string;
}

export function validateImage(file: File): ValidationResult {
  if (!ALLOWED_TYPES.includes(file.type)) {
    return { valid: false, error: "Only JPG, PNG, and WebP files are supported." };
  }
  if (file.size > MAX_SIZE) {
    return { valid: false, error: "File size must be 10MB or less." };
  }
  return { valid: true };
}
