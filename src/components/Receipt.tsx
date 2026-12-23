"use client";

import { useState } from "react";
import { says, send } from "./photo";

type Status = { id: string; status: "waiting" | "shown" | "removed" | "withdrawn"; reason: string | null; at: string; hash: string };
const SAY = { waiting: "Waiting to be read. It is not public yet.", shown: "Published.", removed: "Not published, or taken down.", withdrawn: "Withdrawn. Its text and photos have been deleted." };
export function Receipt() {
  const [code, setCode] = useState("");
  const [s, setS] = useState<Status | null>(null);
  const [error, setError] = useState("");
  const [sure, setSure] = useState(false);
  const ask = async (withdraw = false) => { setError(""); setSure(false); try { setS(await send<Status>("/api/reports/receipt", { code, withdraw })); } catch (e) { setError(says(e)); setS(null); } };
  return (
    <form className="stack" onSubmit={(e) => { e.preventDefault(); void ask(); }}>
      <label className="field"><span>Receipt code</span><input value={code} onChange={(e) => { setCode(e.target.value); setS(null); }} required minLength={8} autoComplete="off" spellCheck={false} placeholder="XXXX-XXXX-XXXX-XXXX" /></label>
      <button className="btn">Check</button>
      {error && <p className="error" role="alert">{error}</p>}
      {s && <div className="panel stack" role="status"><h2>{SAY[s.status]}</h2>{s.reason && <p>Reason given: {s.reason}</p>}<p className="small soft">Fingerprint in the public log</p><p className="mono">{s.hash}</p>
        {s.status !== "withdrawn" && (sure ? <div className="row"><button type="button" className="btn" onClick={() => void ask(true)}>Delete it for good</button><button type="button" className="linkish" onClick={() => setSure(false)}>Keep it</button></div> : <button type="button" className="btn plain" onClick={() => setSure(true)}>Take this report back</button>)}</div>}
    </form>
  );
}
