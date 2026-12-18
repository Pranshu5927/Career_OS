// Builds DOM nodes with textContent only, so model output can never inject HTML.
export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (key === "class") node.className = value;
    else node.setAttribute(key, value);
  }
  for (const child of children.flat()) {
    if (child === null || child === undefined || child === false) continue;
    node.append(child instanceof Node ? child : String(child));
  }
  return node;
}

export function formatCost(usd) {
  return usd === null || usd === undefined ? "–" : `$${usd.toFixed(5)}`;
}

export function formatRunStats(r) {
  return [
    r.valid ? "Valid JSON" : "Invalid after retry",
    r.retried ? "retried once" : "first try",
    `first token ${r.ttftMs ?? "–"} ms`,
    `total ${r.latencyMs} ms`,
    `${r.usage.inputTokens}+${r.usage.outputTokens} tokens`,
    `~${formatCost(r.costUsd)}`,
  ].join(" · ");
}
