export function log(level, message, extra = {}) {
  const line = {
    time: new Date().toISOString(),
    level,
    message,
    ...extra,
  };
  const sink = level === "error" ? console.error : console.log;
  sink(JSON.stringify(line));
}
