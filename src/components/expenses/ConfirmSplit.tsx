"use client";

export function ConfirmSplit({
  description,
  amount,
  paidByName,
  category,
  lines,
  busy,
  onYes,
  onNo,
}: {
  description: string;
  amount: number;
  paidByName: string;
  category: string;
  lines: { name: string; owed: number }[];
  busy?: boolean;
  onYes: () => void;
  onNo: () => void;
}) {
  return (
    <article className="split-card" aria-labelledby="confirm-title">
      <p className="split-card-kicker">Save this split?</p>
      <h2 id="confirm-title">{description}</h2>
      <p className="split-card-amount rupee">₹{amount.toFixed(2)}</p>
      <dl className="split-card-meta">
        <div>
          <dt>Paid by</dt>
          <dd>{paidByName}</dd>
        </div>
        <div>
          <dt>Category</dt>
          <dd className="capitalize">{category}</dd>
        </div>
      </dl>
      <ul className="split-card-lines">
        {lines.map((line) => (
          <li key={`${line.name}-${line.owed}`}>
            <span>{line.name}</span>
            <span className="rupee tabular">₹{line.owed.toFixed(2)}</span>
          </li>
        ))}
      </ul>
      <div className="split-card-actions">
        <button type="button" className="split-card-no" onClick={onNo} disabled={busy}>
          No
        </button>
        <button type="button" className="split-card-yes" onClick={onYes} disabled={busy}>
          {busy ? "Saving" : "Yes"}
        </button>
      </div>
    </article>
  );
}
