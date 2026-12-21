"use client";

import { useActionState } from "react";
import { checkDispatch, confirmPayment, deleteIdNow, markSubmitted, saveNote, setStatus, submitAutomatically, type ActionState } from "@/lib/admin/order-actions";

type Action = (prev: ActionState, form: FormData) => Promise<ActionState>;

function useAct(action: Action) {
  return useActionState<ActionState, FormData>(action, undefined);
}

function Feedback({ state }: { state: ActionState }) {
  if (state?.error) return <p className="text-sm text-red-700">{state.error}</p>;
  if (state?.ok) return <p className="text-sm text-green-700">✓ {state.ok}</p>;
  return null;
}

export function StatusForm({ id, status, options }: { id: string; status: string; options: { id: string; label: string }[] }) {
  const [state, action, pending] = useAct(setStatus);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <div>
        <label className="label" htmlFor="status">Status</label>
        <select id="status" name="status" defaultValue={status} className="input">
          {options.map((o) => (
            <option key={o.id} value={o.id}>{o.label}</option>
          ))}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="comment">Kommentar für den Verlauf (optional)</label>
        <input id="comment" name="comment" className="input" maxLength={2000} />
      </div>
      <button className="btn-primary !py-2" disabled={pending}>{pending ? "Speichert …" : "Status speichern"}</button>
      <Feedback state={state} />
    </form>
  );
}

export function SubmittedForm({ id, authority, channel }: { id: string; authority: string; channel: string }) {
  const [state, action, pending] = useAct(markSubmitted);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <div>
        <label className="label" htmlFor="authority">Gewerbeamt</label>
        <input id="authority" name="authority" defaultValue={authority} placeholder="z. B. Stadt Köln, Gewerbeamt" className="input" maxLength={300} required />
      </div>
      <fieldset>
        <legend className="label">Eingereicht per</legend>
        <div className="flex gap-4 text-sm">
          {[["email", "E-Mail"], ["fax", "Fax"], ["post", "Post"]].map(([v, l]) => (
            <label key={v} className="flex items-center gap-2">
              <input type="radio" name="channel" value={v} defaultChecked={channel === v} required /> {l}
            </label>
          ))}
        </div>
      </fieldset>
      <div>
        <label className="label" htmlFor="scomment">Kommentar (optional)</label>
        <input id="scomment" name="comment" className="input" maxLength={2000} />
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="notify" defaultChecked={!authority} /> Kunden per E-Mail informieren (nur beim ersten Mal)
      </label>
      <button className="btn-primary !py-2" disabled={pending}>{pending ? "Speichert …" : "Als eingereicht speichern"}</button>
      <Feedback state={state} />
    </form>
  );
}

export function NoteForm({ id, note }: { id: string; note: string }) {
  const [state, action, pending] = useAct(saveNote);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <textarea name="note" defaultValue={note} rows={4} className="input" aria-label="Interne Notiz" maxLength={5000} />
      <button className="btn-secondary !px-4 !py-2" disabled={pending}>{pending ? "Speichert …" : "Notiz speichern"}</button>
      <Feedback state={state} />
    </form>
  );
}

export function ConfirmPaymentButton({ id }: { id: string }) {
  const [state, action, pending] = useAct(confirmPayment);
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="id" value={id} />
      <button className="btn-secondary !px-4 !py-2" disabled={pending}>{pending ? "Speichert …" : "Zahlung erhalten"}</button>
      <Feedback state={state} />
    </form>
  );
}

export function DeleteIdButton({ id }: { id: string }) {
  const [state, action, pending] = useAct(deleteIdNow);
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="id" value={id} />
      <button className="rounded-sm border border-red-300 bg-white px-3 py-1.5 text-sm font-semibold text-red-700 hover:bg-red-50" disabled={pending}>
        {pending ? "Löscht …" : "Ausweiskopie jetzt löschen"}
      </button>
      <Feedback state={state} />
    </form>
  );
}

/** Automatisch einreichen (Fax → E-Mail → Post) beim vorgeschlagenen oder gewählten Amt. */
export function AutoSubmitButton({ id, amtId, label }: { id: string; amtId?: number; label: string }) {
  const [state, action, pending] = useAct(submitAutomatically);
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="id" value={id} />
      {amtId ? <input type="hidden" name="amtId" value={amtId} /> : null}
      <button className="btn-primary !px-4 !py-2" disabled={pending}>{pending ? "Wird gesendet …" : label}</button>
      <Feedback state={state} />
    </form>
  );
}

export function CheckDispatchButton({ id }: { id: string }) {
  const [state, action, pending] = useAct(checkDispatch);
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="id" value={id} />
      <button className="btn-secondary !px-4 !py-2" disabled={pending}>{pending ? "Fragt ab …" : "Versand-Stand abfragen"}</button>
      <Feedback state={state} />
    </form>
  );
}
