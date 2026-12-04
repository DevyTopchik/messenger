import assert from "node:assert/strict";
import test from "node:test";
import { encodeFrame, StompDecoder } from "../src/ws/stompFrames.js";

test("decoder reassembles a frame split across chunks", () => {
  const body = JSON.stringify({ message: "Привет" });
  const frame = encodeFrame(
    "SEND",
    {
      destination: "/app/addNewMessage",
      "content-type": "application/json",
      "content-length": String(Buffer.byteLength(body)),
    },
    body
  );

  const decoder = new StompDecoder();
  assert.deepEqual(decoder.push(frame.subarray(0, 8)), []);
  const frames = decoder.push(frame.subarray(8));
  assert.equal(frames.length, 1);
  assert.equal(frames[0].command, "SEND");
  assert.equal(frames[0].headers.destination, "/app/addNewMessage");
  assert.equal(frames[0].body, body);
});

test("decoder keeps heartbeats out of frames and reads two frames", () => {
  const blob = Buffer.concat([
    Buffer.from("\n\n"),
    encodeFrame("CONNECT", { Authorization: "Bearer token" }),
    encodeFrame("SUBSCRIBE", { id: "sub-1", destination: "/user/queue/private" }),
  ]);

  const frames = new StompDecoder().push(blob);
  assert.equal(frames.length, 2);
  assert.equal(frames[0].command, "CONNECT");
  assert.equal(frames[0].headers.Authorization, "Bearer token");
  assert.equal(frames[1].headers.destination, "/user/queue/private");
});
