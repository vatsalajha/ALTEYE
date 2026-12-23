"use client";
export default function Failed({ reset }: { reset: () => void }) {
  return <main id="main" className="wrap stack"><h1>This page could not be loaded</h1><p>Something went wrong on our side. Try again. If it keeps happening, the data may still be loading on the server.</p><p><button className="btn" onClick={reset}>Try again</button></p></main>;
}
