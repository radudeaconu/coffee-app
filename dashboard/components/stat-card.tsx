interface StatCardProps {
  title: string;
  value: string;
  subtitle?: string;
  color?: "amber" | "green" | "blue" | "gray";
}

const colorMap = {
  amber: "bg-amber-50 text-amber-800 border-amber-200",
  green: "bg-green-50 text-green-800 border-green-200",
  blue: "bg-blue-50 text-blue-800 border-blue-200",
  gray: "bg-gray-50 text-gray-800 border-gray-200",
};

export default function StatCard({
  title,
  value,
  subtitle,
  color = "amber",
}: StatCardProps) {
  return (
    <div className={`rounded-xl border p-6 ${colorMap[color]}`}>
      <p className="text-sm font-medium opacity-75">{title}</p>
      <p className="mt-1 text-3xl font-bold">{value}</p>
      {subtitle && <p className="mt-1 text-sm opacity-60">{subtitle}</p>}
    </div>
  );
}
