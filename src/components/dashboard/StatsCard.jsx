const colorStyles = {
  blue: {
    pill: "bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-400 border border-sky-100 dark:border-sky-900/60",
    borderHover: "hover:border-sky-300/80 dark:hover:border-sky-800",
    bar: "bg-sky-500",
  },
  green: {
    pill: "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400 border border-emerald-100 dark:border-emerald-900/60",
    borderHover: "hover:border-emerald-300/80 dark:hover:border-emerald-800",
    bar: "bg-emerald-500",
  },
  amber: {
    pill: "bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400 border border-amber-100 dark:border-amber-900/60",
    borderHover: "hover:border-amber-300/80 dark:hover:border-amber-800",
    bar: "bg-amber-500",
  },
  purple: {
    pill: "bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400 border border-indigo-100 dark:border-indigo-900/60",
    borderHover: "hover:border-indigo-300/80 dark:hover:border-indigo-800",
    bar: "bg-indigo-500",
  },
  red: {
    pill: "bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400 border border-rose-100 dark:border-rose-900/60",
    borderHover: "hover:border-rose-300/80 dark:hover:border-rose-800",
    bar: "bg-rose-500",
  },
};

export default function StatsCard({
  title,
  value,
  subtitle,
  icon: Icon,
  color = "blue",
  badge,
}) {
  const c = colorStyles[color] || colorStyles.blue;

  return (
    <div
      className={`relative overflow-hidden bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-2xs hover:shadow-md ${c.borderHover} transition-all duration-200 hover:-translate-y-0.5 group`}
    >
      <div className={`absolute top-0 left-0 right-0 h-[3px] ${c.bar} opacity-75`} />

      <div className="flex items-start justify-between gap-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          {title}
        </span>
        {Icon && (
          <div
            className={`p-2 rounded-xl ${c.pill} transition-transform group-hover:scale-105 shrink-0`}
          >
            <Icon className="w-4 h-4" />
          </div>
        )}
      </div>

      <div className="mt-3 flex items-baseline gap-2">
        <span className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-slate-100 tracking-tight tabular-nums">
          {value}
        </span>
        {badge && (
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
            {badge}
          </span>
        )}
      </div>

      {subtitle && (
        <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 font-medium capitalize truncate">
          {subtitle}
        </p>
      )}
    </div>
  );
}
