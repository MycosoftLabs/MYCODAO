"use client";

import { useState } from "react";

/**
 * Webflow form block (`div.w-form`) that submits to `/api/forms/<form>` instead of Webflow's
 * form service. The success/error blocks keep Webflow's classes; Webflow CSS hides them until
 * their `display` is set, just like the Webflow runtime does.
 */
export default function WfForm({ form, className, successClassName, successText, errorClassName, children }) {
  const [status, setStatus] = useState("idle");
  const [errorMessage, setErrorMessage] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    const formEl = event.target;
    if (!(formEl instanceof HTMLFormElement)) return;
    const submit = formEl.querySelector('input[type="submit"]');
    const idleLabel = submit?.value;
    if (submit?.dataset.wait) submit.value = submit.dataset.wait;
    setStatus("submitting");
    setErrorMessage("");

    try {
      const res = await fetch(`/api/forms/${encodeURIComponent(form)}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(Object.fromEntries(new FormData(formEl).entries())),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Something went wrong while submitting the form.");
      formEl.style.display = "none";
      setStatus("success");
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err));
      setStatus("error");
    } finally {
      if (submit && idleLabel !== undefined) submit.value = idleLabel;
    }
  }

  return (
    <div className={className} onSubmit={handleSubmit}>
      {children}
      {successClassName ? (
        <div className={successClassName} style={{ display: status === "success" ? "block" : undefined }} role="status">
          <div>{successText}</div>
        </div>
      ) : null}
      {errorClassName ? (
        <div className={errorClassName} style={{ display: status === "error" ? "block" : undefined }} role="alert">
          <div>{errorMessage}</div>
        </div>
      ) : null}
    </div>
  );
}
