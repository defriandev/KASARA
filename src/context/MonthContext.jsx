import { createContext, useContext, useState } from 'react';
import { getJakartaCurrentMonth } from '../lib/date.js';

const MonthContext = createContext(null);

export function MonthProvider({ children }) {
  const [selectedMonth, setSelectedMonth] = useState(() => getJakartaCurrentMonth());

  return (
    <MonthContext.Provider value={{ selectedMonth, setSelectedMonth }}>
      {children}
    </MonthContext.Provider>
  );
}

export function useSelectedMonth() {
  const ctx = useContext(MonthContext);
  if (!ctx) {
    throw new Error('useSelectedMonth harus digunakan di dalam MonthProvider');
  }
  return ctx;
}
