import { createContext, useContext, useEffect, useState } from 'react';
import { fetchBoothStatus } from '../services/boothStatus.js';

const CHECK_EVERY_MS = 30000;

export const BoothStatusContext = createContext('checking');

export const useBooth = () => useContext(BoothStatusContext);

// Checks on every screen change, and now and then while the booth waits
export function useBoothStatus(screen) {
  const [status, setStatus] = useState('checking');

  useEffect(() => {
    let left = false;
    const check = () =>
      fetchBoothStatus().then((next) => {
        if (!left) setStatus(next);
      });
    check();
    const timer = setInterval(check, CHECK_EVERY_MS);
    return () => {
      left = true;
      clearInterval(timer);
    };
  }, [screen]);

  return status;
}
