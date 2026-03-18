import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-gray-50">
      <h1 className="text-2xl font-bold text-gray-900">404 – Page not found</h1>
      <p className="text-gray-600">The page you are looking for does not exist.</p>
      <Link
        href="/dashboard"
        className="rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-800"
      >
        Go to Dashboard
      </Link>
    </div>
  );
}
