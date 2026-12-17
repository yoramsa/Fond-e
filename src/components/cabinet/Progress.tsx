export default function Progress({ current, count, done }: { current: number | null; count: number; done: boolean }) {
  const total = count || 7;
  const label = done ? "Toutes les étapes terminées" : `Étape ${current ?? 1} sur ${total}`;
  return (
    <span className="progress" role="img" aria-label={label}>
      {Array.from({ length: total }, (_, i) => (
        <i key={i} className={done || i + 1 < (current ?? 1) ? "done" : i + 1 === current ? "now" : ""} />
      ))}
    </span>
  );
}
