import { Skeleton } from "./ui/skeleton";

export function DashboardSkeleton() {
  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-[var(--border)] px-4 py-4 sm:px-6">
        <Skeleton className="h-7 w-40 rounded-[6px]" />
        <Skeleton className="mt-2 h-4 w-64 rounded-[6px]" />
      </div>
      <div className="flex-1 space-y-6 overflow-y-auto p-4 sm:p-6">
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="rounded-[6px] border border-[var(--border)] bg-white p-5">
              <Skeleton className="h-5 w-5 rounded-[6px]" />
              <Skeleton className="mt-4 h-9 w-20 rounded-[6px]" />
              <Skeleton className="mt-2 h-3 w-28 rounded-[6px]" />
            </div>
          ))}
        </div>
        <div className="rounded-[6px] border border-[var(--border)] bg-white p-5">
          <Skeleton className="h-5 w-32 rounded-[6px]" />
          <div className="mt-5 space-y-4">
            {Array.from({ length: 5 }).map((_, index) => (
              <div key={index} className="flex items-center justify-between gap-4">
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-56 rounded-[6px]" />
                  <Skeleton className="h-3 w-40 rounded-[6px]" />
                </div>
                <Skeleton className="h-6 w-20 rounded-[6px]" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function ApprovalQueueSkeleton() {
  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-[var(--border)] px-4 py-4 sm:px-6">
        <Skeleton className="h-7 w-44 rounded-[6px]" />
        <Skeleton className="mt-2 h-4 w-56 rounded-[6px]" />
      </div>
      <div className="grid min-h-0 flex-1 lg:grid-cols-[1fr_360px]">
        <div className="space-y-3 overflow-y-auto border-b border-[var(--border)] bg-[#fafafa] p-4 lg:border-b-0 lg:border-r">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="rounded-[6px] border border-[var(--border)] bg-white p-4">
              <Skeleton className="h-4 w-40 rounded-[6px]" />
              <Skeleton className="mt-2 h-3 w-32 rounded-[6px]" />
              <div className="mt-3 flex items-center justify-between border-t border-[var(--border)] pt-2.5">
                <Skeleton className="h-3 w-20 rounded-[6px]" />
                <Skeleton className="h-3 w-12 rounded-[6px]" />
              </div>
            </div>
          ))}
        </div>
        <div className="flex flex-col bg-white p-5">
          <Skeleton className="aspect-video w-full rounded-[6px]" />
          <Skeleton className="mt-4 h-5 w-48 rounded-[6px]" />
          <div className="mt-4 space-y-3">
            {Array.from({ length: 6 }).map((_, index) => (
              <div key={index} className="flex items-center justify-between gap-4">
                <Skeleton className="h-3 w-28 rounded-[6px]" />
                <Skeleton className="h-3 w-20 rounded-[6px]" />
              </div>
            ))}
          </div>
          <div className="mt-auto space-y-2 pt-5">
            <Skeleton className="h-10 w-full rounded-[6px]" />
            <Skeleton className="h-10 w-full rounded-[6px]" />
          </div>
        </div>
      </div>
    </div>
  );
}

export function InventoryGridSkeleton() {
  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-[var(--border)] px-4 py-4 sm:px-6">
        <Skeleton className="h-7 w-44 rounded-[6px]" />
        <Skeleton className="mt-2 h-4 w-52 rounded-[6px]" />
      </div>
      <div className="flex-1 overflow-y-auto p-4 sm:p-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="rounded-[6px] border border-[var(--border)] bg-white p-5">
              <Skeleton className="h-4 w-40 rounded-[6px]" />
              <Skeleton className="mt-2 h-3 w-28 rounded-[6px]" />
              <div className="mt-3 flex items-center justify-between">
                <Skeleton className="h-6 w-20 rounded-[6px]" />
                <Skeleton className="h-3 w-12 rounded-[6px]" />
              </div>
              <Skeleton className="mt-4 h-9 w-full rounded-[6px]" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function UsersRolesSkeleton() {
  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-[var(--border)] px-4 py-4 sm:px-6">
        <Skeleton className="h-7 w-40 rounded-[6px]" />
        <Skeleton className="mt-2 h-4 w-48 rounded-[6px]" />
      </div>
      <div className="flex-1 overflow-y-auto p-4 sm:p-6">
        <div className="overflow-hidden rounded-[6px] border border-[var(--border)] bg-white">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="grid grid-cols-[1.4fr_1.6fr_1fr_1fr] items-center gap-4 px-5 py-4">
              <div className="flex items-center gap-3">
                <Skeleton className="h-8 w-8 rounded-full" />
                <Skeleton className="h-4 w-40 rounded-[6px]" />
              </div>
              <Skeleton className="h-4 w-48 rounded-[6px]" />
              <Skeleton className="h-9 w-[150px] rounded-[6px]" />
              <Skeleton className="h-9 w-[140px] rounded-[6px]" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function LedgerPageSkeleton({ admin = true }: { admin?: boolean }) {
  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-[var(--border)] px-4 py-4 sm:px-6">
        <Skeleton className="h-7 w-36 rounded-[6px]" />
        <Skeleton className="mt-2 h-4 w-56 rounded-[6px]" />
      </div>
      <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">
        {admin && (
          <div className="grid gap-3 lg:grid-cols-3 xl:grid-cols-6">
            {Array.from({ length: 6 }).map((_, index) => (
              <Skeleton key={index} className="h-10 rounded-[6px]" />
            ))}
          </div>
        )}
        <div className="rounded-[6px] border border-[var(--border)] bg-white p-4">
          <Skeleton className="h-9 w-40 rounded-[6px]" />
          <div className="mt-4 space-y-3">
            {Array.from({ length: 8 }).map((_, index) => (
              <div key={index} className="grid grid-cols-5 gap-3">
                {Array.from({ length: 5 }).map((__, cellIndex) => (
                  <Skeleton key={cellIndex} className="h-4 rounded-[6px]" />
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function RejectionTicketsSkeleton({ admin = true }: { admin?: boolean }) {
  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-[var(--border)] px-4 py-4 sm:px-6">
        <Skeleton className="h-7 w-44 rounded-[6px]" />
        <Skeleton className="mt-2 h-4 w-56 rounded-[6px]" />
      </div>
      <div className="flex-1 overflow-y-auto p-4 sm:p-6">
        {admin && <Skeleton className="h-10 w-full rounded-[6px]" />}
        <div className="mt-4 overflow-hidden rounded-[6px] border border-[var(--border)] bg-white">
          {Array.from({ length: 6 }).map((_, index) => (
            <div key={index} className="grid grid-cols-6 gap-4 px-5 py-4">
              {Array.from({ length: 6 }).map((__, cellIndex) => (
                <Skeleton key={cellIndex} className="h-4 rounded-[6px]" />
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function AnnouncementsSkeleton() {
  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-[var(--border)] px-4 py-4 sm:px-6">
        <Skeleton className="h-7 w-40 rounded-[6px]" />
        <Skeleton className="mt-2 h-4 w-52 rounded-[6px]" />
      </div>
      <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="rounded-[6px] border border-[var(--border)] bg-white p-5">
            <Skeleton className="h-5 w-56 rounded-[6px]" />
            <Skeleton className="mt-2 h-3 w-40 rounded-[6px]" />
            <Skeleton className="mt-4 h-16 w-full rounded-[6px]" />
          </div>
        ))}
      </div>
    </div>
  );
}