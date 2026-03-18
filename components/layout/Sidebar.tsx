"use client";

import Link from "next/link";
import { SidebarNav } from "./SidebarNav";

export function Sidebar() {
  return (
    <aside
      className="fixed left-0 top-0 z-40 h-screen w-sidebar border-r border-gray-200 bg-white"
      aria-label="Sidebar"
    >
      <div className="flex h-full flex-col">
        <div className="flex h-14 items-center border-b border-gray-200 px-4">
          <Link href="/dashboard" className="text-lg font-semibold text-gray-900">
            OPMM Viewer
          </Link>
        </div>
        <SidebarNav />
      </div>
    </aside>
  );
}
