export function MenuLoadingState() {
  return (
    <div className="min-h-screen bg-[#FAF3EC] px-4 pt-6 pb-24 max-w-2xl mx-auto flex flex-col justify-between animate-pulse">
      <div className="flex items-center justify-between">
        <div className="space-y-2">
          <div className="h-3 w-24 rounded-full bg-[#EFE2D5]" />
          <div className="h-5 w-40 rounded-full bg-[#E8D8C8]" />
        </div>
        <div className="flex gap-2">
          <div className="h-8 w-16 rounded-full bg-white border border-[#E8D8C8]" />
          <div className="h-8 w-24 rounded-full bg-[#EFE2D5]" />
        </div>
      </div>

      <div className="flex flex-col items-center justify-center py-10 space-y-5">
        <div className="w-52 h-52 sm:w-64 sm:h-64 rounded-full bg-[#EFE2D5] border-4 border-white shadow-card" />
        <div className="h-9 w-64 rounded-full bg-[#E8D8C8]" />
        <div className="h-4 w-52 rounded-full bg-[#EFE2D5]" />
        <div className="h-10 w-full max-w-sm rounded-full bg-white border border-[#E8D8C8]" />
      </div>

      <div className="flex justify-center">
        <div className="h-10 w-32 rounded-full bg-[#EFE2D5]" />
      </div>
    </div>
  );
}
