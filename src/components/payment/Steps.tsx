/** Fortschritt nach dem Antrag: Antrag → Bezahlen → Fertig. */
export default function Steps({ current }: { current: 1 | 2 }) {
  const steps = ["Antrag ausgefüllt", "Bezahlen", "Fertig"];
  return (
    <ol className="flex items-center gap-2 text-sm">
      {steps.map((s, i) => {
        const done = i < current;
        const on = i === current;
        return (
          <li key={s} className="flex flex-1 items-center gap-2">
            <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-bold ${done ? "bg-green-700 text-white" : on ? "bg-brand-500 text-white" : "bg-slate-200 text-slate-600"}`}>
              {done ? "✓" : i + 1}
            </span>
            <span className={on ? "font-semibold text-brand-700" : "text-slate-600"}>{s}</span>
            {i < steps.length - 1 && <span className="h-px flex-1 bg-line" aria-hidden />}
          </li>
        );
      })}
    </ol>
  );
}
