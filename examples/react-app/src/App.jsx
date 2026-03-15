import { useState } from 'react';

function Counter() {
  const [count, setCount] = useState(0);
  return (
    <div>
      <button onClick={() => setCount((c) => c + 1)}>Count: {count}</button>
    </div>
  );
}

export default function App() {
  return (
    <main style={{ fontFamily: 'system-ui', padding: '2rem' }}>
      <h1>DevInspector React Example</h1>

      <section>
        <head>
          <h1>First Section</h1>
        </head>
        <p>This is the first paragraph.</p>
        <p style={{ color: 'red' }}>This is the second paragraph.</p>
      </section>
      <section>
        <head>
          <h1>Second Section</h1>
        </head>
        <p>This is the first paragraph.</p>
        <p>This is the second paragraph.</p>
      </section>
      <Counter />
    </main>
  );
}
