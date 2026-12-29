import Link from "next/link";

export default function NotFound() {
  return (
    <div className="page-heading missing-page">
      <h1>Page not found</h1>
      <Link href="/">Return home</Link>
    </div>
  );
}
