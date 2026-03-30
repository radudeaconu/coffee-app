interface StatCardProps {
  title: string;
  value: string;
  subtitle?: string;
  icon?: string;
  color?: "coffee" | "green" | "blue" | "amber" | "red";
}

const colorMap = {
  coffee: "bg-coffee-50 border-coffee-200 text-coffee-800",
  green: "bg-emerald-50 border-emerald-200 text-emerald-800",
  blue: "bg-sky-50 border-sky-200 text-sky-800",
  amber: "bg-amber-50 border-amber-200 text-amber-800",
  red: "bg-red-50 border-red-200 text-red-800",
};

const iconBg = {
  coffee: "bg-coffee-100 text-coffee-600",
  green: "bg-emerald-100 text-emerald-600",
  blue: "bg-sky-100 text-sky-600",
  amber: "bg-amber-100 text-amber-600",
  red: "bg-red-100 text-red-600",
};

export default function StatCard({
  title,
  value,
  subtitle,
  icon,
  color = "coffee",
}: StatCardProps) {
  return (
    <div className={`rounded-2xl border p-5 transition-shadow duration-200 hover:shadow-md ${colorMap[color]}`}>
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm font-medium opacity-70">{title}</p>
          <p className="mt-1 text-3xl font-bold tracking-tight">{value}</p>
          {subtitle && <p className="mt-1 text-sm opacity-50">{subtitle}</p>}
        </div>
        {icon && (
          <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${iconBg[color]}`}>
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d={icon} />
            </svg>
          </div>
        )}
      </div>
    </div>
  );
}
