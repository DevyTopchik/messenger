const MAX_FRAME_BYTES = 1_000_000;

function unescapeHeader(value) {
  return value.replace(/\\./g, (sequence) => {
    switch (sequence) {
      case "\\r":
        return "\r";
      case "\\n":
        return "\n";
      case "\\c":
        return ":";
      case "\\\\":
        return "\\";
      default:
        return sequence.slice(1);
    }
  });
}

function escapeHeader(value) {
  return value
    .replaceAll("\\", "\\\\")
    .replaceAll("\r", "\\r")
    .replaceAll("\n", "\\n")
    .replaceAll(":", "\\c");
}

function findHeaderEnd(buffer) {
  const lf = buffer.indexOf("\n\n");
  const crlf = buffer.indexOf("\r\n\r\n");
  if (lf === -1 && crlf === -1) return null;
  if (lf === -1) return { index: crlf, separator: 4 };
  if (crlf === -1) return { index: lf, separator: 2 };
  return lf < crlf ? { index: lf, separator: 2 } : { index: crlf, separator: 4 };
}

export function encodeFrame(command, headers = {}, body = "") {
  const headerText = Object.entries(headers)
    .map(([key, value]) => `${key}:${escapeHeader(String(value))}`)
    .join("\n");
  return Buffer.concat([
    Buffer.from(`${command}\n${headerText}\n\n`, "utf8"),
    Buffer.from(body, "utf8"),
    Buffer.from([0]),
  ]);
}

export class StompDecoder {
  constructor() {
    this.buffer = Buffer.alloc(0);
  }

  push(chunk) {
    const incoming = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    this.buffer = Buffer.concat([this.buffer, incoming]);
    if (this.buffer.length > MAX_FRAME_BYTES) {
      this.buffer = Buffer.alloc(0);
      throw new Error("STOMP frame is too large");
    }

    const frames = [];
    while (this.buffer.length) {
      let offset = 0;
      while (offset < this.buffer.length && this.buffer[offset] === 0x0a) offset += 1;
      if (offset > 0) this.buffer = this.buffer.subarray(offset);
      if (!this.buffer.length) break;

      const headerEnd = findHeaderEnd(this.buffer);
      if (!headerEnd) break;

      const headerText = this.buffer.subarray(0, headerEnd.index).toString("utf8").replace(/\r/g, "");
      const lines = headerText.split("\n");
      const command = lines[0].trim();
      const headers = {};
      for (const line of lines.slice(1)) {
        const separator = line.indexOf(":");
        if (separator === -1) continue;
        const key = line.slice(0, separator);
        if (Object.prototype.hasOwnProperty.call(headers, key)) continue;
        headers[key] = unescapeHeader(line.slice(separator + 1));
      }

      const bodyStart = headerEnd.index + headerEnd.separator;
      let bodyEnd;
      if (headers["content-length"] !== undefined) {
        const length = Number(headers["content-length"]);
        if (!Number.isInteger(length) || length < 0) {
          throw new Error("Invalid content-length");
        }
        if (this.buffer.length < bodyStart + length + 1) break;
        bodyEnd = bodyStart + length;
        if (this.buffer[bodyEnd] !== 0) {
          throw new Error("STOMP frame missing null octet");
        }
      } else {
        const nullAt = this.buffer.indexOf(0, bodyStart);
        if (nullAt === -1) break;
        bodyEnd = nullAt;
      }

      frames.push({
        command,
        headers,
        body: this.buffer.subarray(bodyStart, bodyEnd).toString("utf8"),
      });
      this.buffer = this.buffer.subarray(bodyEnd + 1);
    }

    return frames;
  }
}
