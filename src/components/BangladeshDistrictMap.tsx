import React from "react";

interface BangladeshDistrictMapProps {
  selectedDistrict: string;
  onSelectDistrict: (district: string) => void;
}

const REGIONS = [
  { id: "সকল অঞ্চল", label: "সকল অঞ্চল", x: 0, y: 0 },
  { id: "চট্টগ্রাম", label: "চট্টগ্রাম ও ফটিকছড়ি", cx: 225, cy: 235 },
  { id: "ঢাকা", label: "ঢাকা", cx: 145, cy: 170 },
  { id: "সিলেট", label: "সিলেট", cx: 215, cy: 115 },
  { id: "রাজশাহী", label: "রাজশাহী", cx: 78, cy: 135 },
  { id: "খুলনা", label: "খুলনা", cx: 95, cy: 235 },
  { id: "কক্সবাজার", label: "কক্সবাজার", cx: 242, cy: 295 },
];

export const BangladeshDistrictMap: React.FC<BangladeshDistrictMapProps> = ({
  selectedDistrict,
  onSelectDistrict,
}) => {
  return (
    <div className="border border-stone-200 bg-white p-5">
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-stone-200 mb-4">
        <div>
          <h3 className="font-serif text-base font-bold text-stone-900">
            মানচিত্রে দেশ ও ফটিকছড়ি
          </h3>
          <p className="text-xs text-stone-500">
            অঞ্চল নির্বাচন করে স্থানীয় সংবাদ দেখুন
          </p>
        </div>
        {selectedDistrict !== "সকল অঞ্চল" && (
          <button
            type="button"
            onClick={() => onSelectDistrict("সকল অঞ্চল")}
            className="text-xs font-semibold text-[#B91C1C] hover:underline cursor-pointer"
          >
            সব দেখুন
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
        <div className="sm:col-span-7 flex justify-center">
          <svg
            viewBox="0 0 300 340"
            className="w-full max-w-[240px] h-auto select-none"
            role="img"
            aria-label="বাংলাদেশের আঞ্চলিক মানচিত্র"
          >
            <path
              d="M95,28 L132,36 L146,62 L182,78 L235,88 L254,116 L232,144 L216,170 L228,198 L252,226 L262,272 L248,314 L232,310 L218,262 L190,235 L162,258 L128,272 L94,276 L72,256 L66,214 L52,175 L46,132 L68,94 L72,56 Z"
              className="fill-red-50/60 stroke-stone-300"
              strokeWidth="1.5"
            />
            <path
              d="M115,65 Q138,135 152,185 T174,250"
              fill="none"
              className="stroke-stone-300"
              strokeWidth="1.5"
              strokeDasharray="3 3"
            />
            <path
              d="M210,118 Q182,165 164,196"
              fill="none"
              className="stroke-stone-300"
              strokeWidth="1.5"
              strokeDasharray="3 3"
            />

            {REGIONS.filter((r) => r.cx).map((region) => {
              const active = selectedDistrict === region.id;
              return (
                <g
                  key={region.id}
                  onClick={() => onSelectDistrict(region.id)}
                  className="cursor-pointer"
                >
                  <circle
                    cx={region.cx}
                    cy={region.cy}
                    r={active ? 10 : 7}
                    className={
                      active
                        ? "fill-[#B91C1C] stroke-white"
                        : "fill-stone-600 hover:fill-[#B91C1C]"
                    }
                    strokeWidth="2"
                  />
                  <text
                    x={(region.cx || 0) - 20}
                    y={(region.cy || 0) - 12}
                    className={`text-[11px] font-semibold ${
                      active ? "fill-[#B91C1C]" : "fill-stone-700"
                    }`}
                  >
                    {region.id}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        <div className="sm:col-span-5 flex flex-col gap-1.5">
          {REGIONS.map((r) => {
            const active = selectedDistrict === r.id;
            return (
              <button
                key={r.id}
                type="button"
                onClick={() => onSelectDistrict(r.id)}
                className={`text-left px-3 py-2 text-xs font-medium border transition-colors cursor-pointer ${
                  active
                    ? "border-[#B91C1C] bg-[#B91C1C] text-white"
                    : "border-stone-200 bg-white text-stone-700 hover:border-[#B91C1C] hover:text-[#B91C1C]"
                }`}
              >
                {r.label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
