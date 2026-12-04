import { AppError } from "./errors.js";

export function parse(schema, value) {
  const result = schema.safeParse(value ?? {});
  if (!result.success) {
    const issue = result.error.issues[0];
    throw new AppError(400, "VALIDATION", issue?.message || "Некорректные данные");
  }
  return result.data;
}
