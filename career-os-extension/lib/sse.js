// Parses a Server-Sent Events response body into JSON payloads ("data: {...}" lines).
export async function* readSSE(response) {
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop();
    for (const line of lines) {
      const payload = parseDataLine(line);
      if (payload === DONE) return;
      if (payload !== null) yield payload;
    }
  }

  const payload = parseDataLine(buffer);
  if (payload !== null && payload !== DONE) yield payload;
}

const DONE = Symbol("done");

function parseDataLine(raw) {
  const line = raw.trim();
  if (!line.startsWith("data:")) return null;
  const data = line.slice(5).trim();
  if (!data) return null;
  if (data === "[DONE]") return DONE;
  return JSON.parse(data);
}
