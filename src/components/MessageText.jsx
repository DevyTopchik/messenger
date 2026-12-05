import React from "react";

const URL_RE = /(https?:\/\/[^\s]+)/g;

function withMarks(text, highlight, keyPrefix) {
  const needle = highlight.trim();
  if (!needle) return [text];
  const lower = text.toLowerCase();
  const target = needle.toLowerCase();
  const nodes = [];
  let cursor = 0;
  let found = lower.indexOf(target);
  let index = 0;
  while (found !== -1) {
    if (found > cursor) nodes.push(text.slice(cursor, found));
    nodes.push(<mark key={`${keyPrefix}-${index}`}>{text.slice(found, found + needle.length)}</mark>);
    cursor = found + needle.length;
    index += 1;
    found = lower.indexOf(target, cursor);
  }
  if (cursor < text.length) nodes.push(text.slice(cursor));
  return nodes;
}

export default function MessageText({ text, highlight = "" }) {
  const nodes = [];
  let last = 0;
  let match;
  let key = 0;
  URL_RE.lastIndex = 0;
  while ((match = URL_RE.exec(text))) {
    if (match.index > last) nodes.push(...withMarks(text.slice(last, match.index), highlight, `t${key}`));
    const raw = match[1];
    const href = raw.replace(/[),.!?]+$/, "");
    const trailing = raw.slice(href.length);
    nodes.push(
      <a
        key={`u${key}`}
        href={href}
        target="_blank"
        rel="noreferrer"
        onClick={(event) => event.stopPropagation()}
      >
        {href}
      </a>
    );
    if (trailing) nodes.push(trailing);
    last = match.index + raw.length;
    key += 1;
  }
  if (last < text.length) nodes.push(...withMarks(text.slice(last), highlight, `t${key}`));
  return nodes;
}
