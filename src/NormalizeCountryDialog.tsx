import type { Ref } from "react";

type NormalizeCountryDialogProps = {
  normalizeDialog: Ref<HTMLDialogElement>;
  affectedRowCount: number;
  onConfirm: () => void;
};

export function NormalizeCountryDialog({
  normalizeDialog,
  affectedRowCount,
  onConfirm,
}: NormalizeCountryDialogProps) {
  return (
    <dialog
      ref={normalizeDialog}
      className="normalize-dialog"
      aria-labelledby="normalize-title"
      aria-describedby="normalize-description"
      onClose={({ currentTarget }) => {
        const confirmed = currentTarget.returnValue === "normalize";
        currentTarget.returnValue = "";
        if (confirmed) onConfirm();
      }}
    >
      <h2 id="normalize-title">Normalize country codes?</h2>
      <p id="normalize-description">
        {affectedRowCount === 0
          ? "No country codes need normalization."
          : `This will replace country values in ${affectedRowCount.toLocaleString()} ${affectedRowCount === 1 ? "row" : "rows"} with uppercase two-letter country codes.`}
      </p>
      <form method="dialog">
        <button value="cancel">{affectedRowCount ? "Cancel" : "Close"}</button>
        {affectedRowCount > 0 && <button value="normalize">Normalize</button>}
      </form>
    </dialog>
  );
}
