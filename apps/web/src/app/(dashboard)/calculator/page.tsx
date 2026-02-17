'use client';

import { useState, useCallback, useEffect } from 'react';
import { Button } from '@/components/ui/button';

type Op = '+' | '-' | '×' | '÷' | null;

export default function CalculatorPage() {
  const [display, setDisplay] = useState('0');
  const [prev, setPrev] = useState<number | null>(null);
  const [op, setOp] = useState<Op>(null);
  const [resetNext, setResetNext] = useState(false);

  const inputDigit = useCallback((d: string) => {
    setDisplay((cur) => {
      if (resetNext || cur === '0') {
        setResetNext(false);
        return d;
      }
      if (cur.length >= 15) return cur;
      return cur + d;
    });
  }, [resetNext]);

  const inputDecimal = useCallback(() => {
    setDisplay((cur) => {
      if (resetNext) {
        setResetNext(false);
        return '0.';
      }
      if (cur.includes('.')) return cur;
      return cur + '.';
    });
  }, [resetNext]);

  const calculate = useCallback((a: number, b: number, operator: Op): number => {
    switch (operator) {
      case '+': return a + b;
      case '-': return a - b;
      case '×': return a * b;
      case '÷': return b === 0 ? 0 : a / b;
      default: return b;
    }
  }, []);

  const handleOp = useCallback((nextOp: Op) => {
    const current = parseFloat(display);
    if (prev !== null && op && !resetNext) {
      const result = calculate(prev, current, op);
      setDisplay(String(result));
      setPrev(result);
    } else {
      setPrev(current);
    }
    setOp(nextOp);
    setResetNext(true);
  }, [display, prev, op, resetNext, calculate]);

  const handleEquals = useCallback(() => {
    if (prev === null || !op) return;
    const current = parseFloat(display);
    const result = calculate(prev, current, op);
    setDisplay(String(result));
    setPrev(null);
    setOp(null);
    setResetNext(true);
  }, [display, prev, op, calculate]);

  const handleClear = useCallback(() => {
    setDisplay('0');
    setPrev(null);
    setOp(null);
    setResetNext(false);
  }, []);

  const handleBackspace = useCallback(() => {
    setDisplay((cur) => (cur.length <= 1 ? '0' : cur.slice(0, -1)));
  }, []);

  const handlePercent = useCallback(() => {
    setDisplay((cur) => String(parseFloat(cur) / 100));
  }, []);

  const handleNegate = useCallback(() => {
    setDisplay((cur) => {
      const n = parseFloat(cur);
      return n === 0 ? cur : String(-n);
    });
  }, []);

  // Full keyboard support via direct keydown listener
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const k = e.key;

      if (k >= '0' && k <= '9') {
        e.preventDefault();
        inputDigit(k);
      } else if (k === '.') {
        e.preventDefault();
        inputDecimal();
      } else if (k === '+') {
        e.preventDefault();
        handleOp('+');
      } else if (k === '-') {
        e.preventDefault();
        handleOp('-');
      } else if (k === '*') {
        e.preventDefault();
        handleOp('×');
      } else if (k === '/') {
        e.preventDefault();
        handleOp('÷');
      } else if (k === 'Enter' || k === '=') {
        e.preventDefault();
        handleEquals();
      } else if (k === 'Backspace') {
        e.preventDefault();
        handleBackspace();
      } else if (k === 'Escape') {
        handleClear();
        // Don't preventDefault — let window manager close work
      } else if (k === '%') {
        e.preventDefault();
        handlePercent();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [inputDigit, inputDecimal, handleOp, handleEquals, handleBackspace, handleClear, handlePercent]);

  const btnClass = 'h-12 text-lg font-medium';
  const numClass = `${btnClass} bg-white hover:bg-gray-50 dark:bg-zinc-800 dark:hover:bg-zinc-700`;
  const opClass = `${btnClass} bg-blue-500 text-white hover:bg-blue-600`;
  const fnClass = `${btnClass} bg-gray-200 hover:bg-gray-300 dark:bg-zinc-700 dark:hover:bg-zinc-600`;

  const formatDisplay = (val: string) => {
    const num = parseFloat(val);
    if (isNaN(num)) return '0';
    if (val.endsWith('.') || val.endsWith('.0')) return val;
    if (Math.abs(num) >= 1e12) return num.toExponential(4);
    return val;
  };

  return (
    <div className="flex h-full flex-col p-3">
      {/* Display */}
      <div className="mb-3 rounded-lg border bg-card p-4 text-right">
        {prev !== null && op && (
          <div className="text-xs text-muted-foreground">
            {prev.toLocaleString('id-ID')} {op}
          </div>
        )}
        <div className="text-3xl font-bold tabular-nums tracking-tight truncate">
          {formatDisplay(display)}
        </div>
      </div>

      {/* Buttons */}
      <div className="grid grid-cols-4 gap-1.5 flex-1">
        <Button variant="outline" className={fnClass} onClick={handleClear}>C</Button>
        <Button variant="outline" className={fnClass} onClick={handleNegate}>±</Button>
        <Button variant="outline" className={fnClass} onClick={handlePercent}>%</Button>
        <Button variant="outline" className={opClass} onClick={() => handleOp('÷')}>÷</Button>

        <Button variant="outline" className={numClass} onClick={() => inputDigit('7')}>7</Button>
        <Button variant="outline" className={numClass} onClick={() => inputDigit('8')}>8</Button>
        <Button variant="outline" className={numClass} onClick={() => inputDigit('9')}>9</Button>
        <Button variant="outline" className={opClass} onClick={() => handleOp('×')}>×</Button>

        <Button variant="outline" className={numClass} onClick={() => inputDigit('4')}>4</Button>
        <Button variant="outline" className={numClass} onClick={() => inputDigit('5')}>5</Button>
        <Button variant="outline" className={numClass} onClick={() => inputDigit('6')}>6</Button>
        <Button variant="outline" className={opClass} onClick={() => handleOp('-')}>-</Button>

        <Button variant="outline" className={numClass} onClick={() => inputDigit('1')}>1</Button>
        <Button variant="outline" className={numClass} onClick={() => inputDigit('2')}>2</Button>
        <Button variant="outline" className={numClass} onClick={() => inputDigit('3')}>3</Button>
        <Button variant="outline" className={opClass} onClick={() => handleOp('+')}>+</Button>

        <Button variant="outline" className={`${numClass} col-span-2`} onClick={() => inputDigit('0')}>0</Button>
        <Button variant="outline" className={numClass} onClick={inputDecimal}>.</Button>
        <Button variant="outline" className={`${btnClass} bg-blue-600 text-white hover:bg-blue-700`} onClick={handleEquals}>=</Button>

        <Button variant="outline" className={`${fnClass} col-span-4 h-8 text-sm`} onClick={handleBackspace}>
          Backspace
        </Button>
      </div>
    </div>
  );
}
