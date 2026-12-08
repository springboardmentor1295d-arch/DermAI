// Turns an ApiError (or any Error) into text for the screen. Never shows raw objects or stack traces.
function lastPart(field = "") {
  return String(field).split(".").pop() || "field";
}

export function describeError(err) {
  if (!err) return { message: "", lines: [] };
  const message = err.message || "Something went wrong.";
  const lines = Array.isArray(err.details)
    ? err.details.map((d) => `${lastPart(d.field)}: ${d.problem}`)
    : [];
  return { message, lines };
}
