import { useEffect, useState } from 'react';

// Counts `seconds`, …, 1, 0 while `running`. Null when not running.
export function useCountdown(running, seconds) {
  const [count, setCount] = useState(null);

  useEffect(() => {
    setCount(running ? seconds : null);
  }, [running, seconds]);

  useEffect(() => {
    if (count === null || count === 0) return undefined;
    const timer = setTimeout(() => setCount(count - 1), 1000);
    return () => clearTimeout(timer);
  }, [count]);

  return count;
}
