import { cn } from "@/lib/utils";

interface MainContentProps {
  children: React.ReactNode;
  className?: string;
}

export function MainContent({ children, className }: MainContentProps) {
  return (
    <main
      className={cn(
        "min-h-screen flex-1 pl-sidebar pt-4",
        className
      )}
    >
      <div className="px-6 pb-8">{children}</div>
    </main>
  );
}
