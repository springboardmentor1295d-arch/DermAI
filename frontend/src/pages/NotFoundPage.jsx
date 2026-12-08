import { Link } from "react-router-dom";

export default function NotFoundPage() {
  return (
    <section className="card narrow">
      <h1>Page not found</h1>
      <Link to="/" className="btn">
        Go to my cases
      </Link>
    </section>
  );
}
