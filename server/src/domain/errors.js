export class AppError extends Error {
  constructor(status, code, message) {
    super(message);
    this.name = "AppError";
    this.status = status;
    this.code = code;
  }
}

export function isUniqueConstraint(error) {
  return typeof error?.message === "string" && error.message.includes("UNIQUE");
}
