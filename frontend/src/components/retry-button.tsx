"use client";

import type { ReactElement } from "react";

/** "Try again" on the saved-copy notice: asks the live service once more by loading the page. */
export function RetryButton(): ReactElement {
  return (
    <button
      type="button"
      className="btn btn-quiet no-print"
      onClick={() => window.location.reload()}
    >
      Try again
    </button>
  );
}
