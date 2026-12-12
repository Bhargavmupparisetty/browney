export default function ProductDetailLoading() {
  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#111111]">
      <header className="sticky top-0 z-20 border-b border-[#E4E4E7] bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
          <div className="h-4 w-32 animate-pulse rounded bg-[#F4F4F5]" />
          <div className="h-8 w-20 animate-pulse rounded-full bg-[#F4F4F5]" />
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:py-10">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:gap-12">
          <div className="space-y-3 lg:col-span-7">
            <div className="aspect-[4/5] max-h-[680px] w-full animate-pulse rounded-2xl bg-[#F4F4F5] sm:aspect-square" />
          </div>

          <div className="space-y-5 lg:col-span-5">
            <div className="flex gap-2">
              <div className="h-6 w-28 animate-pulse rounded-full bg-[#F4F4F5]" />
              <div className="h-6 w-16 animate-pulse rounded-full bg-[#F4F4F5]" />
            </div>
            <div className="h-8 w-3/4 animate-pulse rounded-lg bg-[#F4F4F5]" />
            <div className="h-7 w-28 animate-pulse rounded-lg bg-[#F4F4F5]" />
            <div className="h-12 w-full animate-pulse rounded-xl bg-[#E4E4E7]" />
            <div className="space-y-2 border-t border-[#E4E4E7] pt-5">
              <div className="h-4 w-full animate-pulse rounded bg-[#F4F4F5]" />
              <div className="h-4 w-5/6 animate-pulse rounded bg-[#F4F4F5]" />
              <div className="h-4 w-2/3 animate-pulse rounded bg-[#F4F4F5]" />
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
