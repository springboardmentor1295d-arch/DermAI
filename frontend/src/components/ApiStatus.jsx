const labels = {
  checking: "Checking API",
  online: "API connected",
  offline: "API unavailable",
};

export default function ApiStatus({ status }) {
  return (
    <span className={`api-status ${status}`} role="status" aria-live="polite">
      <span className="status-dot" />
      {labels[status]}
    </span>
  );
}
