import { describeError } from "../utils/errors.js";

export default function ErrorBanner({ error, title }) {
  if (!error) return null;
  const { message, lines } = describeError(error);
  return (
    <div className="banner banner-error" role="alert">
      {title && <strong>{title} </strong>}
      <span>{message}</span>
      {lines.length > 0 && (
        <ul>
          {lines.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
