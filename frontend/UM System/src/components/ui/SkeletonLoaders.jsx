import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const SkeletonBar = ({ className = "" }) => <div aria-hidden="true" className={`skeleton-shimmer rounded-md ${className}`} />;

export function StatCardSkeleton({ className = "" }) {
  return (
    <div aria-hidden="true" className={`min-h-[92px] rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-card)] p-5 ${className}`}>
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0 flex-1 space-y-2">
          <SkeletonBar className="h-3 w-28 max-w-full" />
          <SkeletonBar className="mt-1 h-7 w-16" />
        </div>
        <SkeletonBar className="h-10 w-10 shrink-0 rounded-lg" />
      </div>
    </div>
  );
}

export function TableSkeleton({ rows = 5, cols = 5, actions = false, className = "" }) {
  return (
    <div className={`overflow-hidden rounded-lg border border-[var(--color-border)] ${className}`} aria-label="Loading records">
      <Table>
        <TableHeader>
          <TableRow>
            {Array.from({ length: cols }, (_, col) => <TableHead key={col} className="h-10 px-3"><SkeletonBar className="h-3 w-20" /></TableHead>)}
          </TableRow>
        </TableHeader>
        <TableBody>
          {Array.from({ length: rows }, (_, row) => (
            <TableRow key={row}>
              {Array.from({ length: cols }, (_, col) => (
                <TableCell key={col} className="h-12 px-3">
                  {actions && col === cols - 1 ? <div className="flex items-center gap-1"><SkeletonBar className="h-8 w-8 rounded-md" /><SkeletonBar className="h-8 w-8 rounded-md" /></div> : <SkeletonBar className={`h-3 ${col === 0 ? "w-32" : col === cols - 1 ? "w-16" : "w-24"}`} />}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

export function CardGridSkeleton({ count = 4, variant = "default", className = "" }) {
  return (
    <div aria-label="Loading cards" className={`grid grid-cols-1 gap-4 lg:grid-cols-2 ${className}`}>
      {Array.from({ length: count }, (_, index) => (
        <div key={index} aria-hidden="true" className={`rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-card)] p-5 ${variant === "dashboard" ? "min-h-[260px]" : "min-h-[190px]"}`}>
          {variant === "dashboard" ? <>
            <SkeletonBar className="h-4 w-32" />
            {Array.from({ length: 4 }, (_, row) => <div key={row} className="mt-4 flex items-center justify-between gap-3 rounded-lg border border-[var(--color-border)] p-3"><div className="min-w-0 flex-1 space-y-2"><SkeletonBar className="h-3 w-28" /><SkeletonBar className="h-3 w-40 max-w-full" /></div><SkeletonBar className="h-6 w-16 shrink-0 rounded-full" /></div>)}
          </> : <>
          <div className="flex items-start justify-between gap-4">
            <SkeletonBar className="h-4 w-36 max-w-[70%]" />
            <SkeletonBar className="h-6 w-20 shrink-0 rounded-full" />
          </div>
          <SkeletonBar className="mt-5 h-3 w-full" />
          <SkeletonBar className="mt-2 h-3 w-11/12" />
          <SkeletonBar className="mt-2 h-3 w-2/3" />
          <SkeletonBar className="mt-5 h-3 w-24" />
          </>}
        </div>
      ))}
    </div>
  );
}
