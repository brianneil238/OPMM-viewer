import Link from "next/link";

const quickLinks = [
  { href: "/upload", label: "Upload" },
  { href: "/raw-data", label: "Raw data preview" },
  { href: "/cleaned-data", label: "Cleaned data" },
  { href: "/normalized-model", label: "Normalized data model" },
  { href: "/analytics", label: "Analytics report" },
];

export default function DashboardPage() {
  return (
    <>
      <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
      <p className="mt-2 text-gray-600">
        Overview of your OPMM data. Upload files, preview raw and cleaned data,
        inspect the normalized model, and view analytics.
      </p>
      <div className="mt-8">
        <h2 className="text-lg font-semibold text-gray-900">Quick links</h2>
        <ul className="mt-3 flex flex-wrap gap-3">
          {quickLinks.map((link) => (
            <li key={link.href}>
              <Link
                href={link.href}
                className="rounded-md bg-gray-200 px-4 py-2 text-sm font-medium text-gray-800 hover:bg-gray-300"
              >
                {link.label}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
